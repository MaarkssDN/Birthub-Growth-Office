#!/usr/bin/env node
/**
 * BGO — aplica as migrations SQL versionadas a um dataDir PGlite (GENESIS G04).
 *
 * Uso: node scripts/pglite-apply-migrations.mjs [--data-dir var/pglite]
 *
 * Escopo (honesto): bootstrap de DESENVOLVIMENTO/PGlite apenas. O caminho
 * oficial para Postgres real continua sendo `prisma migrate deploy`
 * (scripts/prisma-safe-generate.mjs --deploy), hoje BLOQUEADO neste VM
 * (P1001 — schema-engine não alcança o socket PGlite; ver evidencias/genesis/g03/).
 * Este script NÃO preenche a tabela `_prisma_migrations` (o `migrate deploy`
 * contra este mesmo dataDir continuaria bloqueado pelo P1001); ele apenas
 * executa os `migration.sql` em ordem e verifica que a tabela `Workspace` existe.
 *
 * A API deve estar PARADA (o dataDir é trancado por processo).
 */
import { mkdirSync, readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";

const require = createRequire(new URL("../packages/db/package.json", import.meta.url));
const { PGlite } = require("@electric-sql/pglite");

const args = process.argv.slice(2);
const dataDirArg = args[args.indexOf("--data-dir") + 1];
const dataDir = resolve(dataDirArg || "var/pglite");
const migrationsDir = resolve("prisma/migrations");

const files = readdirSync(migrationsDir)
  .filter((d) => {
    try {
      return readdirSync(join(migrationsDir, d)).includes("migration.sql");
    } catch {
      return false;
    }
  })
  .sort();
if (files.length === 0) throw new Error(`nenhuma migration em ${migrationsDir}`);

console.log(`[bgo-migrate] dataDir: ${dataDir}`);
// O PGlite não cria diretórios-pai: var/ pode não existir numa extração limpa.
mkdirSync(dataDir, { recursive: true });
const pg = await PGlite.create({ dataDir, debug: 0 });
try {
  for (const dir of files) {
    const sql = readFileSync(join(migrationsDir, dir, "migration.sql"), "utf-8");
    await pg.exec(sql);
    console.log(`[bgo-migrate] aplicada: ${dir}`);
  }
  const probe = await pg.query(`SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema='public' AND table_name='Workspace'`);
  if (probe.rows[0].n !== 1) throw new Error("verificação falhou: tabela public.Workspace ausente após as migrations");
  console.log(`[bgo-migrate] OK — ${files.length} migrations aplicadas; public.Workspace existe.`);
} finally {
  await pg.close();
}
