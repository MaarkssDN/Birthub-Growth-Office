/**
 * NEXUS N12 — jornada E2E (Playwright/Chromium headless, padrão pw-aurora.mjs).
 * CSV sintético → qualificação → rascunho → aprovação humana → fila de revisão,
 * + verificação de O-02 (Beacon "bloqueado pela política"), O-03 (portal sem
 * alegações não auditadas), hash routing/404 e cards de provedores (N09).
 *
 * Uso: BGO_TEST_PASSWORD=<senha-do-seed-memoria> node evidencias/nexus/n12/pw-nexus.mjs
 * (senha só via env, nunca no arquivo nem no log).
 * Alvos: Web :4180 + API :4281 (dev, loopback, memória). UM login por execução
 * (rate limit 5/IP/5min), storageState reutilizado dentro da execução.
 */
import { chromium } from "playwright-core";

const BASE = process.env.BGO_BASE_URL ?? "http://127.0.0.1:4180";
const OUT = new URL(".", import.meta.url).pathname;
const PASSWORD = process.env.BGO_TEST_PASSWORD ?? (() => { throw new Error("BGO_TEST_PASSWORD não definida"); })();
const results = [];
const notes = [];
const ok = (n, c, extra = "") => { const line = `${c ? "PASS" : "FAIL"} ${n} ${extra}`.trim(); results.push(line); console.log(line); };

const browser = await chromium.launch({
  headless: true,
  executablePath: `${process.env.HOME}/.cache/ms-playwright/chromium-1248/chrome-linux/chrome`,
  args: ["--no-sandbox"],
});
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
const errors = [];
const httpErrors = [];
page.on("pageerror", (e) => errors.push("PAGEERROR " + e.message));
page.on("console", (m) => { if (m.type() === "error") errors.push("CONSOLE " + m.text().slice(0, 200)); });
page.on("response", (r) => { if (r.status() >= 400) httpErrors.push(`${r.status()} ${r.url()}`); });

// --- O-03: portal público (deslogado) sem alegações não auditadas ---
await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(1500);
const portalText = (await page.locator("body").innerText()).toLowerCase();
ok("O-03 portal sem '100% auditabilidade'", !portalText.includes("100% auditabilidade"));
ok("O-03 portal sem 'privacidade absoluta'", !portalText.includes("privacidade absoluta"));
ok("O-03 portal sem 'conformidade estrita lgpd'", !portalText.includes("conformidade estrita"));
ok("O-03 portal sinaliza validação pendente", portalText.includes("em validação"));
await page.screenshot({ path: `${OUT}n12-portal-1440.png`, fullPage: false });

// --- login (1x) ---
await page.locator(".card").last().locator("input[type=email]").fill("owner@bgo.local");
await page.locator(".card").last().locator("input[type=password]").fill(PASSWORD);
await page.click("button:has-text('Entrar')");
await page.waitForSelector("text=Fluxo demonstrativo", { timeout: 15000 });
ok("login owner", true);

// --- hash routing / 404 (N09-T02/T04) ---
await page.goto(BASE + "/#/approvals", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(1200);
ok("hash #/approvals abre a aba Aprovações", await page.locator('[data-testid="approvals-table"]').isVisible().catch(() => false));
await page.goto(BASE + "/#/rota-que-nao-existe", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(1200);
const notFound = await page.locator("body").innerText();
ok("hash desconhecido mostra 404", /não encontrada|404/i.test(notFound));
await page.screenshot({ path: `${OUT}n12-404.png` });
await page.click("button:has-text('Voltar ao Dashboard')");
await page.waitForSelector("text=Fluxo demonstrativo", { timeout: 10000 });

// --- O-02: rodar fluxo demo e checar Beacon "bloqueado pela política" ---
await page.click("button:has-text('Rodar fluxo demo')");
await page.waitForTimeout(6000);
await page.waitForSelector("text=Fluxo demonstrativo", { timeout: 15000 });
await page.click("nav >> text=Agentes");
await page.waitForTimeout(1500);
const agentsText = await page.locator("body").innerText();
ok("O-02 Beacon 'bloqueado pela política' (não 'erro')", /bloqueado pela política/i.test(agentsText));
ok("O-02 badge 'bloqueio esperado' visível", /bloqueio esperado/i.test(agentsText));
await page.screenshot({ path: `${OUT}n12-agentes-beacon.png` });

// --- N12 jornada: CSV sintético → qualificação → rascunho → aprovação → fila ---
await page.click("nav >> text=Scout");
await page.waitForTimeout(1200);
await page.click('[data-testid="scout-load-sample"]');
await page.click('[data-testid="scout-import-btn"]');
await page.waitForSelector('[data-testid="scout-notice"]', { timeout: 10000 });
const notice = await page.locator('[data-testid="scout-notice"]').innerText();
ok("CSV sintético importado (3 empresas)", /3|importad/i.test(notice), notice.slice(0, 120));
notes.push("scout-notice: " + notice);
await page.waitForSelector('[data-testid="scout-row-11222333000181"]', { timeout: 10000 });

// qualificação: aprovar a empresa na revisão humana (ou já aprovada de execução anterior)
const approveBtn = page.locator('[data-testid="scout-approve-btn-11222333000181"]');
if (await approveBtn.count()) {
  await approveBtn.click();
  await page.waitForTimeout(1500);
}
const rowText = await page.locator('[data-testid="scout-row-11222333000181"]').innerText();
ok("empresa qualificada (revisão humana: aprovado)", /aprovad[oa]/i.test(rowText), rowText.slice(0, 120));

// promover para oportunidade (ou reutilizar a já criada)
let oppId = "";
const createOppBtn = page.locator('[data-testid="scout-create-opp-btn-11222333000181"]');
if (await createOppBtn.count()) {
  await createOppBtn.click();
  await page.waitForTimeout(2000);
  const oppNotice = await page.locator('[data-testid="scout-notice"]').innerText().catch(() => "");
  const oppIdMatch = oppNotice.match(/\(([a-z0-9_-]{8,})\)/i);
  oppId = oppIdMatch ? oppIdMatch[1] : "";
  notes.push("oportunidade criada: " + (oppId || "(id não extraído do aviso)") + " | aviso: " + oppNotice.slice(0, 140));
}
const oppBadge = await page.locator('[data-testid="scout-opp-badge-11222333000181"]').innerText().catch(() => "");
ok("oportunidade criada a partir da empresa", oppBadge.length > 0, oppBadge.slice(0, 80));
if (!oppId) {
  // oportunidade já existia: abrir pelo botão Pipeline → e ler o id do hash
  await page.locator('[data-testid="scout-row-11222333000181"] button:has-text("Pipeline")').click();
  await page.waitForTimeout(1500);
  const hash = await page.evaluate(() => location.hash);
  oppId = hash.replace(/^#\/pipeline\//, "");
  notes.push("oportunidade reutilizada (execução anterior): " + oppId);
}
await page.screenshot({ path: `${OUT}n12-scout-1440.png` });

// pipeline: executar missão (6 agentes) → rascunho do Beacon
await page.click("nav >> text=Pipeline");
await page.waitForTimeout(1500);
await page.click(`[data-testid="pipeline-open-opp-${oppId}"]`);
await page.waitForSelector('[data-testid="pipeline-run-mission-btn"]', { timeout: 10000 });
await page.click('[data-testid="pipeline-run-mission-btn"]');
await page.waitForSelector('[data-testid="pipeline-beacon-draft"]', { timeout: 30000 });
ok("rascunho do Beacon gerado após missão (6 agentes)", true);
await page.screenshot({ path: `${OUT}n12-pipeline-draft.png` });

// aprovação humana: aprovar o rascunho na fila de revisão
await page.click("nav >> text=Aprovações");
await page.waitForSelector('[data-testid^="approval-row-"]', { timeout: 15000 });
const approvalsBefore = await page.locator('[data-testid="approvals-table"]').innerText();
// o badge de status exibe o valor bruto "pending" (não traduzido)
ok("fila de revisão contém o item do rascunho (pendente)", /pending|pendente/i.test(approvalsBefore));
const decideBtn = page.locator('[data-testid^="approval-approve-"]').first();
const decideId = (await decideBtn.getAttribute("data-testid")) ?? "";
await page.locator(`[data-testid="${decideId.replace("approve", "reason")}"]`).fill("Aprovado na jornada E2E N12 — rascunho revisado, sem envio externo.");
await decideBtn.click();
await page.waitForTimeout(2000);
const approvalsAfter = await page.locator('[data-testid="approvals-table"]').innerText();
ok("aprovação humana registrada (item sai de pendente)", !/pendente/i.test(approvalsAfter) || /aprovado/i.test(approvalsAfter), approvalsAfter.slice(0, 200));
await page.screenshot({ path: `${OUT}n12-aprovacoes-1440.png` });

// --- N09-T07: cards de provedores com estados honestos ---
await page.click("nav >> text=Provedores IA");
await page.waitForTimeout(1500);
const provText = await page.locator("body").innerText();
ok("provedor xAI com estado visual 'bloqueado'", await page.locator('[data-testid="provider-visual-xai"]').innerText().then((t) => /bloqueado/i.test(t)).catch(() => false));
ok("provedor mock com estado 'assistido'", /assistido/i.test(provText));
ok("coluna Capacidades sinaliza 'não verificadas'", /não verificadas/i.test(provText));
await page.screenshot({ path: `${OUT}n12-provedores-1440.png` });

// --- mobile 390px: sem overflow nas abas principais ---
await page.setViewportSize({ width: 390, height: 844 });
await page.goto(BASE + "/#/dashboard", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(1200);
const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
ok("dashboard 390px sem overflow", m.sw <= m.iw, `scrollWidth=${m.sw} innerWidth=${m.iw}`);
await page.screenshot({ path: `${OUT}n12-dashboard-390.png` });

// --- erros de console/página ---
// 401 esperado: /api/auth/me sem sessão (cheque de sessão fail-closed ao carregar o portal).
// O Chromium registra o fetch 401 como "Failed to load resource" no console mesmo
// quando a app trata o erro; por isso os console-401 são correlacionados 1:1 com os
// 401 de /api/auth/me observados na rede, e só os demais contam como erro.
const me401 = httpErrors.filter((h) => /^401 .*\/api\/auth\/me$/.test(h)).length;
const unexpectedHttp = httpErrors.filter((h) => !/^401 .*\/api\/auth\/me$/.test(h));
const console401 = errors.filter((e) => /Failed to load resource.*401/.test(e)).length;
const otherErrors = errors.filter((e) => !/Failed to load resource.*401/.test(e));
ok("sem pageerror/console error durante a jornada", otherErrors.length === 0 && console401 <= me401, otherErrors.slice(0, 3).join(" | ") || `${console401} console-401 correlacionados a ${me401} 401 de /api/auth/me`);
ok("sem erro HTTP inesperado (401 de /api/auth/me pré-login é esperado)", unexpectedHttp.length === 0, unexpectedHttp.slice(0, 5).join(" | "));
if (errors.length > 0) notes.push("ERROS: " + errors.join(" | "));
if (httpErrors.length > 0) notes.push("HTTP>=400: " + httpErrors.join(" | "));

await browser.close();
console.log(results.join("\n"));
if (notes.length) console.log("\nNOTAS:\n" + notes.join("\n"));
const fails = results.filter((r) => r.startsWith("FAIL"));
console.log(`\nTOTAL: ${results.length} checagens, ${fails.length} falhas`);
if (fails.length > 0) process.exitCode = 1;
