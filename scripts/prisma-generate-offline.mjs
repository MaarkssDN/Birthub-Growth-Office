/**
 * Geração offline do Prisma Client (GENESIS G02).
 *
 * Problema: `prisma generate` e o postinstall de @prisma/engines baixam os
 * binários de binaries.prisma.sh com o fetch do Node — que aborta o TLS
 * através do proxy de egresso deste VM (ECONNRESET/EPROTO). O `curl` do
 * sistema alcança o mesmo CDN sem erro.
 *
 * Este script baixa os 3 engines com `curl` (fallback: fetch do Node),
 * confere o SHA-256 de cada arquivo contra os valores publicados pelo CDN,
 * extrai e roda `prisma generate` com PRISMA_SCHEMA_ENGINE_BINARY e
 * PRISMA_QUERY_ENGINE_LIBRARY apontando para os binários locais.
 *
 * Uso:  pnpm db:generate:offline
 * Cache: BGO_PRISMA_ENGINES_DIR ou <repo>/node_modules/.cache/bgo-prisma-engines
 * Windows: este script NÃO é necessário — lá o `prisma generate` normal baixa
 * os engines Windows do mesmo CDN. Em win32 ele aborta com instrução.
 */
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createGunzip } from "node:zlib";
import { createReadStream, createWriteStream } from "node:fs";
import { pipeline } from "node:stream/promises";
import { resolve } from "node:path";

const REPO_ROOT = resolve(import.meta.dirname, "..");
const PRISMA_VERSION = "6.19.3";
const COMMIT = "c2990dca591cba766e3b7ef5d9e8a84796e47ab7";
const PLATFORM = "debian-openssl-3.0.x";
const BASE = `https://binaries.prisma.sh/all_commits/${COMMIT}/${PLATFORM}`;

const ENGINES = [
  {
    file: "schema-engine.gz",
    sha256: "6c1dfdfe34538487b088fd21b3152147e1bd3c9d0c00b4fc6ecae40ceba83d8a",
    out: "schema-engine",
  },
  {
    file: "libquery_engine.so.node.gz",
    sha256: "d380872cc8a17310c6ebb249dc000f4fcbfbbd51ddc36beb57b1ed0c54c6d610",
    out: "libquery_engine-debian-openssl-3.0.x.so.node",
  },
  {
    file: "query-engine.gz",
    sha256: "e851228727f44acea23121e61c999c9be3489dbdf119a6e4d5847c2effc332b9",
    out: "query-engine",
  },
];

function sha256(path) {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

async function download(url, dest) {
  // curl primeiro: é o caminho que funciona através do proxy deste VM.
  const curl = spawnSync("curl", ["-fsSL", "-o", dest, url], { stdio: "inherit" });
  if (curl.status === 0 && existsSync(dest)) return;
  console.log("[prisma-offline] curl indisponível/falhou; tentando fetch do Node…");
  const res = await fetch(url);
  if (!res.ok) throw new Error(`download falhou (${res.status}): ${url}`);
  writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
}

async function gunzip(src, dest) {
  await pipeline(createReadStream(src), createGunzip(), createWriteStream(dest, { mode: 0o755 }));
}

async function main() {
  if (process.platform === "win32") {
    throw new Error(
      "prisma-generate-offline é só para Linux sem acesso do Node ao CDN; no Windows use `pnpm db:generate` (prisma generate normal).",
    );
  }
  const dir =
    process.env.BGO_PRISMA_ENGINES_DIR ??
    resolve(REPO_ROOT, "node_modules", ".cache", "bgo-prisma-engines");
  mkdirSync(dir, { recursive: true });
  for (const e of ENGINES) {
    const gz = resolve(dir, e.file);
    const out = resolve(dir, e.out);
    if (!existsSync(gz) || sha256(gz) !== e.sha256) {
      console.log(`[prisma-offline] baixando ${e.file}…`);
      await download(`${BASE}/${e.file}`, gz);
    }
    const got = sha256(gz);
    if (got !== e.sha256) {
      throw new Error(`SHA-256 divergente em ${e.file}: esperado ${e.sha256}, obtido ${got} — abortando.`);
    }
    console.log(`[prisma-offline] SHA-256 OK: ${e.file}`);
    if (!existsSync(out)) await gunzip(gz, out);
  }
  const env = {
    ...process.env,
    DATABASE_URL:
      process.env.DATABASE_URL ?? "postgresql://bgo_app:dev-only@localhost:5437/birthub_growth_dev",
    PRISMA_SCHEMA_ENGINE_BINARY: resolve(dir, "schema-engine"),
    PRISMA_QUERY_ENGINE_LIBRARY: resolve(dir, "libquery_engine-debian-openssl-3.0.x.so.node"),
    PRISMA_HIDE_UPDATE_MESSAGE: "1",
    CHECKPOINT_DISABLE: "1",
    DO_NOT_TRACK: "1",
  };
  console.log("[prisma-offline] executando prisma generate…");
  const g = spawnSync("pnpm", ["exec", "prisma", "generate"], { cwd: REPO_ROOT, stdio: "inherit", env, shell: true });
  if (g.status !== 0) throw new Error(`prisma generate falhou (status=${g.status})`);
  console.log("[prisma-offline] Prisma Client gerado (Prisma " + PRISMA_VERSION + ").");
}

await main();
