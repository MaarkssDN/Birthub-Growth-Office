import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright-core";

/**
 * ABS02-T02 — jornada E2E Onda 16 no navegador (Playwright/Chromium headless).
 *
 * CSV → IA qualifica (agentTask por step) → rascunho Beacon → Pledge →
 * fila de revisão. Reutiliza o harness dos scripts pw-onda*.mjs.
 *
 * Pré-requisitos (o script NÃO sobe servidores):
 *   API em http://127.0.0.1:4181 e Web em http://127.0.0.1:4180
 *   (ex.: sh scripts/bgo-start.sh --dev --worker, com BGO_SEED_OWNER_PASSWORD)
 *   BGO_ADMIN_PASSWORD com a senha do owner@bgo.local
 *
 * Verificações no navegador + via API autenticada no contexto da página:
 *  - import CSV sintético (2 empresas) e aprovação da Alfa
 *  - criação da oportunidade e execução da missão (6 agentes)
 *  - runs com SIMULADO e steps visíveis na tabela da missão
 *  - rascunho Beacon visível; aprovação pendente na Central
 *  - GET /api/missions/:id: steps com decisão agentTask (promptKey/simulated)
 * Saída: evidencias/ABSOLUTE/ABS02/ABS02-T02/pw-abs02-journey.{json,log} + PNGs.
 */

const OUT_DIR = resolve("evidencias/ABSOLUTE/ABS02/ABS02-T02");
mkdirSync(OUT_DIR, { recursive: true });

const BASE_URL = process.env.BGO_WEB_URL ?? "http://127.0.0.1:4180";
const API_URL = process.env.BGO_API_URL ?? "http://127.0.0.1:4181";
const PASSWORD = process.env.BGO_ADMIN_PASSWORD ?? process.env.BGO_TEST_PASSWORD;
if (!PASSWORD) {
  console.error("BGO_ADMIN_PASSWORD é obrigatória (GENESIS G02: sem senha padrão)");
  process.exit(2);
}

const results = [];
const pageErrors = [];
const consoleErrors = [];

function record(name, passed, detail = "") {
  const line = `${passed ? "PASS" : "FAIL"} | ${name}${detail ? ` — ${detail}` : ""}`;
  results.push({ name, passed, detail, line });
  console.log(line);
}

async function loginIfNeeded(page) {
  await page.goto(BASE_URL, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1000);
  const hasNav = (await page.locator("nav button:has-text('Scout')").count()) > 0;
  if (!hasNav) {
    const loginCard = page.locator(".card").last();
    await loginCard.locator("input[type=email]").fill("owner@bgo.local");
    await loginCard.locator("input[type=password]").fill(PASSWORD);
    await page.click("button:has-text('Entrar')");
    await page.waitForSelector("nav button:has-text('Scout')", { timeout: 15000 });
  }
}

const CSV = [
  "cnpj,razao_social,nome_fantasia,cnae,porte,situacao,municipio,uf",
  "11.222.333/0001-81,ALFA SISTEMAS B2B LTDA,Alfa Cloud,6201-5/01,MEDIO,ATIVA,Sao Paulo,SP",
  "11.444.777/0001-61,BETA ANALYTICS S.A.,Beta Data,6202-3/00,EPP,ATIVA,Curitiba,PR",
].join("\n");

// Chromium: playwright-core 1.49.1 procura o headless_shell-1148, que não
// está instalado nesta VM; usa o Chrome for Testing 156 já presente em
// ~/.cache/ms-playwright/chromium-1248 (ou BGO_CHROMIUM_PATH).
const CHROMIUM_PATH =
  process.env.BGO_CHROMIUM_PATH ??
  `${process.env.HOME}/.cache/ms-playwright/chromium-1248/chrome-linux/chrome`;
const browser = await chromium.launch({
  headless: true,
  ...(existsSync(CHROMIUM_PATH) ? { executablePath: CHROMIUM_PATH } : {}),
});
let missionId = null;

try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  page.on("pageerror", (err) => pageErrors.push(err.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });

  await loginIfNeeded(page);
  record("login owner@bgo.local", true);

  // 1. Scout: importa CSV sintético
  await page.click("nav button:has-text('Scout')");
  await page.waitForSelector("[data-testid='scout-csv-input']", { timeout: 8000 });
  await page.fill("[data-testid='scout-csv-input']", CSV);
  await page.click("[data-testid='scout-import-btn']");
  await page.waitForTimeout(1200);
  const rowAlfa = page.locator("[data-testid='scout-row-11222333000181']");
  record("CSV importado: Alfa aparece na tabela", (await rowAlfa.count()) > 0);
  await page.screenshot({ path: resolve(OUT_DIR, "01-scout-import.png"), fullPage: true });

  // 2. Aprova a Alfa e cria a oportunidade
  const approveBtn = page.locator("[data-testid='scout-approve-btn-11222333000181']");
  if ((await approveBtn.count()) > 0) {
    await approveBtn.click();
    await page.waitForTimeout(800);
  }
  const createOppBtn = page.locator("[data-testid='scout-create-opp-btn-11222333000181']");
  record("botão criar oportunidade visível", (await createOppBtn.count()) > 0);
  if ((await createOppBtn.count()) > 0) {
    await createOppBtn.click();
    await page.waitForTimeout(1000);
  }
  await page.screenshot({ path: resolve(OUT_DIR, "02-scout-approved.png"), fullPage: true });

  // 3. Pipeline: abre a oportunidade e executa a missão (6 agentes)
  await page.click("nav button:has-text('Pipeline')");
  await page.waitForSelector("[data-testid='pipeline-opportunities-table']", { timeout: 8000 });
  const oppRow = page.locator("[data-testid^='pipeline-opp-row-']").first();
  record("oportunidade listada no pipeline", (await oppRow.count()) > 0);
  const oppId = (await oppRow.getAttribute("data-testid"))?.replace("pipeline-opp-row-", "") ?? "";
  const openBtn = page.locator(`[data-testid='pipeline-open-opp-${oppId}']`);
  if ((await openBtn.count()) > 0) {
    await openBtn.click();
    await page.waitForTimeout(1000);
  }
  const runBtn = page.locator("[data-testid='pipeline-run-mission-btn']");
  record("botão executar missão visível", (await runBtn.count()) > 0);
  if ((await runBtn.count()) > 0) {
    await runBtn.click();
    await page.waitForSelector("[data-testid='pipeline-mission-runs-table']", { timeout: 30000 });
    await page.waitForTimeout(1500);
  }
  await page.screenshot({ path: resolve(OUT_DIR, "03-pipeline-mission.png"), fullPage: true });

  // 4. Verificações na tabela de runs (visível) + draft + aprovação
  const runsTable = page.locator("[data-testid='pipeline-mission-runs-table']");
  const runsText = (await runsTable.innerText().catch(() => "")) ?? "";
  for (const agent of ["scout", "meridian", "beacon", "pledge"]) {
    record(`run do agente ${agent} visível na tabela`, runsText.includes(agent));
  }
  record("runs marcados SIMULADO", runsText.includes("SIMULADO"));
  const draft = page.locator("[data-testid='pipeline-beacon-draft']");
  record("rascunho Beacon visível (sem envio)", (await draft.count()) > 0);
  const draftText = (await draft.innerText().catch(() => "")) ?? "";
  record("rascunho contém marca SIMULADO", draftText.includes("SIMULADO"));

  // 5. Via API autenticada (no contexto da página): steps com agentTask persistido.
  // Usa caminho relativo /api (proxy do Vite dev) — fetch direto p/ :4181
  // falha por CORS (a API não habilita CORS; o app usa o proxy).
  const missionCheck = await page.evaluate(async () => {
    const token = sessionStorage.getItem("bgo_token");
    const missionsRes = await fetch(`/api/missions`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!missionsRes.ok) return { ok: false, error: `GET /api/missions HTTP ${missionsRes.status}` };
    const missions = await missionsRes.json();
    const awaiting = missions.filter((m) => m.status === "awaiting_approval");
    if (awaiting.length === 0) return { ok: false, error: "nenhuma missão awaiting_approval" };
    const mission = awaiting[awaiting.length - 1];
    const detailRes = await fetch(`/api/missions/${mission.id}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!detailRes.ok) return { ok: false, error: `GET /api/missions/:id HTTP ${detailRes.status}` };
    const detail = await detailRes.json();
    const stepsWithTask = [];
    for (const run of detail.runs ?? []) {
      for (const step of run.steps ?? []) {
        const d = step.decision ?? {};
        if (d.agentTask) stepsWithTask.push({ agentId: run.agentId, ...d.agentTask });
      }
    }
    return {
      ok: true,
      missionId: mission.id,
      status: mission.status,
      stepsWithTask,
      approvals: (detail.approvals ?? []).length,
    };
  });
  if (missionCheck.ok) {
    missionId = missionCheck.missionId;
    const agents = missionCheck.stepsWithTask.map((s) => s.agentId).sort();
    record("API: missão awaiting_approval", true, `mission=${missionCheck.missionId}`);
    record("API: steps com agentTask persistido (scout/beacon/pledge)", ["beacon", "pledge", "scout"].every((a) => agents.includes(a)), JSON.stringify(missionCheck.stepsWithTask));
    record(
      "API: agentTask steps com simulated=true e provider mock",
      missionCheck.stepsWithTask.every((s) => s.simulated === true && s.provider === "mock"),
    );
    record("API: aprovação pendente vinculada à missão", missionCheck.approvals >= 1, `${missionCheck.approvals} aprovação(ões)`);
  } else {
    record("API: verificação da missão", false, missionCheck.error ?? "");
  }

  // 6. Central de Aprovações: fila de revisão mostra a solicitação
  await page.click("nav button:has-text('Aprovações')");
  await page.waitForTimeout(1000);
  const approvalsBody = await page.locator("main").innerText().catch(() => "");
  record("Central de Aprovações lista solicitação da missão", approvalsBody.includes("opportunity.outreach_review") || approvalsBody.includes("Aprovar"));
  await page.screenshot({ path: resolve(OUT_DIR, "04-aprovacoes.png"), fullPage: true });

  await ctx.close();
} catch (e) {
  record("execução do script", false, e instanceof Error ? e.message : String(e));
} finally {
  await browser.close();
}

const failed = results.filter((r) => !r.passed).length;
const summary = {
  tool: "pw-abs02-journey",
  baseUrl: BASE_URL,
  apiUrl: API_URL,
  missionId,
  total: results.length,
  passed: results.length - failed,
  failed,
  pageErrors,
  consoleErrors: consoleErrors.slice(0, 10),
  results,
  generatedAt: new Date().toISOString(),
};
writeFileSync(resolve(OUT_DIR, "pw-abs02-journey.json"), JSON.stringify(summary, null, 2));
writeFileSync(resolve(OUT_DIR, "pw-abs02-journey.log"), results.map((r) => r.line).join("\n") + "\n");
console.log(`\nTOTAL: ${results.length - failed}/${results.length} PASS${failed > 0 ? ` — ${failed} FAIL` : ""}`);
if (pageErrors.length > 0) console.log(`pageErrors: ${JSON.stringify(pageErrors)}`);
process.exit(failed > 0 ? 1 : 0);
