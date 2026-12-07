/**
 * ABS07-T07 — regressão visual (cópia de AURORA A08) (Playwright, chromium do cache local).
 * Uso: BGO_TEST_PASSWORD=<senha-do-seed-memoria> node scripts/pw-aurora.mjs
 * (a senha NUNCA vai para o arquivo nem para o log; só via env).
 * Alvo: http://127.0.0.1:4180 (dev) + API :4281 — as portas 4180/4181
 * estavam ocupadas por uma instância de produção de outro processo
 * (pids 47108/47112, iniciada 04:52), que NÃO foi tocada.
 * Saída: evidencias/ABSOLUTE/ABS07/ABS07-T07/*.png + este log em stdout.
 */
import { chromium } from "playwright-core";

const BASE = process.env.BGO_BASE_URL ?? "http://127.0.0.1:4180";
const OUT = new URL(".", import.meta.url).pathname;
const PASSWORD = process.env.BGO_TEST_PASSWORD ?? (() => { throw new Error("BGO_TEST_PASSWORD não definida"); })();
const results = [];
const ok = (n, c, extra = "") => { results.push(`${c ? "PASS" : "FAIL"} ${n} ${extra}`); };

/* Chromium do cache local (chromium-1248, binário completo — o
   playwright-core desta versão procura o headless_shell-1148, que não
   está instalado; baixar navegador novo exigiria download externo). */
const browser = await chromium.launch({
  headless: true,
  executablePath: `${process.env.HOME}/.cache/ms-playwright/chromium-1248/chrome-linux/chrome`,
  args: ["--no-sandbox"],
});

/* A08: o login tem rate limit de 5 tentativas/IP/5min (app.ts) — por isso
   fazemos UM login e reutilizamos o storageState (em memória, sem arquivo)
   em todos os contextos. Sem isso as 5 seções estouravam o limite. */
let savedState = null;
async function login(page, ctx) {
  await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
  await page.locator(".card").last().locator("input[type=email]").fill("owner@bgo.local");
  await page.locator(".card").last().locator("input[type=password]").fill(PASSWORD);
  await page.click("button:has-text('Entrar')");
  await page.waitForSelector("text=Fluxo demonstrativo", { timeout: 15000 });
  savedState = await ctx.storageState();
}

async function authedContext(opts = {}) {
  const ctx = await browser.newContext({ ...opts, ...(savedState ? { storageState: savedState } : {}) });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => results.push("PAGEERROR " + e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/401 \(Unauthorized\)/.test(m.text())) results.push("CONSOLE-ERR " + m.text().slice(0, 200)); });
  if (!savedState) await login(page, ctx);
  else {
    await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
    await page.waitForSelector("text=Fluxo demonstrativo", { timeout: 15000 });
  }
  return { ctx, page };
}

async function overflow(page, name) {
  const o = await page.evaluate(() => ({
    sw: document.documentElement.scrollWidth, iw: window.innerWidth,
    sh: document.documentElement.scrollHeight, ih: window.innerHeight,
  }));
  ok(`${name} sem overflow horizontal`, o.sw <= o.iw, `scrollWidth=${o.sw} innerWidth=${o.iw}`);
}

// ---------- desktop 1440 ----------
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => results.push("PAGEERROR " + e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/401 \(Unauthorized\)/.test(m.text())) results.push("CONSOLE-ERR " + m.text().slice(0, 200)); });

  await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1500);
  ok("portal público carrega", await page.locator("text=Birthub Growth Office").count() > 0);
  ok("selo MODO SIMULAÇÃO no topbar", await page.locator(".sim-badge").count() > 0);
  await overflow(page, "desktop portal");
  await page.screenshot({ path: `${OUT}desktop-portal.png`, fullPage: true });

  // modal: abrir, checar, fechar com Escape (A07)
  await page.click("button:has-text('Manifestar Interesse (Modal)')");
  await page.waitForSelector('[role="dialog"]', { timeout: 5000 });
  ok("modal abre", true);
  await page.screenshot({ path: `${OUT}desktop-modal.png` });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  ok("modal fecha com Escape (A07)", await page.locator('[role="dialog"]').count() === 0);
  // foco volta para o botão que abriu
  const focused = await page.evaluate(() => document.activeElement?.textContent ?? "");
  ok("foco volta ao botão de abrir modal (A07)", /Manifestar Interesse/.test(focused), `foco=${focused.slice(0, 40)}`);

  // login + dashboard
  await login(page, ctx);
  ok("login owner + dashboard", true);
  await page.waitForTimeout(800);
  await overflow(page, "desktop dashboard");
  await page.screenshot({ path: `${OUT}desktop-dashboard.png`, fullPage: true });

  // aba Agentes (6 cards)
  await page.click("nav >> text=Agentes (6)");
  await page.waitForSelector(".agent-card", { timeout: 8000 });
  ok("aba agentes tem 6 cards", await page.locator(".agent-card").count() === 6);
  // fluxo demo cria aprovação pendente; o botão Rejeitar deve usar .btn.danger (A05)
  await page.click("nav >> text=Dashboard");
  await page.click("button:has-text('Rodar fluxo demo')");
  await page.waitForSelector("text=Aprovação pendente", { timeout: 15000 });
  ok("fluxo demo cria aprovação pendente", true);
  await page.click("nav >> text=Aprovações");
  await page.waitForSelector("[data-testid^=approval-reject-]", { timeout: 8000 });
  ok("botão Rejeitar usa .btn.danger (A05)", await page.evaluate(() => {
    const b = document.querySelector("[data-testid^=approval-reject-]");
    return !!b && b.classList.contains("btn") && b.classList.contains("danger");
  }));
  await ctx.close();
}

// ---------- escritório 3D desktop ----------
{
  const { ctx, page } = await authedContext({ viewport: { width: 1440, height: 900 } });
  await page.click("nav >> text=Escritório");
  await page.waitForSelector(".office-stage canvas", { timeout: 20000 });
  await page.waitForTimeout(3000);
  ok("canvas WebGL renderizado", await page.locator(".office-stage canvas").count() > 0);
  /* AURORA A08 (D-A08-01, regressão): o canvas já existia mas media 150px
     de altura — a cena era uma faixa fina no topo. Altura tem de ser a do palco. */
  const canvasH = await page.evaluate(() => document.querySelector(".office-stage canvas")?.getBoundingClientRect().height ?? 0);
  ok("canvas ocupa a altura do palco (>=400px)", canvasH >= 400, `altura=${canvasH}px`);
  ok("6 agentes no painel", await page.locator(".office-agent").count() === 6);
  ok("badge SIMULAÇÃO no HUD", await page.locator(".office-hud .badge.gold").count() > 0);
  await page.screenshot({ path: `${OUT}office-3d.png` });
  await page.locator(".office-agent", { hasText: "Aegis" }).first().click();
  await page.waitForTimeout(400);
  ok("detalhe do agente selecionado", await page.locator(".office-detail h3").count() > 0);
  await page.click("button:has-text('Executar missão demo')");
  await page.waitForTimeout(6000);
  const states = await page.locator(".office-agent .badge").allTextContents();
  ok("estados reativos após eventos", states.some((s) => /processando|comunicando|sucesso|erro|atento/.test(s)), states.join(","));
  ok("aviso role=status aparece após demo", await page.locator(".office-notice[role=status]").count() > 0);
  await page.screenshot({ path: `${OUT}office-3d-pos-missao.png` });
  await ctx.close();
}

// ---------- escritório SEM WebGL (fallback) ----------
{
  // addInitScript precisa rodar ANTES da navegação: contexto manual.
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState: savedState });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => results.push("PAGEERROR " + e.message));
  await page.addInitScript(() => {
    const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
      if (type === "webgl" || type === "webgl2" || type === "experimental-webgl") return null;
      return orig.call(this, type, ...rest);
    };
  });
  await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
  await page.waitForSelector("text=Fluxo demonstrativo", { timeout: 15000 });
  await page.click("nav >> text=Escritório");
  await page.waitForSelector(".office-nogl", { timeout: 10000 });
  ok("fallback sem WebGL exibido", await page.locator(".office-nogl").count() > 0);
  ok("fallback mantém lista de estações", await page.locator(".office-agent").count() === 6);
  await page.screenshot({ path: `${OUT}office-sem-webgl.png` });
  await ctx.close();
}

// ---------- reduced-motion ----------
{
  const { ctx, page } = await authedContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  const rm = await page.evaluate(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  ok("prefers-reduced-motion detectado no contexto", rm === true);
  await page.click("nav >> text=Escritório");
  await page.waitForSelector(".office-stage canvas", { timeout: 20000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}office-reduced-motion.png` });
  await ctx.close();
}

// ---------- mobile 390 ----------
{
  // portal público: contexto limpo (sem sessão)
  const ctxPub = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const pagePub = await ctxPub.newPage();
  pagePub.on("pageerror", (e) => results.push("PAGEERROR " + e.message));
  await pagePub.goto(BASE + "/", { waitUntil: "domcontentloaded" });
  await pagePub.waitForTimeout(1500);
  await overflow(pagePub, "mobile portal");
  await pagePub.screenshot({ path: `${OUT}mobile-portal.png`, fullPage: true });
  await ctxPub.close();
  // dashboard: contexto autenticado reutilizado
  const { ctx, page } = await authedContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await page.waitForTimeout(800);
  await overflow(page, "mobile dashboard");
  await page.screenshot({ path: `${OUT}mobile-dashboard.png`, fullPage: true });
  await ctx.close();
}

await browser.close();
console.log(results.join("\n"));
const fails = results.filter((r) => r.startsWith("FAIL") || r.startsWith("PAGEERROR") || r.startsWith("CONSOLE-ERR"));
console.log(`\nTOTAL: ${results.length} checagens, ${fails.length} falhas`);
if (fails.length > 0) process.exitCode = 1;
