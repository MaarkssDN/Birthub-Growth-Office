import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { disconnectPrisma, startPglite, stopPglite } from "@bgo/db";

/**
 * Fixture Postgres para testes (GENESIS G02).
 *
 * Os testes G140/G141 (onda11) e G164 (onda12) exigem PostgreSQL real, mas
 * não subiam nenhum banco: dependiam de um Postgres externo (Onda 04, Windows)
 * e falhavam com `Environment variable not found: DATABASE_URL` neste VM.
 *
 * Este helper sobe o PGlite embutido do próprio projeto (Postgres real em WASM,
 * sem Docker, sem download — verificado offline em smoke de 4,3s), aplica as 4
 * migrations versionadas e define DATABASE_URL antes do primeiro uso do
 * PrismaClient. É o MESMO padrão já usado por tests/worker/persistent.test.ts.
 *
 * Portas: cada arquivo de teste usa uma porta dedicada (vitest roda arquivos
 * em paralelo) — onda11: 5443, onda12: 5444, persistent: 5441.
 * A senha admin é sintética e só existe durante o teste (BGO_ADMIN_PASSWORD).
 */
const MIGRATIONS = [
  "20250101000000_init_onda01",
  "20261113000000_onda10_scout_costs",
  "20261113183000_onda11_commercial_pipeline",
  "20261114000000_onda12_icp_communication_sandbox",
  // ABS02: cache de embeddings + memória comercial (tabelas próprias).
  "20261206000000_abs02_embeddings_memory",
  // ABS03: cadência (Onda 19) + LGPD — timeline, consentimento, retenção, purge.
  "20261206010000_abs03_cadence_lgpd",
  // ABS04: config por workspace (Onda 22).
  "20261206020000_abs04_workspace_config",
  // ABS07-T06(c): canais supervisionados persistidos.
  "20261206030000_abs07_channels_store",
];

let testDataDir: string | undefined;

export async function startTestPostgres(port: number): Promise<void> {
  if (!process.env.BGO_ADMIN_PASSWORD) {
    process.env.BGO_ADMIN_PASSWORD = "bgo-teste-pg-admin";
  }
  // GENESIS G02: o dataDir efêmero é removido no stop — sem isso, cada
  // execução deixava ~28 MB em /tmp (tmpfs de 512 MB) até ENOSPC.
  testDataDir = mkdtempSync(join(tmpdir(), "bgo-test-pg-"));
  const pg = await startPglite(testDataDir, port);
  process.env.DATABASE_URL = pg.databaseUrl;
  for (const f of MIGRATIONS) {
    await pg.db.exec(readFileSync(`prisma/migrations/${f}/migration.sql`, "utf-8"));
  }
}

export async function stopTestPostgres(): Promise<void> {
  await disconnectPrisma().catch(() => undefined);
  await stopPglite().catch(() => undefined);
  if (testDataDir) {
    rmSync(testDataDir, { recursive: true, force: true });
    testDataDir = undefined;
  }
}
