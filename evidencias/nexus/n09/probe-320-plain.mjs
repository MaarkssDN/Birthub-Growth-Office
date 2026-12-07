/**
 * NEXUS N09-T05 — probe de overflow horizontal a 320px.
 * Uso: BGO_TEST_PASSWORD=<senha-do-seed-memoria> node evidencias/nexus/n09/probe-320.mjs
 * (senha só via env, nunca no arquivo nem no log).
 * Alvo: Web :4180 + API :4281 (dev, loopback). Lista os elementos que
 * ultrapassam a largura do viewport em cada aba — não só "há overflow".
 */
import { chromium } from "playwright-core";

const BASE = process.env.BGO_BASE_URL ?? "http://127.0.0.1:4180";
const OUT = new URL(".", import.meta.url).pathname;
const PASSWORD = process.env.BGO_TEST_PASSWORD ?? (() => { throw new Error("BGO_TEST_PASSWORD não definida"); })();
const results = [];
const ok = (n, c, extra = "") => { results.push(`${c ? "PASS" : "FAIL"} ${n} ${extra}`.trim()); };

const browser = await chromium.launch({
  headless: true,
  executablePath: `${process.env.HOME}/.cache/ms-playwright/chromium-1248/chrome-linux/chrome`,
  args: ["--no-sandbox"],
});

const ctx = await browser.newContext({ viewport: { width: 320, height: 700 } });
const page = await ctx.newPage();
page.on("pageerror", (e) => results.push("PAGEERROR " + e.message));

async function offenders() {
  return page.evaluate(() => {
    const vw = window.innerWidth;
    const bad = [];
    for (const el of document.querySelectorAll("body *")) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && (r.right > vw + 1 || r.left < -1)) {
        const cls = (el.className && typeof el.className === "string" ? el.className : el.tagName).slice(0, 60);
        bad.push(`${el.tagName}.${cls} left=${Math.round(r.left)} right=${Math.round(r.right)} w=${Math.round(r.width)}`);
        if (bad.length >= 12) break;
      }
    }
    return { sw: document.documentElement.scrollWidth, iw: vw, bad };
  });
}

async function checkTab(label, name) {
  if (label) {
    await page.click(`nav >> text=${label}`);
    await page.waitForTimeout(900);
  }
  const o = await offenders();
  ok(`${name} 320px sem overflow`, o.sw <= o.iw, `scrollWidth=${o.sw} innerWidth=${o.iw}`);
  if (o.sw > o.iw) results.push(`  OFFENDERS ${name}: ${o.bad.join(" | ")}`);
  await page.screenshot({ path: `${OUT}${name}-320.png`, fullPage: true });
}

// login (1x; rate limit 5/IP/5min)
await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(1200);
// portal público (deslogado) a 320px — inclui agents-showcase-grid (min 320px)
{
  const o = await offenders();
  ok("portal 320px sem overflow", o.sw <= o.iw, `scrollWidth=${o.sw} innerWidth=${o.iw}`);
  if (o.sw > o.iw) results.push(`  OFFENDERS portal: ${o.bad.join(" | ")}`);
  await page.screenshot({ path: `${OUT}portal-320.png`, fullPage: true });
}
await page.locator(".card").last().locator("input[type=email]").fill("owner@bgo.local");
await page.locator(".card").last().locator("input[type=password]").fill(PASSWORD);
await page.click("button:has-text('Entrar')");
await page.waitForSelector("text=Fluxo demonstrativo", { timeout: 15000 });

// fontes auto-hospedadas (N09-T01): Sora/Inter/Plex Mono carregadas do /fonts?
const fonts = await page.evaluate(async () => {
  await document.fonts.ready;
  return {
    sora: document.fonts.check('700 16px "Sora"'),
    inter: document.fonts.check('400 16px "Inter"'),
    mono: document.fonts.check('400 16px "IBM Plex Mono"'),
    loaded: [...document.fonts].map((f) => `${f.family} ${f.weight} ${f.status}`),
  };
});
ok("fontes woff2 carregadas (Sora/Inter/Plex Mono)", fonts.sora && fonts.inter && fonts.mono, JSON.stringify(fonts.loaded));
results.push("  FONTS: " + JSON.stringify(fonts));

await checkTab(null, "dashboard");
await checkTab("Provedores IA", "provedores");
await checkTab("Scout", "scout");
await checkTab("Aprovações", "aprovacoes");
await checkTab("Custos IA", "custos");

await browser.close();
console.log(results.join("\n"));
const fails = results.filter((r) => r.startsWith("FAIL") || r.startsWith("PAGEERROR"));
console.log(`\nTOTAL: ${results.filter((r) => /^(PASS|FAIL)/.test(r)).length} checagens, ${fails.length} falhas`);
if (fails.length > 0) process.exitCode = 1;
