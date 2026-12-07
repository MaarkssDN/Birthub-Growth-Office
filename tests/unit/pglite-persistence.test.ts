import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { PrismaStore, disconnectPrisma, startPglite, stopPglite } from "@bgo/db";

/**
 * GENESIS G03-T07 — recuperação de crash do PGlite: os dados persistem no
 * dataDir após stop/start (o PGlite é o caminho durável; o Store in-memory é
 * volátil por desenho — ver tests/unit/backup-restore.test.ts).
 */
describe("persistência PGlite sobre restart (GENESIS G03)", () => {
  const dataDir = mkdtempSync(join(tmpdir(), "bgo-persist-"));
  // ABS08-T01: porta dedicada 5442. A 5446 era usada também por
  // tests/unit/abs03-prisma-cadence-lgpd.test.ts ("porta dedicada 5446") —
  // os dois arquivos em paralelo colidiam com EADDRINUSE (gates run 2,
  // 2026-12-07). Portas em uso: 5441, 5443, 5444, 5445, 5446, 5447, 5448,
  // 5449, 5450; 5442 estava livre.
  const PORT = 5442;
  const MIGRATIONS = [
    "20250101000000_init_onda01",
    "20261113000000_onda10_scout_costs",
    "20261113183000_onda11_commercial_pipeline",
    "20261114000000_onda12_icp_communication_sandbox",
  ];

  beforeAll(() => {
    if (!process.env.BGO_ADMIN_PASSWORD) process.env.BGO_ADMIN_PASSWORD = "bgo-teste-pg-admin";
  });

  afterAll(async () => {
    await disconnectPrisma().catch(() => undefined);
    await stopPglite().catch(() => undefined);
    rmSync(dataDir, { recursive: true, force: true });
  });

  it("lead criado antes do stop existe após o restart no mesmo dataDir", async () => {
    const pg1 = await startPglite(dataDir, PORT);
    process.env.DATABASE_URL = pg1.databaseUrl;
    for (const f of MIGRATIONS) await pg1.db.exec(readFileSync(`prisma/migrations/${f}/migration.sql`, "utf-8"));
    const store1 = new PrismaStore();
    await store1.init();
    const lead = await store1.createLead(
      {
        name: "Empresa Persistente LTDA",
        company: "Empresa Persistente LTDA",
        email: "contato@persistente-exemplo.com",
        interest: "teste de restart",
        source: "synthetic",
        synthetic: true,
      },
      "user_owner",
    );
    await disconnectPrisma();
    await stopPglite();

    // "crash"/restart: sobe de novo no MESMO dataDir, sem reaplicar migrations
    const pg2 = await startPglite(dataDir, PORT);
    process.env.DATABASE_URL = pg2.databaseUrl;
    const store2 = new PrismaStore();
    await store2.init();
    const found = await store2.getLead(lead.id);
    expect(found?.company).toBe("Empresa Persistente LTDA");
    expect((await store2.listLeads()).length).toBeGreaterThanOrEqual(1);
  }, 60000);
});
