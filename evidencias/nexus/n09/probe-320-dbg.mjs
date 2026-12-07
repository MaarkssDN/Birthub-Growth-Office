import { chromium } from "playwright-core";
const BASE = "http://127.0.0.1:4180";
const PW = process.env.BGO_TEST_PASSWORD;
const browser = await chromium.launch({ headless: true, executablePath: `${process.env.HOME}/.cache/ms-playwright/chromium-1248/chrome-linux/chrome`, args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: 320, height: 700 } });
const page = await ctx.newPage();
await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(1200);
await page.locator(".card").last().locator("input[type=email]").fill("owner@bgo.local");
await page.locator(".card").last().locator("input[type=password]").fill(PW);
await page.click("button:has-text('Entrar')");
await page.waitForSelector("text=Fluxo demonstrativo", { timeout: 15000 });
await page.waitForTimeout(800);
const info = await page.evaluate(() => {
  const vw = window.innerWidth;
  const sx = window.scrollX, sy = window.scrollY;
  const wide = [];
  for (const el of document.querySelectorAll("body *")) {
    const r = el.getBoundingClientRect();
    const docRight = r.right + sx, docLeft = r.left + sx;
    if (r.width > 0 && docRight > vw + 1) {
      const cls = (el.className && typeof el.className === "string" ? el.className : el.tagName).slice(0, 70);
      wide.push(`${el.tagName}.${cls} docLeft=${Math.round(docLeft)} docRight=${Math.round(docRight)} w=${Math.round(r.width)}`);
      if (wide.length >= 15) break;
    }
  }
  return { sw: document.documentElement.scrollWidth, iw: vw, sx, sy, wide };
});
console.log(JSON.stringify(info, null, 2));
await browser.close();
