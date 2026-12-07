import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { verifyPassword } from "@bgo/commercial";
import { PrismaStore, disconnectPrisma, startPglite, stopPglite } from "@bgo/db";

/**
 * ABS08-T01 — regressão de I-ABS07-PW.
 *
 * Antes do fix, rodar a suíte reescrevia `var/bgo-admin-initial-password.txt`
 * a partir de testes com PGlite efêmero (senha válida só no banco efêmero) e
 * invalidava a senha do owner no banco real (login 401 após o gates).
 * Causa: `PrismaStore.seedStaticData()` gravava o arquivo sempre que o owner
 * não existia no banco apontado, sem distinguir banco real de efêmero.
 * O gatilho era `tests/worker/persistent.test.ts` (init de PrismaStore num
 * PGlite efêmero sem BGO_ADMIN_PASSWORD).
 *
 * O fix (packages/db/src/store.ts): em runtime de teste (VITEST=true ou
 * NODE_ENV=test) o seed gera a senha e cria o owner no banco efêmero, mas
 * NÃO grava o arquivo — salvo caminho explícito via BGO_ADMIN_PASSWORD_FILE
 * (intenção expressa do operador, que prevalece).
 *
 * Porta dedicada 5449 (5441 persistent, 5443 onda11, 5444 onda12, 5446-5448
 * ABS07; nenhuma usa 5449).
 */
const MIGRATIONS = [
  "20250101000000_init_onda01",
  "20261113000000_onda10_scout_costs",
  "20261113183000_onda11_commercial_pipeline",
  "20261114000000_onda12_icp_communication_sandbox",
  "20261206000000_abs02_embeddings_memory",
  "20261206010000_abs03_cadence_lgpd",
  "20261206020000_abs04_workspace_config",
  "20261206030000_abs07_channels_store",
];

const PORT = 5449;
const REPO_PASS_FILE = resolve("var", "bgo-admin-initial-password.txt");

function snapshotFile(path: string): { exists: boolean; content: string | null; mtimeMs: number | null } {
  if (!existsSync(path)) return { exists: false, content: null, mtimeMs: null };
  return { exists: true, content: readFileSync(path, "utf-8"), mtimeMs: statSync(path).mtimeMs };
}

async function startFreshEphemeral(): Promise<void> {
  const dataDir = mkdtempSync(join(tmpdir(), "bgo-test-pg-"));
  const pg = await startPglite(dataDir, PORT);
  process.env.DATABASE_URL = pg.databaseUrl;
  for (const f of MIGRATIONS) {
    await pg.db.exec(readFileSync(`prisma/migrations/${f}/migration.sql`, "utf-8"));
  }
  // O dataDir efêmero é removido no stop (mesmo padrão do helper).
  (globalThis as unknown as { __abs08DataDir?: string }).__abs08DataDir = dataDir;
}

async function stopEphemeral(): Promise<void> {
  await disconnectPrisma().catch(() => undefined);
  await stopPglite().catch(() => undefined);
  const dataDir = (globalThis as unknown as { __abs08DataDir?: string }).__abs08DataDir;
  if (dataDir) {
    rmSync(dataDir, { recursive: true, force: true });
    (globalThis as unknown as { __abs08DataDir?: string }).__abs08DataDir = undefined;
  }
}

describe("ABS08-T01 — seed não reescreve a senha do owner a partir de banco efêmero", () => {
  const savedAdminPassword = process.env.BGO_ADMIN_PASSWORD;
  const savedPasswordFile = process.env.BGO_ADMIN_PASSWORD_FILE;

  beforeAll(() => {
    // Garante o caminho do bug: sem BGO_ADMIN_PASSWORD o seed geraria senha.
    delete process.env.BGO_ADMIN_PASSWORD;
    delete process.env.BGO_ADMIN_PASSWORD_FILE;
  });

  afterAll(async () => {
    await stopEphemeral().catch(() => undefined);
    if (savedAdminPassword !== undefined) process.env.BGO_ADMIN_PASSWORD = savedAdminPassword;
    else delete process.env.BGO_ADMIN_PASSWORD;
    if (savedPasswordFile !== undefined) process.env.BGO_ADMIN_PASSWORD_FILE = savedPasswordFile;
    else delete process.env.BGO_ADMIN_PASSWORD_FILE;
  });

  it("init contra PGlite efêmero NÃO toca var/bgo-admin-initial-password.txt e cria o owner no banco efêmero", async () => {
    const before = snapshotFile(REPO_PASS_FILE);
    await startFreshEphemeral();
    const store = new PrismaStore();
    await store.init();
    const owner = await store.findUserByEmail("owner@bgo.local");
    expect(owner).toBeDefined();
    expect(owner!.passwordHash).toBeTruthy();
    // O arquivo do repo (senha do owner no banco real) não pode mudar.
    const after = snapshotFile(REPO_PASS_FILE);
    expect(after.exists).toBe(before.exists);
    expect(after.content).toBe(before.content);
    expect(after.mtimeMs).toBe(before.mtimeMs);
    await stopEphemeral();
  }, 60000);

  it("BGO_ADMIN_PASSWORD_FILE explícito continua gravando o arquivo (intenção do operador prevalece)", async () => {
    const repoBefore = snapshotFile(REPO_PASS_FILE);
    const explicitDir = mkdtempSync(join(tmpdir(), "bgo-abs08-pass-"));
    const explicitFile = join(explicitDir, "bgo-admin-initial-password.txt");
    process.env.BGO_ADMIN_PASSWORD_FILE = explicitFile;
    try {
      await startFreshEphemeral();
      const store = new PrismaStore();
      await store.init();
      expect(existsSync(explicitFile)).toBe(true);
      const lines = readFileSync(explicitFile, "utf-8").split("\n");
      expect(lines[0]).toBe("owner@bgo.local");
      expect(lines[1]).toMatch(/^bgo-/);
      // A senha gravada verifica contra o hash criado no banco efêmero.
      const owner = await store.findUserByEmail("owner@bgo.local");
      expect(owner).toBeDefined();
      expect(await verifyPassword(lines[1]!, owner!.passwordHash)).toBe(true);
      // E o arquivo do repo continua intacto.
      const repoAfter = snapshotFile(REPO_PASS_FILE);
      expect(repoAfter.exists).toBe(repoBefore.exists);
      expect(repoAfter.content).toBe(repoBefore.content);
      expect(repoAfter.mtimeMs).toBe(repoBefore.mtimeMs);
    } finally {
      delete process.env.BGO_ADMIN_PASSWORD_FILE;
      await stopEphemeral();
      rmSync(explicitDir, { recursive: true, force: true });
    }
  }, 60000);
});
