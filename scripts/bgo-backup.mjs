/**
 * Backup/restore CONSISTENTE do PGlite (GENESIS G03).
 *
 * Regra dura: NUNCA copiar o dataDir de um banco ativo. O script recusa o
 * backup/restore enquanto a API responder em 127.0.0.1:4181/health (banco em
 * uso) — pare a API primeiro (`pnpm --filter @bgo/api ...` ou o script de stop).
 * O restore SEMPRE preserva o dataDir atual num snapshot prévio
 * (`<dataDir>.pre-restore-<ts>`) antes de substituir — nenhuma substituição
 * destrutiva sem backup prévio.
 *
 * Uso (Linux; o equivalente Windows é scripts/bgo-backup.ps1 — G04):
 *   node scripts/bgo-backup.mjs backup [--data-dir ./var/pglite] [--out ./var/backups]
 *   node scripts/bgo-backup.mjs restore <dir-do-backup> [--data-dir ./var/pglite]
 *   node scripts/bgo-backup.mjs list [--out ./var/backups]
 *   node scripts/bgo-backup.mjs verify <dir-do-backup>
 *
 * Cada backup contém manifest.json com SHA-256 de cada arquivo; backup e
 * restore re-conferem os hashes. Lock exclusivo em <dataDir>.backup.lock
 * (stale lock: PID morto ou mtime > 10 min é removido com aviso).
 * O backup contém DADOS (inclui hashes scrypt de senha) — trate o diretório
 * como segredo: não vai para o pacote final, não commitar, permissão restrita.
 */
import { createHash } from "node:crypto";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join, resolve, dirname, basename } from "node:path";

const REPO_ROOT = resolve(import.meta.dirname, "..");
const DEFAULT_DATA_DIR = resolve(REPO_ROOT, "var", "pglite");
const DEFAULT_OUT = resolve(REPO_ROOT, "var", "backups");
const API_HEALTH = "http://127.0.0.1:4181/api/health";

function sha256File(path) {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

function listFiles(dir, base = dir) {
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...listFiles(p, base));
    else if (e.isFile()) out.push(p.slice(base.length + 1));
  }
  return out.sort();
}

async function apiIsLive() {
  try {
    const res = await fetch(API_HEALTH, { signal: AbortSignal.timeout(2000) });
    return res.ok;
  } catch {
    return false;
  }
}

function acquireLock(dataDir) {
  const lockPath = `${dataDir}.backup.lock`;
  if (existsSync(lockPath)) {
    try {
      const lock = JSON.parse(readFileSync(lockPath, "utf-8"));
      const pidAlive = lock.pid ? process.kill(lock.pid, 0) === undefined : false;
      const stale = Date.now() - new Date(lock.at).getTime() > 10 * 60 * 1000;
      if (!pidAlive || stale) {
        console.log(`[bgo-backup] lock obsoleto removido (${lockPath}, pid=${lock.pid})`);
        rmSync(lockPath, { force: true });
      } else {
        throw new Error(`outro backup/restore em andamento (lock ${lockPath}, pid=${lock.pid})`);
      }
    } catch (e) {
      if (e.code === "ESRCH") {
        console.log(`[bgo-backup] lock com PID morto removido (${lockPath})`);
        rmSync(lockPath, { force: true });
      } else if (e instanceof Error && e.message.startsWith("outro backup")) throw e;
      else throw e;
    }
  }
  writeFileSync(lockPath, JSON.stringify({ pid: process.pid, at: new Date().toISOString() }), { flag: "wx" });
  return lockPath;
}

function releaseLock(lockPath) {
  rmSync(lockPath, { force: true });
}

async function assertApiStopped() {
  if (await apiIsLive()) {
    throw new Error(
      "API BGO ativa em 127.0.0.1:4181 — pare a API antes de copiar o banco (cópia de banco ativo é inconsistente e proibida pela GENESIS G03).",
    );
  }
}

function buildManifest(dataDir) {
  const files = listFiles(dataDir).map((rel) => {
    const abs = join(dataDir, rel);
    const st = statSync(abs);
    return { path: rel, size: st.size, sha256: sha256File(abs) };
  });
  return { format: "bgo-pglite-backup-v1", createdAt: new Date().toISOString(), dataDir, files };
}

function verifyManifest(backupDir, manifest) {
  const bad = [];
  for (const f of manifest.files) {
    const abs = join(backupDir, f.path);
    if (!existsSync(abs)) bad.push(`${f.path} (ausente)`);
    else if (sha256File(abs) !== f.sha256) bad.push(`${f.path} (SHA divergente)`);
    else if (statSync(abs).size !== f.size) bad.push(`${f.path} (tamanho divergente)`);
  }
  return bad;
}

function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--data-dir") out.dataDir = resolve(argv[++i]);
    else if (a === "--out") out.out = resolve(argv[++i]);
    else if (a.startsWith("--")) out[a.slice(2)] = true;
    else out._.push(a);
  }
  return out;
}

async function cmdBackup(args) {
  const dataDir = args.dataDir ?? DEFAULT_DATA_DIR;
  const outRoot = args.out ?? DEFAULT_OUT;
  if (!existsSync(dataDir)) throw new Error(`dataDir não existe: ${dataDir} (nada para backup)`);
  await assertApiStopped();
  const lock = acquireLock(dataDir);
  try {
    const stamp = new Date().toISOString().replace(/[:.]/g, "-").replace("T", "_").slice(0, 19);
    const dest = join(outRoot, `bgo-backup-${stamp}`);
    mkdirSync(dest, { recursive: true });
    cpSync(dataDir, dest, { recursive: true });
    const manifest = buildManifest(dest);
    writeFileSync(join(dest, "manifest.json"), JSON.stringify(manifest, null, 2));
    const bad = verifyManifest(dest, manifest);
    if (bad.length > 0) throw new Error(`backup inconsistente após cópia: ${bad.join("; ")}`);
    console.log(`[bgo-backup] backup OK: ${dest} (${manifest.files.length} arquivos, SHA-256 conferidos)`);
  } finally {
    releaseLock(lock);
  }
}

async function cmdRestore(args) {
  const backupDir = args._[0] ? resolve(args._[0]) : undefined;
  if (!backupDir || !existsSync(join(backupDir, "manifest.json"))) {
    throw new Error("informe o diretório do backup (com manifest.json): node scripts/bgo-backup.mjs restore <dir>");
  }
  const dataDir = args.dataDir ?? DEFAULT_DATA_DIR;
  await assertApiStopped();
  const manifest = JSON.parse(readFileSync(join(backupDir, "manifest.json"), "utf-8"));
  if (manifest.format !== "bgo-pglite-backup-v1") throw new Error(`formato de backup desconhecido: ${manifest.format}`);
  const bad = verifyManifest(backupDir, manifest);
  if (bad.length > 0) throw new Error(`backup CORROMPIDO, restore recusado: ${bad.join("; ")}`);
  const lock = acquireLock(dataDir);
  try {
    if (existsSync(dataDir)) {
      const snap = `${dataDir}.pre-restore-${new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19)}`;
      console.log(`[bgo-backup] snapshot prévio do dataDir atual: ${snap}`);
      cpSync(dataDir, snap, { recursive: true });
      rmSync(dataDir, { recursive: true, force: true });
    }
    mkdirSync(dirname(dataDir), { recursive: true });
    cpSync(backupDir, dataDir, {
      recursive: true,
      filter: (src) => basename(src) !== "manifest.json",
    });
    const after = buildManifest(dataDir);
    const badAfter = verifyManifest(dataDir, { ...manifest, files: manifest.files });
    if (badAfter.length > 0) throw new Error(`restore inconsistente: ${badAfter.join("; ")}`);
    console.log(`[bgo-backup] restore OK: ${dataDir} a partir de ${backupDir} (${after.files.length} arquivos)`);
  } finally {
    releaseLock(lock);
  }
}

function cmdList(args) {
  const outRoot = args.out ?? DEFAULT_OUT;
  if (!existsSync(outRoot)) {
    console.log(`[bgo-backup] nenhum backup em ${outRoot}`);
    return;
  }
  for (const d of readdirSync(outRoot, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort()) {
    const dir = join(outRoot, d);
    const manPath = join(dir, "manifest.json");
    if (!existsSync(manPath)) {
      console.log(`${d} — SEM manifest.json (inválido)`);
      continue;
    }
    const manifest = JSON.parse(readFileSync(manPath, "utf-8"));
    const bad = verifyManifest(dir, manifest);
    console.log(`${d} — ${manifest.createdAt} — ${manifest.files.length} arquivos — ${bad.length === 0 ? "ÍNTEGRO" : "CORROMPIDO: " + bad.join("; ")}`);
  }
}

function cmdVerify(args) {
  const backupDir = args._[0] ? resolve(args._[0]) : undefined;
  if (!backupDir || !existsSync(join(backupDir, "manifest.json"))) throw new Error("informe o diretório do backup");
  const manifest = JSON.parse(readFileSync(join(backupDir, "manifest.json"), "utf-8"));
  const bad = verifyManifest(backupDir, manifest);
  if (bad.length > 0) {
    console.log(`[bgo-backup] CORROMPIDO: ${bad.join("; ")}`);
    process.exit(1);
  }
  console.log(`[bgo-backup] ÍNTEGRO: ${backupDir} (${manifest.files.length} arquivos, SHA-256 conferidos)`);
}

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  const args = parseArgs(rest);
  if (cmd === "backup") await cmdBackup(args);
  else if (cmd === "restore") await cmdRestore(args);
  else if (cmd === "list") cmdList(args);
  else if (cmd === "verify") cmdVerify(args);
  else {
    console.error("uso: node scripts/bgo-backup.mjs <backup|restore|list|verify> [opções]");
    process.exit(2);
  }
}

await main().catch((e) => {
  console.error(`[bgo-backup] ERRO: ${e instanceof Error ? e.message : String(e)}`);
  process.exit(1);
});
