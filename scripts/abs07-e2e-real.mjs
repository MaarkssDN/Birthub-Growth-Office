/**
 * ABS07-T07 — E2E com persistência compartilhada (cópia de ABS06-T03) (serviços REAIS em loopback).
 *
 * Sobe API (127.0.0.1:4181) + worker com PostgreSQL 17.5 real (5437) e Redis
 * 7.4.0 real (6387) — nada em modo memória — e executa a jornada completa
 * por HTTP:
 *   CSV → missão (agent-task via fila) → missão da oportunidade → rascunho
 *   Beacon → aprovação → cadência → follow-up → analytics reconciliado.
 * Ao final verifica os dados no PostgreSQL (psql) e encerra os dois
 * processos com SIGTERM (shutdown gracioso).
 *
 * Uso: node scripts/abs07-e2e-real.mjs
 * Env: DATABASE_URL, BGO_REDIS_URL (ou os defaults abaixo), BGO_DEV_AUTH=1.
 * Saída: stdout + evidencias/ABSOLUTE/ABS07/ABS07-T07/{e2e-real.log,api.log,worker.log,e2e-real.json}
 * Exit: 0 se todos os passos passarem; 1 caso contrário (nada é simulado:
 * falha é falha e fica registrada).
 */
import { spawn, execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync, appendFileSync, readFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const EVID = resolve(REPO_ROOT, "evidencias/ABSOLUTE/ABS07/ABS07-T07");
mkdirSync(EVID, { recursive: true });

const LOG = resolve(EVID, "e2e-real.log");
const API_LOG = resolve(EVID, "api.log");
const WORKER_LOG = resolve(EVID, "worker.log");
const SUMMARY_JSON = resolve(EVID, "e2e-real.json");
writeFileSync(LOG, "");
const log = (msg) => {
  const line = `[${new Date().toISOString()}] ${msg}`;
  console.log(line);
  appendFileSync(LOG, `${line}\n`);
};

const RUN = `abs07-e2e-${Date.now()}`;
const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://bgo:bgo-local-abs01@127.0.0.1:5437/birthub_growth_office_dev";
const REDIS_URL = process.env.BGO_REDIS_URL ?? "redis://127.0.0.1:6387";
const API_BASE = "http://127.0.0.1:4181";
const HEADERS = { "content-type": "application/json", "x-bgo-user": "user:abs06-e2e", "x-bgo-role": "operator" };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(cond, { timeoutMs = 60000, stepMs = 500, label = "condição" } = {}) {
  const deadline = Date.now() + timeoutMs;
  let last;
  while (Date.now() < deadline) {
    try {
      last = await cond();
      if (last) return last;
    } catch (e) {
      last = e;
    }
    await sleep(stepMs);
  }
  throw new Error(`timeout aguardando ${label} (${timeoutMs}ms) — último: ${String(last)}`);
}

async function http(method, path, body, extraHeaders) {
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers: { ...HEADERS, ...(extraHeaders ?? {}) },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = { _raw: text.slice(0, 500) };
  }
  return { status: res.status, json };
}

function psql(sql) {
  const out = execFileSync(
    "/home/bgo/pg17/bin/psql",
    ["-h", "127.0.0.1", "-p", "5437", "-U", "bgo", "-d", "birthub_growth_office_dev", "-tAc", sql],
    { encoding: "utf8", env: { ...process.env, PGPASSWORD: "bgo-local-abs01" } },
  );
  return out.trim();
}

const steps = [];
function step(name, ok, detail) {
  steps.push({ name, ok: Boolean(ok), ...(detail !== undefined ? { detail } : {}) });
  log(`${ok ? "PASS" : "FAIL"} — ${name}${detail !== undefined ? ` — ${JSON.stringify(detail)}` : ""}`);
  if (!ok) throw new Error(`passo falhou: ${name}`);
}

let apiProc;
let workerProc;
const startedAt = Date.now();
try {
  const env = {
    ...process.env,
    DATABASE_URL,
    BGO_REDIS_URL: REDIS_URL,
    BGO_DEV_AUTH: "1",
    BGO_API_PORT: "4181",
    BGO_API_HOST: "127.0.0.1",
    BGO_PERSISTENCE: "postgres",
    REDISMS_SYSTEM_BINARY: `${process.env.HOME}/workspace/Birthub-Growth-Office/redis-linux/redis-server`,
  };
  const pnpm = `${process.env.HOME}/.local/bin/pnpm`;
  const tsx = resolve(REPO_ROOT, "node_modules/.bin/tsx");
  const apiBin = existsSync(tsx) ? tsx : pnpm;
  writeFileSync(API_LOG, "");
  writeFileSync(WORKER_LOG, "");
  log(`boot API (pid a registrar) via ${apiBin} apps/api/src/index.ts`);
  apiProc = spawn(apiBin, ["apps/api/src/index.ts"], { cwd: REPO_ROOT, env, stdio: ["ignore", "pipe", "pipe"] });
  apiProc.stdout.on("data", (d) => appendFileSync(API_LOG, d));
  apiProc.stderr.on("data", (d) => appendFileSync(API_LOG, d));
  log(`boot worker via ${apiBin} apps/worker/src/index.ts`);
  workerProc = spawn(apiBin, ["apps/worker/src/index.ts"], { cwd: REPO_ROOT, env, stdio: ["ignore", "pipe", "pipe"] });
  workerProc.stdout.on("data", (d) => appendFileSync(WORKER_LOG, d));
  workerProc.stderr.on("data", (d) => appendFileSync(WORKER_LOG, d));
  log(`API pid=${apiProc.pid} worker pid=${workerProc.pid} (portas: API 4181, PG 5437, Redis 6387)`);

  // 1. Health — persistência postgres, fila bullmq, worker vivo.
  const health = await waitFor(
    async () => {
      const r = await http("GET", "/api/ops/health");
      return r.status === 200 && r.json.api?.persistence === "postgres" && r.json.queue?.backend === "bullmq" ? r.json : null;
    },
    { timeoutMs: 60000, label: "health postgres+bullmq" },
  );
  step("health: API com persistência postgres + fila bullmq", true, {
    persistence: health.api.persistence,
    queueBackend: health.queue.backend,
  });
  const health2 = await http("GET", "/api/ops/health");
  step("health: worker vivo (heartbeat ≤ 30s)", health2.json.worker?.alive === true, {
    alive: health2.json.worker?.alive,
    heartbeatAgeSec: health2.json.worker?.heartbeatAgeSec,
  });

  // 2. CSV → importação (síncrona na API, persistida no PG).
  // CNPJs ÚNICOS por execução (com dígitos verificadores válidos): a
  // importação deduplica por CNPJ (reimport_seen) — repetir o CNPJ de uma
  // execução anterior não cria empresa nova.
  const cnpjDigit = (digits) => {
    const weights = digits.length === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const sum = digits.reduce((acc, d, i) => acc + Number(d) * weights[i], 0);
    const r = sum % 11;
    return String(r < 2 ? 0 : 11 - r);
  };
  const makeCnpj = (prefix2) => {
    const root = `${prefix2}${String(Date.now()).slice(-10)}`; // 12 dígitos
    const d1 = cnpjDigit(root.split(""));
    const d2 = cnpjDigit(`${root}${d1}`.split(""));
    return `${root}${d1}${d2}`;
  };
  const cnpjAlfa = makeCnpj("11");
  const cnpjBeta = makeCnpj("22");
  const CSV = [
    "cnpj,razao_social,cnae,porte,situacao,municipio,uf",
    `${cnpjAlfa},Empresa Alfa LTDA,62.01-5-01,DEMAIS,ATIVA,Sao Paulo,SP`,
    `${cnpjBeta},Empresa Beta LTDA,62.01-5-01,ME,ATIVA,Ribeirao Preto,SP`,
  ].join("\n");
  const imp = await http("POST", "/api/scout/import", { csv: CSV, fonte: RUN, filename: "abs06-e2e.csv" });
  step("CSV importado (2 empresas)", imp.status === 200 && imp.json.imported === 2, {
    status: imp.status,
    imported: imp.json.imported,
    batchId: imp.json.batchId,
    cnpjAlfa,
    cnpjBeta,
  });
  const batchId = imp.json.batchId;
  const companies = await http("GET", "/api/scout/companies?limit=50");
  const items = Array.isArray(companies.json.items) ? companies.json.items : [];
  // Escopo desta execução: só a empresa do lote importado agora (a lista
  // traz lotes de execuções anteriores com outros CNPJs).
  const alfa = items.find((c) => c.cnpj === cnpjAlfa && c.batchId === batchId);
  if (!alfa) {
    log(`Alfa do lote ${batchId} não encontrada na lista (items=${items.length})`);
  }
  const companyIdResolved =
    alfa?.id ?? psql(`SELECT id FROM "Company" WHERE "batchId"='${batchId}' AND "cnpj"='${cnpjAlfa}' LIMIT 1;`).trim();
  step("empresa Alfa localizada (API ou PG)", Boolean(companyIdResolved), { companyId: companyIdResolved });

  // 3. Revisão humana da empresa (a importação deixa reviewStatus=pending;
  //    "empresa importada não é lead até revisão humana") → oportunidade.
  const review = await http("POST", `/api/scout/companies/${companyIdResolved}/review`, {
    decision: "approved",
    reason: `revisão humana E2E ${RUN}`,
  });
  step("empresa revisada/aprovada na Central Scout", review.json.reviewStatus === "approved", {
    status: review.status,
    reviewStatus: review.json.reviewStatus,
  });
  const opp = await http("POST", `/api/scout/companies/${companyIdResolved}/opportunity`, {});
  step("oportunidade criada a partir da empresa", opp.status === 200 || opp.status === 201, {
    status: opp.status,
    opportunityId: opp.json.id ?? opp.json.opportunity?.id,
    error: opp.json.error,
  });
  const opportunityId = opp.json.id ?? opp.json.opportunity?.id ?? opp.json.opportunityId;

  // 4. agent-task via fila (API enfileira → worker consome no Redis real).
  const qBefore = await http("GET", "/api/queue/status");
  const completedBefore = qBefore.json.counts?.main?.completed ?? 0;
  const enq = await http("POST", "/api/missions/enqueue", {
    type: "agent-task",
    payload: { agentId: "scout", input: { query: `jornada ${RUN}` } },
    correlationId: `${RUN}-agent-task`,
  });
  step("agent-task enfileirado (202)", enq.status === 202, { status: enq.status, jobId: enq.json.jobId });
  await waitFor(
    async () => {
      const q = await http("GET", "/api/queue/status");
      return (q.json.counts?.main?.completed ?? 0) > completedBefore ? true : null;
    },
    { timeoutMs: 60000, label: "agent-task completado pelo worker" },
  );
  step("agent-task processado pelo worker (fila compartilhada API↔worker)", true);

  // 5. Missão da oportunidade (síncrona; o Beacon elabora o rascunho e a
  //    missão termina aguardando aprovação humana: stage awaiting_approval).
  const mission = await http("POST", `/api/opportunities/${opportunityId}/mission`, {});
  step("missão da oportunidade executada", mission.status === 200, {
    status: mission.status,
    missionStatus: mission.json.mission?.status ?? mission.json.status,
  });
  const oppAfter = await http("GET", `/api/opportunities/${opportunityId}`);
  const stageAfterMission = oppAfter.json.opportunity?.stage;
  step("oportunidade aguardando aprovação (stage awaiting_approval)", stageAfterMission === "awaiting_approval", {
    stage: stageAfterMission,
  });
  const drafts = await http("GET", "/api/drafts");
  const missionDraft = (Array.isArray(drafts.json) ? drafts.json : []).find((d) => d.opportunityId === opportunityId);
  step("rascunho Beacon da missão existe", Boolean(missionDraft), { draftId: missionDraft?.id, draftStatus: missionDraft?.status });
  // Aprovação humana do rascunho (Central de Aprovações; decide exige
  // role owner/approver — o header operator desta execução não basta).
  const approvals = await http("GET", "/api/approvals?status=pending&action=opportunity.outreach_review");
  const outreachApproval = (Array.isArray(approvals.json) ? approvals.json : []).find((a) => (a.scope ?? "").includes(opportunityId));
  step("aprovação opportunity.outreach_review pendente", Boolean(outreachApproval), { approvalId: outreachApproval?.id });
  const decidedMission = await http(
    "POST",
    `/api/approvals/${outreachApproval.id}/decide`,
    { decision: "approved" },
    { "x-bgo-role": "approver" },
  );
  step("rascunho da missão aprovado por humano (approver)", decidedMission.json.status === "approved" || decidedMission.status === 200, {
    status: decidedMission.status,
    approvalStatus: decidedMission.json.status,
  });
  const oppApproved = await http("GET", `/api/opportunities/${opportunityId}`);
  step("oportunidade avança para followup_planned após aprovação", oppApproved.json.opportunity?.stage === "followup_planned", {
    stage: oppApproved.json.opportunity?.stage,
  });

  // 6. Claim + template aprovados → rascunho Beacon.
  const claimKey = `${RUN}-claim`;
  const claim = await http("POST", "/api/claims", { claimKey, text: `Benefício validado ${RUN}`, category: "feature" });
  step("claim criado", claim.status === 201, { status: claim.status });
  const claimReview = await http("POST", `/api/claims/${claimKey}/transition`, { to: "review" });
  const claimAppr = await http("POST", `/api/claims/${claimKey}/transition`, { to: "approved" });
  step("claim aprovado (draft→review→approved)", claimAppr.json.status === "approved", { status: claimAppr.json.status });
  const templateKey = `${RUN}-tpl`;
  const tpl = await http("POST", "/api/templates", {
    templateKey,
    personaId: "scout",
    offerId: `offer-${RUN}`,
    channel: "email",
    subject: `Proposta ${RUN}`,
    body: `Olá {{companyName}} — {{claim:${claimKey}}}.`,
    claimKeys: [claimKey],
  });
  step("template criado", tpl.status === 201, { status: tpl.status });
  await http("POST", `/api/templates/${templateKey}/transition`, { to: "review" });
  const tplAppr = await http("POST", `/api/templates/${templateKey}/transition`, { to: "approved" });
  step("template aprovado", tplAppr.json.status === "approved", { status: tplAppr.json.status });
  const draft = await http("POST", "/api/beacon/draft", {
    opportunityId,
    templateKey,
    dossier: { companyName: "Empresa Alfa LTDA" },
  });
  step("rascunho Beacon criado (201)", draft.status === 201, { status: draft.status, draftId: draft.json.id });

  // 7. Aprovação humana do canal + dry-run (API) + outreach via fila (worker).
  const appr = await http("POST", "/api/channels/approvals", {
    channel: "email",
    recipient: "contato@empresa-alfa-exemplo.com",
    preview: `Proposta ${RUN} para Empresa Alfa LTDA`,
    templateKey,
    templateVersion: 1,
    claimKeys: [claimKey],
  });
  step("aprovação de mensagem solicitada", appr.status === 200 || appr.status === 201, { status: appr.status, approvalId: appr.json.id });
  const approvalId = appr.json.id;
  const decided = await http("POST", `/api/channels/approvals/${approvalId}/decide`, { decision: "approved", decidedBy: "user:abs06-e2e" });
  step("aprovação humana: approved", decided.json.status === "approved", { status: decided.json.status });
  const dry = await http("POST", "/api/channels/email/dry-run", {
    approvalId,
    from: "remetente@bgo.local",
    to: "contato@empresa-alfa-exemplo.com",
    subject: `Proposta ${RUN}`,
    textBody: `Proposta ${RUN} para Empresa Alfa LTDA`,
  });
  step("dry-run de e-mail registrado (sent=false)", dry.json.status === "dry_run_recorded" && dry.json.sent === false, {
    status: dry.json.status,
    sent: dry.json.sent,
  });
  const enqOut = await http("POST", "/api/missions/enqueue", {
    type: "outreach-dispatch",
    payload: {
      channel: "email",
      approvalId,
      from: "remetente@bgo.local",
      to: "contato@empresa-alfa-exemplo.com",
      subject: `Proposta ${RUN}`,
      textBody: `Proposta ${RUN} para Empresa Alfa LTDA`,
      requestedBy: "user:abs06-e2e",
    },
    correlationId: `${RUN}-outreach`,
  });
  step("outreach-dispatch enfileirado (202)", enqOut.status === 202, { status: enqOut.status });
  // ABS07-T06(c): com o PrismaChannelsStore, o worker VÊ a aprovação da API
  // (mesmo Postgres) — o desfecho correto e seguro agora é o dry-run
  // registrado (dry_run_recorded, sent=false), e NÃO mais blocked_unapproved
  // (que era o comportamento da limitação conhecida da T02, quando o worker
  // tinha um MemoryChannelsStore processo-local e não conseguia verificar a
  // aprovação). O dry-run com aprovação verificada já foi provado acima, na
  // API (dry_run_recorded, sent=false); aqui o worker prova o mesmo.
  await waitFor(
    async () => {
      const wl = readFileSync(WORKER_LOG, "utf8");
      return wl.includes("outreach-dispatch email") && wl.includes("dry_run_recorded") ? true : null;
    },
    { timeoutMs: 60000, label: "worker processar outreach-dispatch (dry_run_recorded no log)" },
  );
  step("worker processou outreach-dispatch: dry-run registrado (approval verificada no store compartilhado; sent=false)", true);

  // 8. Cadência: enroll → draft → approve → schedule → follow-up dispara → pending.
  const cad = await http("POST", `/api/opportunities/${opportunityId}/cadence`, {
    // Política de teste explícita: sem silêncio (0==0) E sem businessDaysOnly
    // (o parse da API usa true como padrão quando omitido — num domingo isso
    // empurraria o follow-up para segunda 00h; documentado no relatório).
    windowPolicy: { timezone: "America/Sao_Paulo", quietStartHour: 0, quietEndHour: 0, businessDaysOnly: false },
  });
  step("cadência criada (201)", cad.status === 201, { status: cad.status, cadenceId: cad.json.id });
  const cadDraft = await http("POST", `/api/opportunities/${opportunityId}/cadence/draft`, {});
  step("cadência: rascunho (drafted)", cadDraft.json.state === "drafted", { state: cadDraft.json.state });
  const cadAppr = await http("POST", `/api/opportunities/${opportunityId}/cadence/approve`, {});
  step("cadência: aprovada", cadAppr.json.state === "approved", { state: cadAppr.json.state });
  // followUpAt no passado: o delay é clampado a 0 e o job dispara de imediato
  // (caminho "vencido → dispara agora", por design do scheduleFollowUp).
  const past = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const sched = await http("POST", `/api/opportunities/${opportunityId}/cadence/schedule`, { followUpAt: past });
  step("follow-up agendado (scheduled)", sched.json.state === "scheduled", {
    state: sched.json.state,
    nextFollowUpAt: sched.json.nextFollowUpAt,
  });
  await waitFor(
    async () => {
      const c = await http("GET", `/api/opportunities/${opportunityId}/cadence`);
      return c.json.state === "pending" ? true : null;
    },
    { timeoutMs: 90000, label: "follow-up disparar (cadência → pending)" },
  );
  step("follow-up disparado pelo worker (cadência → pending, novo ciclo)", true);
  const timeline = await http("GET", `/api/opportunities/${opportunityId}/timeline`);
  const kinds = (timeline.json.events ?? []).map((e) => e.kind);
  step("timeline registra followup_scheduled + followup_due", kinds.includes("followup_scheduled") && kinds.includes("followup_due"), { kinds });

  // 9. Analytics reconciliado com a jornada.
  const funnel = await http("GET", "/api/analytics/funnel");
  const opps = await http("GET", "/api/opportunities");
  const oppList = Array.isArray(opps.json.items) ? opps.json.items : [];
  const rec = funnel.json.reconciliation ?? {};
  step("analytics/funnel reconcilia (ok=true, sem mismatches)", funnel.json.reconciliation?.ok === true && (rec.mismatches ?? []).length === 0, {
    reconciliation: funnel.json.reconciliation,
    funnel: JSON.stringify(funnel.json.funnel).slice(0, 300),
    opportunitiesListed: oppList.length,
  });

  // 10. Verificação direta no PostgreSQL (persistência compartilhada).
  const pgCounts = {
    importBatch: Number(psql(`SELECT count(*) FROM "ImportBatch" WHERE fonte='${RUN}';`)),
    companies: Number(psql(`SELECT count(*) FROM "Company" WHERE "batchId"='${batchId}';`)),
    opportunity: Number(psql(`SELECT count(*) FROM "Opportunity" WHERE id='${opportunityId}';`)),
    mission: Number(psql(`SELECT count(*) FROM "Mission" WHERE "opportunityId"='${opportunityId}';`)),
    cadence: Number(psql(`SELECT count(*) FROM "Cadence" WHERE "opportunityId"='${opportunityId}';`)),
    timeline: Number(psql(`SELECT count(*) FROM "TimelineEvent" WHERE "opportunityId"='${opportunityId}';`)),
  };
  step("PostgreSQL contém os dados da jornada (API + worker, mesma base)", pgCounts.importBatch === 1 && pgCounts.companies === 2 && pgCounts.opportunity === 1 && pgCounts.mission >= 1 && pgCounts.cadence === 1 && pgCounts.timeline >= 3, pgCounts);

  // Dashboard por fila dedicada (T02) com dados reais.
  const dash = await http("GET", "/api/ops/dashboard");
  step("dashboard de filas dedicadas responde com contagens reais", Boolean(dash.json.queues?.import), {
    queues: dash.json.queues ? Object.keys(dash.json.queues) : null,
  });
} catch (e) {
  log(`ERRO: ${(e).message}`);
  steps.push({ name: "execução", ok: false, detail: String((e).message ?? e) });
} finally {
  const stop = async (proc, label) => {
    if (!proc || proc.exitCode !== null) return proc?.exitCode ?? null;
    proc.kill("SIGTERM");
    const code = await new Promise((resolve) => {
      const t = setTimeout(() => {
        try {
          proc.kill("SIGKILL");
        } catch {}
        resolve(null);
      }, 10000);
      proc.once("exit", (c) => {
        clearTimeout(t);
        resolve(c);
      });
    });
    log(`${label} encerrado (SIGTERM) exit=${code}`);
    return code;
  };
  const apiExit = await stop(apiProc, "API");
  const workerExit = await stop(workerProc, "worker");
  const passed = steps.filter((s) => s.ok).length;
  const summary = {
    run: RUN,
    startedAt: new Date(startedAt).toISOString(),
    durationMs: Date.now() - startedAt,
    apiPid: apiProc?.pid ?? null,
    workerPid: workerProc?.pid ?? null,
    apiExit,
    workerExit,
    ports: { api: 4181, postgres: 5437, redis: 6387 },
    databaseUrl: DATABASE_URL.replace(/:[^:@/]+@/, ":***@"),
    redisUrl: REDIS_URL,
    steps,
    passed,
    failed: steps.length - passed,
  };
  writeFileSync(SUMMARY_JSON, JSON.stringify(summary, null, 2));
  log(`RESUMO: ${passed}/${steps.length} passos PASS; apiExit=${apiExit} workerExit=${workerExit}`);
  process.exit(passed === steps.length ? 0 : 1);
}
