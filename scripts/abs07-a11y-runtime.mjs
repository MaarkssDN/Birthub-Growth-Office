/**
 * ABS07 — provas runtime no navegador (T01 + T02 + T03).
 *
 * T01: nome acessível de TODOS os controles visíveis (input/select/textarea)
 *   nas abas scout, icp (+ 3 modais da onda12), offers, dossier e
 *   ai_providers — algoritmo de nome simplificado (aria-labelledby >
 *   aria-label > <label> envolvente > label[for] > title; placeholder NÃO
 *   é nome). Controles ocultos/tabIndex=-1 são ignorados e reportados.
 * T02: trap de foco no CaptureModal (convidado) e no modal "Novo Perfil
 *   ICP" (logado): foco inicial, Tab/Shift+Tab presos no diálogo, Escape
 *   fecha, foco devolvido a quem abriu; foco em <main> na troca de aba.
 * T03: menu hambúrguer + overflow horizontal em 390px e 320px, foco
 *   visível em mobile, screenshots.
 *
 * Pré-requisitos: API 4181 + Web 4180 em dev (scripts/bgo-start.sh --dev,
 * com DATABASE_URL do PG real). A senha do owner é lida em runtime de
 * var/bgo-admin-initial-password.txt (0600, gitignore) e NUNCA impressa.
 * Saída: evidencias/ABSOLUTE/ABS07/ABS07-RUNTIME/{a11y-runtime.json,
 * a11y-runtime.log, *.png}. Exit 0 só se todas as verificações passarem.
 */
import { chromium } from "playwright-core";
import { readFileSync, mkdirSync, writeFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

const OUT = resolve("evidencias/ABSOLUTE/ABS07/ABS07-RUNTIME");
mkdirSync(OUT, { recursive: true });
const LOG = resolve(OUT, "a11y-runtime.log");
writeFileSync(LOG, "");
const log = (m) => {
  console.log(m);
  writeFileSync(LOG, `${m}\n`, { flag: "a" });
};

const BASE = process.env.BGO_WEB_URL ?? "http://127.0.0.1:4180";
const CHROMIUM_PATH =
  process.env.BGO_CHROMIUM_PATH ??
  `${process.env.HOME}/.cache/ms-playwright/chromium-1248/chrome-linux/chrome`;
const PASS_FILE = resolve("var/bgo-admin-initial-password.txt");
if (!existsSync(PASS_FILE)) {
  console.error(`senha inicial não encontrada em ${PASS_FILE}`);
  process.exit(2);
}
const PASSWORD = readFileSync(PASS_FILE, "utf8").split("\n")[1]?.trim();
if (!PASSWORD) {
  console.error("senha inicial vazia no arquivo (linha 2)");
  process.exit(2);
}

const results = [];
const record = (name, passed, detail = "") => {
  const line = `${passed ? "PASS" : "FAIL"} | ${name}${detail ? ` — ${detail}` : ""}`;
  results.push({ name, passed, detail, line });
  log(line);
};

// Nome acessível (simplificado, sem placeholder) + visibilidade.
const SCAN_CONTROLS = `() => {
  const out = [];
  for (const el of document.querySelectorAll("input,select,textarea")) {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    const visible = r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none";
    const offscreen = r.left < -200 || r.top < -200;
    const excluded = !visible || offscreen || el.tabIndex === -1 || el.type === "hidden";
    if (excluded) { out.push({ tag: el.tagName.toLowerCase(), excluded: true, reason: !visible ? "oculto" : offscreen ? "fora-da-tela" : el.tabIndex === -1 ? "tabIndex=-1" : "type=hidden" }); continue; }
    let name = "";
    const labelledBy = el.getAttribute("aria-labelledby");
    if (labelledBy) name = labelledBy.split(/\\s+/).map((id) => document.getElementById(id)?.textContent?.trim() ?? "").join(" ").trim();
    else if (el.getAttribute("aria-label")) name = el.getAttribute("aria-label").trim();
    else {
      const wrap = el.closest("label");
      if (wrap) name = wrap.textContent.trim();
      else if (el.id) { const l = document.querySelector('label[for="' + el.id + '"]'); if (l) name = l.textContent.trim(); }
      if (!name && el.title) name = el.title.trim();
    }
    out.push({ tag: el.tagName.toLowerCase(), id: el.id || "", testid: el.getAttribute("data-testid") || "", placeholder: el.getAttribute("placeholder") || "", name });
  }
  return out;
}`;

const unnamedIn = (rows) => rows.filter((r) => !r.excluded && !r.name);

async function loginIfNeeded(page) {
  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1200);
  const hasNav = (await page.locator("nav button:has-text('Scout')").count()) > 0;
  if (hasNav) return;
  await page.locator("input[type=email]").first().fill("owner@bgo.local");
  await page.locator("input[type=password]").first().fill(PASSWORD);
  await page.click("button:has-text('Entrar')");
  await page.waitForSelector("nav button:has-text('Scout')", { timeout: 20000 });
}

const browser = await chromium.launch({
  headless: true,
  ...(existsSync(CHROMIUM_PATH) ? { executablePath: CHROMIUM_PATH } : {}),
  args: ["--no-sandbox"],
});
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
page.on("pageerror", (e) => log(`pageerror: ${String(e).slice(0, 300)}`));

try {
  // ---------- T02 (parte 1): CaptureModal, ainda deslogado ----------
  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1200);
  const opener = page.locator(".topbar-actions .cta-modal-btn");
  await opener.click();
  await page.waitForSelector('[role="dialog"]', { timeout: 10000 });
  const closeBtn = page.locator(".modal-close-btn");
  record("T02 CaptureModal: foco inicial no botão fechar", (await page.evaluate(() => document.activeElement?.className ?? "")) === "modal-close-btn");
  // Tab até o fim + 1: o foco deve continuar dentro do diálogo.
  const dialogBox = await page.locator('[role="dialog"]').boundingBox();
  let escaped = false;
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press("Tab");
    const inside = await page.evaluate(() => {
      const d = document.querySelector('[role="dialog"]');
      return !!d && d.contains(document.activeElement);
    });
    if (!inside) {
      escaped = true;
      break;
    }
  }
  record("T02 CaptureModal: Tab preso no diálogo (40 Tabs)", !escaped);
  // Shift+Tab a partir do primeiro elemento volta para o último (wrap).
  await page.evaluate(() => document.querySelector(".modal-close-btn")?.focus());
  await page.keyboard.press("Shift+Tab");
  const wrapped = await page.evaluate(() => {
    const d = document.querySelector('[role="dialog"]');
    return !!d && d.contains(document.activeElement) && document.activeElement !== document.querySelector(".modal-close-btn");
  });
  record("T02 CaptureModal: Shift+Tab no primeiro volta ao último", wrapped);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  record("T02 CaptureModal: Escape fecha", (await page.locator('[role="dialog"]').count()) === 0);
  const focusBack = await page.evaluate(() => document.activeElement?.className ?? "");
  record("T02 CaptureModal: foco devolvido a quem abriu", focusBack.includes("cta-modal-btn"), `activeElement=${focusBack}`);

  // ---------- Login ----------
  await loginIfNeeded(page);

  // ---------- T02 (parte 2): foco em <main> na troca de aba ----------
  await page.click("nav button:has-text('Scout')");
  await page.waitForTimeout(600);
  record(
    "T02 rota: foco vai para <main> ao trocar de aba",
    await page.evaluate(() => document.activeElement?.id === "main"),
  );

  // ---------- T01: varredura runtime por aba ----------
  const tabs = ["scout", "icp", "offers", "dossier", "ai_providers"];
  const tabLabels = { scout: "Scout", icp: "ICP Dinâmico", offers: "Oferta Comercial", dossier: "Ficha Consolidada", ai_providers: "Provedores IA" };
  let totalVisible = 0;
  let totalUnnamed = 0;
  for (const tab of tabs) {
    await page.click(`nav button:has-text('${tabLabels[tab]}')`);
    await page.waitForTimeout(1500);
    const rows = await page.evaluate(`(${SCAN_CONTROLS})()`);
    const unnamed = unnamedIn(rows);
    const visible = rows.filter((r) => !r.excluded).length;
    totalVisible += visible;
    totalUnnamed += unnamed.length;
    record(`T01 runtime aba ${tab}: 0 controles sem nome`, unnamed.length === 0, `${visible} visíveis, ${unnamed.length} sem nome${unnamed.length ? " — " + JSON.stringify(unnamed) : ""}`);
  }

  // ---------- T01+T02: modais da onda12 ----------
  await page.click("nav button:has-text('ICP Dinâmico')");
  await page.waitForTimeout(1200);
  for (const [btnText, modalTitle, label] of [
    ["+ Novo Perfil ICP", "icp-new-modal-title", "Novo Perfil ICP"],
    ["Comparar Versões", "icp-compare-modal-title", "Comparar Versões"],
  ]) {
    const openerBtn = page.locator(`button:has-text('${btnText}')`).first();
    await openerBtn.click();
    await page.waitForSelector(`#${modalTitle}`, { timeout: 10000 });
    const rows = await page.evaluate(`(${SCAN_CONTROLS})()`);
    const inModal = rows.filter((r) => !r.excluded);
    const unnamed = unnamedIn(rows);
    totalVisible += inModal.length;
    totalUnnamed += unnamed.length;
    record(`T01 runtime modal ${label}: 0 controles sem nome`, unnamed.length === 0, `${inModal.length} visíveis, ${unnamed.length} sem nome${unnamed.length ? " — " + JSON.stringify(unnamed) : ""}`);
    // Trap: Tab 30x não escapa do diálogo.
    let escapedModal = false;
    for (let i = 0; i < 30; i++) {
      await page.keyboard.press("Tab");
      const inside = await page.evaluate(() => {
        const d = document.querySelector('[role="dialog"]');
        return !!d && d.contains(document.activeElement);
      });
      if (!inside) {
        escapedModal = true;
        break;
      }
    }
    record(`T02 modal ${label}: Tab preso no diálogo (30 Tabs)`, !escapedModal);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(400);
    record(`T02 modal ${label}: Escape fecha`, (await page.locator('[role="dialog"]').count()) === 0);
    const back = await page.evaluate(() => (document.activeElement?.textContent ?? "").trim());
    const expected = btnText.replace("+ ", "").trim();
    record(`T02 modal ${label}: foco devolvido a quem abriu`, back.includes(expected), `activeElement="${back.slice(0, 40)}" esperado conter "${expected}"`);
  }
  // Modal "Nova Alegação" (Oferta Comercial).
  await page.click("nav button:has-text('Oferta Comercial')");
  await page.waitForTimeout(1200);
  await page.locator("button:has-text('+ Nova Alegação')").click();
  await page.waitForSelector("#claim-new-modal-title", { timeout: 10000 });
  {
    const rows = await page.evaluate(`(${SCAN_CONTROLS})()`);
    const unnamed = unnamedIn(rows);
    record("T01 runtime modal Nova Alegação: 0 controles sem nome", unnamed.length === 0, `${rows.filter((r) => !r.excluded).length} visíveis, ${unnamed.length} sem nome${unnamed.length ? " — " + JSON.stringify(unnamed) : ""}`);
    totalVisible += rows.filter((r) => !r.excluded).length;
    totalUnnamed += unnamed.length;
    let escapedModal = false;
    for (let i = 0; i < 30; i++) {
      await page.keyboard.press("Tab");
      const inside = await page.evaluate(() => {
        const d = document.querySelector('[role="dialog"]');
        return !!d && d.contains(document.activeElement);
      });
      if (!inside) {
        escapedModal = true;
        break;
      }
    }
    record("T02 modal Nova Alegação: Tab preso no diálogo (30 Tabs)", !escapedModal);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(400);
    record("T02 modal Nova Alegação: Escape fecha", (await page.locator('[role="dialog"]').count()) === 0);
  }

  record("T01 runtime TOTAL: 0 controles sem nome", totalUnnamed === 0, `${totalVisible} controles visíveis verificados, ${totalUnnamed} sem nome`);

  // ---------- T03: mobile 390px e 320px ----------
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(BASE, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1500);
    const toggleVisible = await page.locator(".nav-toggle").isVisible();
    record(`T03 ${width}px: botão hambúrguer visível`, toggleVisible);
    const navHidden = await page.evaluate(() => getComputedStyle(document.querySelector("nav")).display === "none");
    record(`T03 ${width}px: nav colapsado por padrão`, navHidden);
    await page.click(".nav-toggle");
    await page.waitForTimeout(400);
    const expanded = await page.locator(".nav-toggle").getAttribute("aria-expanded");
    const navShown = await page.evaluate(() => getComputedStyle(document.querySelector("nav")).display !== "none");
    record(`T03 ${width}px: hambúrguer abre o menu (aria-expanded=true)`, expanded === "true" && navShown);
    await page.screenshot({ path: resolve(OUT, `mobile-${width}-menu-aberto.png`) });
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
    record(`T03 ${width}px: Escape fecha o menu`, (await page.locator(".nav-toggle").getAttribute("aria-expanded")) === "false");
    // Sem overflow horizontal no dashboard e no Scout (reabre o menu antes
    // de cada troca de aba: trocar de aba fecha o menu por desenho).
    for (const tabLabel of ["Scout", "ICP Dinâmico"]) {
      await page.click(".nav-toggle");
      await page.waitForTimeout(300);
      await page.locator(`nav button:has-text('${tabLabel}')`).click();
      await page.waitForTimeout(1200);
      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      record(`T03 ${width}px aba ${tabLabel}: sem overflow horizontal`, overflow.scrollWidth <= overflow.innerWidth, `scrollWidth=${overflow.scrollWidth} innerWidth=${overflow.innerWidth}`);
    }
    // Foco visível em mobile: navega por Tab até o botão do menu e lê o outline.
    await page.evaluate(() => document.body.focus());
    let outline = "none";
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press("Tab");
      const cls = await page.evaluate(() => document.activeElement?.className ?? "");
      if (String(cls).includes("nav-toggle")) {
        outline = await page.evaluate(() => {
          const cs = getComputedStyle(document.querySelector(".nav-toggle"));
          return `${cs.outlineStyle} ${cs.outlineWidth} ${cs.outlineColor}`;
        });
        break;
      }
    }
    record(`T03 ${width}px: foco visível no botão do menu`, !outline.startsWith("none"), `outline=${outline}`);
    await page.screenshot({ path: resolve(OUT, `mobile-${width}-dashboard.png`) });
  }
} finally {
  await browser.close();
}

const failed = results.filter((r) => !r.passed);
writeFileSync(resolve(OUT, "a11y-runtime.json"), JSON.stringify({ total: results.length, passed: results.filter((r) => r.passed).length, failed: failed.length, results }, null, 2));
log(`\nTOTAL: ${results.length - failed.length}/${results.length} PASS; ${failed.length} FAIL`);
process.exit(failed.length ? 1 : 0);
