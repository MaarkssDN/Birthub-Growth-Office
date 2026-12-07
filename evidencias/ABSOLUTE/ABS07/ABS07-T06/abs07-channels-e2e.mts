/**
 * ABS07-T06(c) — E2E: canais supervisionados persistidos, API + "worker".
 *
 * 1. Login como owner@bgo.local (senha lida de var/bgo-admin-initial-password.txt — nunca impressa).
 * 2. Via API: cria aprovação → aprova → dry-run de e-mail → lista dry-runs.
 * 3. Via PrismaChannelsStore direto (processo separado, simulando o worker):
 *    escreve um segundo dry-run no mesmo workspace.
 * 4. Via API: lista de novo — os DOIS dry-runs devem aparecer (antes desta
 *    onda a API só listava os seus próprios, em memória).
 * Uso: pnpm exec tsx evidencias/ABSOLUTE/ABS07/ABS07-T06/abs07-channels-e2e.mts
 */
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { PrismaChannelsStore } from "@bgo/db";
import { buildEmailPayload, type DryRunRecord } from "@bgo/commercial";

const API = "http://127.0.0.1:4181";
const WS = "cmxcdzml60000zspbc8pou536";

const [email, password] = readFileSync("var/bgo-admin-initial-password.txt", "utf8")
  .trim()
  .split("\n");
if (!email || !password) throw new Error("arquivo de senha inicial inválido");

const log = (step: string, v: unknown) => console.log(`[e2e] ${step}: ${JSON.stringify(v)}`);

const login = await fetch(`${API}/api/auth/login`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ email, password }),
});
log("login.status", login.status);
if (!login.ok) throw new Error(`login falhou: ${login.status}`);
const cookie = login.headers.get("set-cookie")?.split(";")[0] ?? "";
if (!cookie.startsWith("bgo_session=")) throw new Error("sem cookie de sessão");
const H = { "content-type": "application/json", cookie };

const approvalRes = await fetch(`${API}/api/channels/approvals`, {
  method: "POST",
  headers: H,
  body: JSON.stringify({
    channel: "email",
    recipient: "contato-e2e@sintetico.local",
    preview: "Preview E2E sintético",
    subject: "Proposta E2E",
    templateKey: "proposta_v1",
    templateVersion: 1,
    claimKeys: [],
  }),
});
log("approval.status", approvalRes.status);
const approval = (await approvalRes.json()) as { id: string };
log("approval.id", approval.id);

const decideRes = await fetch(`${API}/api/channels/approvals/${approval.id}/decide`, {
  method: "POST",
  headers: H,
  body: JSON.stringify({ decision: "approved", reason: "e2e abs07" }),
});
log("decide.status", decideRes.status);
const decided = (await decideRes.json()) as { status: string };
log("decide.statusBody", decided.status);

const dryRes = await fetch(`${API}/api/channels/email/dry-run`, {
  method: "POST",
  headers: H,
  body: JSON.stringify({
    approvalId: approval.id,
    from: "bgo@sintetico.local",
    to: "contato-e2e@sintetico.local",
    subject: "Proposta E2E",
    textBody: "Corpo sintético E2E.",
  }),
});
log("dryRun.status", dryRes.status);
const dry = (await dryRes.json()) as DryRunRecord;
log("dryRun.id", dry.id);
log("dryRun.sent", dry.sent);

const list1 = (await (
  await fetch(`${API}/api/channels/dry-runs`, { headers: { cookie } })
).json()) as { dryRuns: DryRunRecord[] };
log("list1.count", list1.dryRuns.length);
log("list1.hasApiDryRun", list1.dryRuns.some((r) => r.id === dry.id));

// Lado "worker": processo separado escrevendo direto no Postgres.
const workerRecord: DryRunRecord = {
  id: `dry_${randomUUID()}`,
  workspaceId: WS,
  channel: "email",
  recipient: "contato-worker@sintetico.local",
  payload: buildEmailPayload({
    from: "bgo@sintetico.local",
    to: "contato-worker@sintetico.local",
    subject: "Proposta worker",
    textBody: "Corpo sintético (worker).",
    correlationId: randomUUID(),
  }),
  sent: false,
  transport: "none",
  mode: "dry-run",
  correlationId: randomUUID(),
  createdAt: new Date().toISOString(),
  status: "dry_run_recorded",
};
await new PrismaChannelsStore().saveDryRun(workerRecord);
log("workerDryRun.id", workerRecord.id);

const list2 = (await (
  await fetch(`${API}/api/channels/dry-runs`, { headers: { cookie } })
).json()) as { dryRuns: DryRunRecord[] };
log("list2.count", list2.dryRuns.length);
log("list2.hasApiDryRun", list2.dryRuns.some((r) => r.id === dry.id));
log("list2.hasWorkerDryRun", list2.dryRuns.some((r) => r.id === workerRecord.id));

if (!list2.dryRuns.some((r) => r.id === dry.id)) throw new Error("API não lista o próprio dry-run");
if (!list2.dryRuns.some((r) => r.id === workerRecord.id))
  throw new Error("API NÃO lista o dry-run do worker — estado não compartilhado");
console.log("[e2e] OK — API e worker compartilham os dry-runs via Postgres.");
