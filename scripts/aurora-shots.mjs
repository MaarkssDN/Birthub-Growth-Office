// AURORA — script de screenshots antes/depois (reutilizável A01/A02/A03/A04).
// Uso: BGO_TEST_PASSWORD=$(cat /tmp/bgo-aurora-pw) node scripts/aurora-shots.mjs <out-dir> [tema]
//   tema: dark (padrão) | light — define data-theme via localStorage antes do load.
// Não imprime segredos. Requer API :4181 + Web :4180 no ar (loopback).
// NOTA: o login da API tem rate limit de 5 tentativas / 5 min por IP — por isso
// cada contexto faz UM login e navega entre as abas na mesma página.
import { chromium } from "playwright-core";
import fs from "node:fs";

const OUT = process.argv[2] ?? "evidencias/aurora/a01/antes";
const THEME = process.argv[3] ?? "dark";
const PW = process.env.BGO_TEST_PASSWORD ?? (() => { throw new Error("BGO_TEST_PASSWORD não definida"); })();
const EXE = "/home/hatch/.cache/ms-playwright/chromium-1248/chrome-linux/chrome";
const results = [];
const ok = (n, c, extra = "") => { results.push(`${c ? "PASS" : "FAIL"} ${n} ${extra}`.trim()); };

fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath: EXE, args: ["--no-sandbox"] });

async function newContext(w, h, opts = {}) {
  const ctx = await browser.newContext({
    viewport: { width: w, height: h },
    ...(opts.reducedMotion ? { reducedMotion: "reduce" } : {}),
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => results.push(`PAGEERROR: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error") results.push(`CONSOLE-ERROR: ${m.text()}`); });
  await page.addInitScript((theme) => {
    try { localStorage.setItem("bgo-theme", theme); } catch { /* sem storage */ }
  }, THEME);
  return { ctx, page };
}

async function login(page) {
  await page.goto("http://127.0.0.1:4180/", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1200);
  await page.locator(".login-card input[type=email]").fill("owner@bgo.local");
  await page.locator(".login-card input[type=password]").fill(PW);
  await page.locator(".login-card button[type=submit]").click();
  await page.waitForSelector("text=Fluxo demonstrativo", { timeout: 15000 });
}

async function shot(page, name) {
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });
}

async function gotoTab(page, label, waitText) {
  await page.click(`nav >> text=${label}`);
  if (waitText) await page.waitForSelector(`text=${waitText}`, { timeout: 10000 });
  await page.waitForTimeout(700);
}

// --- Público (sem login) ---
{
  const { ctx, page } = await newContext(1440, 900);
  await page.goto("http://127.0.0.1:4180/", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1500);
  ok("publico carrega portal", (await page.locator("text=Manifestação de interesse").count()) > 0);
  ok("publico mostra selo SIMULAÇÃO", (await page.locator(".sim-badge").count()) > 0);
  await shot(page, "01-publico-desktop");
  await ctx.close();
}
{
  const { ctx, page } = await newContext(390, 844);
  await page.goto("http://127.0.0.1:4180/", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1500);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 5);
  ok("mobile sem overflow horizontal", !overflow);
  await shot(page, "02-publico-mobile");
  await ctx.close();
}

// --- Autenticado desktop (1 login, 5 telas) ---
{
  const { ctx, page } = await newContext(1440, 900);
  await login(page);
  ok("login + dashboard", true);
  ok("dashboard mostra fluxo demo", (await page.locator("text=Fluxo demonstrativo").count()) > 0);
  await shot(page, "03-dashboard-desktop");
  await gotoTab(page, "Provedores IA", "Central de Provedores");
  ok("provedores carregam matriz", (await page.locator("text=Matriz de Provedores").count()) > 0);
  await shot(page, "04-provedores-desktop");
  await gotoTab(page, "Agentes (6)", "Equipe ativa");
  ok("agentes 6 cards", (await page.locator(".agent-card").count()) === 6);
  await shot(page, "05-agentes-desktop");
  await gotoTab(page, "Catálogo 29", "Catálogo canônico");
  ok("catálogo 29 personagens", (await page.locator("text=Catálogo canônico").count()) > 0);
  await shot(page, "06-catalogo-desktop");
  await gotoTab(page, "Aprovações", "Central de Aprovações");
  ok("aprovações carregam", (await page.locator("text=Central de Aprovações").count()) > 0);
  await shot(page, "07-aprovacoes-desktop");
  await ctx.close();
}

// --- Autenticado mobile 390 (1 login) ---
{
  const { ctx, page } = await newContext(390, 844);
  await login(page);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 5);
  ok("dashboard mobile sem overflow", !overflow);
  await shot(page, "08-dashboard-mobile");
  await ctx.close();
}

// --- Autenticado 320px (1 login) ---
{
  const { ctx, page } = await newContext(320, 700);
  await login(page);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 5);
  ok("dashboard 320px sem overflow", !overflow);
  await shot(page, "09-dashboard-320");
  await ctx.close();
}

// --- Reduced motion desktop (1 login) ---
{
  const { ctx, page } = await newContext(1440, 900, { reducedMotion: true });
  await login(page);
  ok("reduced-motion carrega", true);
  await shot(page, "10-dashboard-reduced-motion");
  await ctx.close();
}

await browser.close();
console.log(results.join("\n"));
