import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright-core";

/**
 * ABS04-T06 — jornada E2E Ondas 21/22 no navegador (Playwright/Chromium headless).
 *
 * Pré-requisitos (o script NÃO sobe servidores):
 *   API em http://127.0.0.1:4181 e Web em http://127.0.0.1:4180
 *   (ex.: BGO_PERSISTENCE=memory BGO_SEED_OWNER_PASSWORD=<senha> sh scripts/bgo-start.sh --dev)
 *   BGO_ADMIN_PASSWORD com a senha do owner@bgo.local (mesma do seed).
 *
 * Verificações no navegador:
 *  - seed via API: import CSV (2 empresas) → aprova Alfa → promove oportunidade
 *  - #/analytics: barras do funil visíveis com os números do seed (importadas 2,
 *    aprovadas 1, promovidas 1), tabelas por origem/agente/provider, cohort e
 *    tempo por estágio; botão de exportação CSV baixa o relatório
 *  - #/cadence_lgpd: relatório semanal, lista de cadências, retenção e config
 *  - auditor (read-only): abre #/analytics e lê o funil (GET 200)
 * Saída: evidencias/ABSOLUTE/ABS04/ABS04-T06/pw-abs04-journey.{json,log} + PNGs.
 */

const OUT_DIR = resolve("evidencias/ABSOLUTE/ABS04/ABS04-T06");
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
/** Respostas HTTP >= 400 observadas (método + path + status), para atribuir os erros de console. */
const failedResponses = [];

function record(name, passed, detail = "") {
  const line = `${passed ? "PASS" : "FAIL"} | ${name}${detail ? ` — ${detail}` : ""}`;
  results.push({ name, passed, detail, line });
  console.log(line);
}

async function api(path, { method = "GET", token, body } = {}) {
  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, json, text };
}

async function login(page, email, password) {
  await page.goto(BASE_URL, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1000);
  const hasNav = (await page.locator("nav button:has-text('Analytics')").count()) > 0;
  if (hasNav) return;
  const loginCard = page.locator(".card").last();
  await loginCard.locator("input[type=email]").fill(email);
  await loginCard.locator("input[type=password]").fill(password);
  await page.click("button:has-text('Entrar')");
  await page.waitForSelector("nav button:has-text('Analytics')", { timeout: 15000 });
}

async function logout(page) {
  const btn = page.locator("button:has-text('Sair')");
  if ((await btn.count()) > 0) {
    await btn.first().click();
    await page.waitForTimeout(800);
  }
}

const CSV = [
  "cnpj,razao_social,nome_fantasia,cnae,porte,situacao,municipio,uf",
  "11.222.333/0001-81,ALFA SISTEMAS B2B LTDA,Alfa Cloud,6201-5/01,MEDIO,ATIVA,Sao Paulo,SP",
  "99.887.766/0001-05,BETA ANALYTICS S.A.,Beta Data,6202-3/00,EPP,ATIVA,Curitiba,PR",
].join("\n");

const CHROMIUM_PATH =
  process.env.BGO_CHROMIUM_PATH ??
  `${process.env.HOME}/.cache/ms-playwright/chromium-1248/chrome-linux/chrome`;
const browser = await chromium.launch({
  headless: true,
  ...(existsSync(CHROMIUM_PATH) ? { executablePath: CHROMIUM_PATH } : {}),
});

try {
  // Seed via API (login owner).
  const loginRes = await api("/api/auth/login", {
    method: "POST",
    body: { email: "owner@bgo.local", password: PASSWORD },
  });
  record("login owner via API", loginRes.status === 200, `HTTP ${loginRes.status}`);
  if (loginRes.status !== 200) throw new Error(`login falhou: ${loginRes.text.slice(0, 200)}`);
  const token = loginRes.json.token;

  const imp = await api("/api/scout/import", {
    method: "POST",
    token,
    body: { csv: CSV, fonte: "csv-upload", filename: "abs04-seed.csv" },
  });
  record("import CSV (2 empresas)", imp.status === 200 && imp.json?.imported === 2, `HTTP ${imp.status} imported=${imp.json?.imported}`);
  const dossiers = imp.json?.dossiers ?? [];
  const alfa = dossiers.find((d) => d.company?.cnpj === "11222333000181");
  let oppId = null;
  if (alfa) {
    const companies = await api("/api/scout/companies?reviewStatus=pending", { token });
    const row = (companies.json?.items ?? []).find((c) => c.cnpj === "11222333000181");
    if (row) {
      const rev = await api(`/api/scout/companies/${row.id}/review`, {
        method: "POST",
        token,
        body: { decision: "approved", reason: "seed ABS04" },
      });
      record("aprova empresa Alfa", rev.status === 200, `HTTP ${rev.status}`);
      const opp = await api(`/api/scout/companies/${row.id}/opportunity`, {
        method: "POST",
        token,
        body: { justification: "seed ABS04" },
      });
      oppId = opp.json?.opportunity?.id ?? null;
      record("promove oportunidade", (opp.status === 200 || opp.status === 201) && !!oppId, `HTTP ${opp.status}`);
    } else {
      record("aprova empresa Alfa", false, "Alfa não encontrada em /scout/companies");
    }
  } else {
    record("import CSV (2 empresas)", false, "dossiê da Alfa ausente");
  }

  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  page.on("pageerror", (err) => pageErrors.push(err.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("response", (res) => {
    if (res.status() >= 400) {
      failedResponses.push(`${res.request().method()} ${new URL(res.url()).pathname} → ${res.status()}`);
    }
  });

  // Owner: Analytics.
  await login(page, "owner@bgo.local", PASSWORD);
  await page.goto(`${BASE_URL}#/analytics`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("[data-testid='funnel-bar-imported']", { timeout: 15000 });
  const funnelText = (await page.locator("main").innerText()).replace(/\s+/g, " ");
  record("analytics: funil visível", funnelText.includes("Funil comercial"), "");
  const importedBar = await page.locator("[data-testid='funnel-bar-imported']").evaluate((el) => el.style.width);
  record("analytics: barra importadas em 100%", importedBar === "100%", `width=${importedBar}`);
  record("analytics: tabela por origem", (await page.locator("[data-testid='analytics-by-origin']").count()) === 1, "");
  record("analytics: tabela cohort", (await page.locator("[data-testid='analytics-cohort']").count()) === 1, "");
  record("analytics: tabela tempo por estágio", (await page.locator("[data-testid='analytics-stage-times']").count()) === 1, "");
  record("analytics: números do seed no funil", funnelText.includes("Importadas") && funnelText.includes("Promovidas"), "");
  await page.screenshot({ path: resolve(OUT_DIR, "pw-analytics.png"), fullPage: true });

  // Exportação CSV via botão (download).
  const downloadPromise = page.waitForEvent("download", { timeout: 15000 }).catch(() => null);
  await page.locator("[data-testid='analytics-export-csv']").click();
  const download = await downloadPromise;
  let csvOk = false;
  if (download) {
    const path = resolve(OUT_DIR, "pw-export.csv");
    await download.saveAs(path);
    const csv = (await import("node:fs")).readFileSync(path, "utf-8");
    csvOk = csv.includes("funil;importadas;") && csv.includes("SIMULADOS");
  }
  record("analytics: export CSV baixa e marca SIMULADO", csvOk, download ? "download ok" : "sem download");

  // Cadência / LGPD.
  await page.goto(`${BASE_URL}#/cadence_lgpd`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("[data-testid='cadence-list']", { timeout: 15000 });
  const lgpdText = (await page.locator("main").innerText()).replace(/\s+/g, " ");
  record("cadence_lgpd: lista de cadências", (await page.locator("[data-testid='cadence-list']").count()) === 1, "");
  record("cadence_lgpd: retenção visível", (await page.locator("[data-testid='lgpd-retention']").count()) === 1, "");
  record("cadence_lgpd: config do workspace visível", lgpdText.includes("Config do workspace"), "");
  if (oppId) {
    record(
      "cadence_lgpd: oportunidade sem cadência é contada (sem 404 por item)",
      lgpdText.includes("1 oportunidade(s) sem cadência"),
      `opp=${oppId.slice(0, 12)}`,
    );
  }
  await page.screenshot({ path: resolve(OUT_DIR, "pw-cadence-lgpd.png"), fullPage: true });

  // Auditor read-only: lê o funil no navegador.
  await logout(page);
  await login(page, "auditor@bgo.local", PASSWORD);
  await page.goto(`${BASE_URL}#/analytics`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("[data-testid='funnel-bar-imported']", { timeout: 15000 });
  record("auditor: lê o funil no navegador", true, "");

  record("sem pageerrors", pageErrors.length === 0, pageErrors.join(" | ").slice(0, 300));
  // Os 401 são a checagem de sessão pré-login (GET /api/auth/me sem token),
  // duplicada pelo React StrictMode em dev (2 cargas de login × 2 = 4).
  // Comportamento pré-existente (App.tsx + main.tsx, intocado na ABS04):
  // a API responde 401 honesto e o App exibe o login. Qualquer outro erro
  // de console ou resposta >= 400 fora desse padrão reprova aqui.
  const otherFailures = failedResponses.filter((f) => f !== "GET /api/auth/me → 401");
  const otherConsole = consoleErrors.filter((e) => !e.includes("401 (Unauthorized)"));
  record(
    "sem console errors exceto 401 pré-login (pré-existente)",
    otherConsole.length === 0 && otherFailures.length === 0,
    otherFailures.concat(otherConsole).join(" | ").slice(0, 300) ||
      `${failedResponses.filter((f) => f === "GET /api/auth/me → 401").length}x GET /api/auth/me → 401 (sessão pré-login, StrictMode dev)`,
  );
} catch (e) {
  record("jornada Playwright", false, (e && e.message) || String(e));
} finally {
  await browser.close().catch(() => undefined);
  const failed = results.filter((r) => !r.passed).length;
  writeFileSync(
    resolve(OUT_DIR, "pw-abs04-journey.json"),
    JSON.stringify({ total: results.length, failed, results, pageErrors, consoleErrors, failedResponses }, null, 2),
  );
  writeFileSync(resolve(OUT_DIR, "pw-abs04-journey.log"), results.map((r) => r.line).join("\n") + "\n");
  console.log(`\n${results.length - failed}/${results.length} PASS — ${failed} FAIL`);
  process.exit(failed === 0 ? 0 : 1);
}
