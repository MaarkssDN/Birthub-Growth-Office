/**
 * ABS07-T04 — Medição de desempenho do canvas 3D em Chromium headless.
 *
 * Mede, na aba Escritório (canvas 480px): tempo até o canvas existir,
 * tempo até os 6 GLBs responderem 200, tempos de transferência de cada GLB
 * (PerformanceResourceTiming) e FPS médio por rAF durante 5 s após o
 * carregamento. Headless usa renderização por software (SwiftShader):
 * os números valem como comparação antes/depois NO MESMO ambiente, não
 * como FPS de GPU real. Saída: JSON em stdout + arquivo (arg --out).
 * A senha do owner é lida de var/bgo-admin-initial-password.txt e nunca
 * é impressa.
 */
import { chromium } from "playwright-core";
import { readFileSync, existsSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const OUT = process.argv.find((a) => a.startsWith("--out="))?.slice(6);
const BASE = process.env.BGO_WEB_URL ?? "http://127.0.0.1:4180";
const CHROMIUM_PATH =
  process.env.BGO_CHROMIUM_PATH ??
  `${process.env.HOME}/.cache/ms-playwright/chromium-1248/chrome-linux/chrome`;
const PASS = readFileSync(resolve("var/bgo-admin-initial-password.txt"), "utf8").split("\n")[1]?.trim();

const browser = await chromium.launch({
  headless: true,
  ...(existsSync(CHROMIUM_PATH) ? { executablePath: CHROMIUM_PATH } : {}),
  args: ["--no-sandbox", "--use-angle=swiftshader"],
});
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
const glbResponses = [];
page.on("response", (r) => {
  if (r.url().includes("/assets/characters/glb/")) glbResponses.push({ url: r.url().split("/").pop(), status: r.status() });
});
const t0 = Date.now();
await page.goto(BASE, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(1000);
await page.locator("input[type=email]").first().fill("owner@bgo.local");
await page.locator("input[type=password]").first().fill(PASS);
await page.click("button:has-text('Entrar')");
await page.waitForSelector("nav button:has-text('Escritório')", { timeout: 20000 });
await page.click("nav button:has-text('Escritório')");
const tCanvas0 = Date.now();
await page.waitForSelector(".office-stage canvas", { timeout: 30000 });
const tCanvas = Date.now() - tCanvas0;
// Espera os 6 GLBs (ou timeout de 20 s).
for (let i = 0; i < 40 && new Set(glbResponses.filter((r) => r.status === 200).map((r) => r.url)).size < 6; i++) {
  await page.waitForTimeout(500);
}
const tGlb = Date.now() - tCanvas0;
const resTiming = await page.evaluate(() =>
  performance
    .getEntriesByType("resource")
    .filter((e) => e.name.includes("/assets/characters/glb/"))
    .map((e) => ({ file: e.name.split("/").pop(), durationMs: Math.round(e.duration), transferSize: e.transferSize })),
);
const canvasBox = await page.locator(".office-stage canvas").boundingBox();
// FPS por rAF durante 5 s.
const fps = await page.evaluate(
  () =>
    new Promise((done) => {
      let frames = 0;
      const start = performance.now();
      const tick = () => {
        frames++;
        if (performance.now() - start < 5000) requestAnimationFrame(tick);
        else done({ frames, seconds: (performance.now() - start) / 1000, fps: frames / ((performance.now() - start) / 1000) });
      };
      requestAnimationFrame(tick);
    }),
);
const result = {
  canvas: { width: canvasBox?.width ?? null, height: canvasBox?.height ?? null },
  tempoAteCanvasMs: tCanvas,
  tempoAte6GlbMs: tGlb,
  glbResponses,
  glbResourceTiming: resTiming,
  fpsAmostra5s: { frames: fps.frames, segundos: +fps.seconds.toFixed(2), fps: +fps.fps.toFixed(1) },
  totalMs: Date.now() - t0,
};
console.log(JSON.stringify(result, null, 2));
if (OUT) writeFileSync(resolve(OUT), JSON.stringify(result, null, 2));
await browser.close();
