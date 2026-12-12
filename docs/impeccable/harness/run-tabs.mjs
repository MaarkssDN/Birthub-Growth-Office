import { JSDOM } from "/tmp/verify/node_modules/jsdom/lib/api.js";
const dom = new JSDOM("<!doctype html><html class='dark' data-theme='dark'><body><div id='root'></div></body></html>", { url: "http://127.0.0.1:4180/", pretendToBeVisual: true });
for (const k of ["window", "document", "navigator", "HTMLElement", "Node", "sessionStorage", "localStorage", "HTMLTextAreaElement", "Event", "KeyboardEvent", "MouseEvent", "getComputedStyle", "requestAnimationFrame", "cancelAnimationFrame"]) Object.defineProperty(globalThis, k, { value: dom.window[k], configurable: true, writable: true });
dom.window.matchMedia = dom.window.matchMedia || ((q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }));
globalThis.matchMedia = dom.window.matchMedia;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const BASE = process.env.API_BASE ?? "http://127.0.0.1:4199";
const ROLE = process.env.ROLE ?? "approver";
const realFetch = globalThis.fetch;
const hdr = { "x-bgo-user": `user:${ROLE}_1`, "x-bgo-role": ROLE };
globalThis.fetch = (url, init = {}) => {
  // Só no harness: a API em memória não tem usuário semeado; a sessão é simulada e as demais chamadas usam o modo dev-auth.
  if (String(url).endsWith("/api/auth/me")) return Promise.resolve(new Response(JSON.stringify({ user: { id: `${ROLE}_1`, email: "harness@bgo.local", name: "Harness", role: ROLE } }), { status: 200, headers: { "content-type": "application/json" } }));
  return realFetch(BASE + url, { ...init, headers: { ...(init.headers || {}), ...hdr } });
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
import fs from "node:fs";
const css = fs.readFileSync(process.argv[2], "utf8");
const defined = new Set([...css.matchAll(/\.(-?[_a-zA-Z][_a-zA-Z0-9-]*)/g)].map((m) => m[1]));
const { createRoot, act, createElement, App } = await import("/tmp/verify/bundle-app.mjs");
const host = document.getElementById("root");
const root = createRoot(host);
await act(async () => root.render(createElement(App)));
const settle = async (n = 15) => { for (let i = 0; i < n; i++) await act(async () => { await sleep(100); }); };
await settle(20);
const report = {};
const labels = [...host.querySelectorAll("button.sidebar-nav-card")].map((b) => b.getAttribute("aria-label"));
for (const label of labels) {
  const btn = [...host.querySelectorAll("button.sidebar-nav-card")].find((b) => b.getAttribute("aria-label") === label);
  if (!btn || label.startsWith("Escritório")) { report[label] = "pulado (WebGL indisponível em jsdom)"; continue; }
  await act(async () => btn.click());
  await settle(15);
  const main = host.querySelector("main");
  const used = new Set(); main.querySelectorAll("[class]").forEach((el) => el.className.toString().split(/\s+/).filter(Boolean).forEach((c) => used.add(c)));
  const undefinedClasses = [...used].filter((c) => !defined.has(c));
  const unlabeled = [...main.querySelectorAll("select,textarea,input:not([type=hidden])")].filter((el) => {
    if (el.getAttribute("aria-label") || el.getAttribute("aria-labelledby")) return false;
    if (el.closest("label")) return false;
    return !(el.id && main.querySelector(`label[for="${el.id}"]`));
  }).map((el) => el.getAttribute("data-testid") || el.getAttribute("placeholder") || el.tagName);
  const h2 = [...main.querySelectorAll("h2")].map((h) => h.textContent.trim()).slice(0, 4);
  const codes = [...main.querySelectorAll("h2,h3,h4")].map((h) => h.textContent).filter((t) => /\bG1\d\d\b|Onda \d+|Fase \d+/.test(t));
  const errors = [...main.querySelectorAll("[data-testid=feedback-error-state]")].length;
  report[label] = { h2, undefinedClasses, unlabeled, codesInHeadings: codes, errorStates: errors };
}
console.log(JSON.stringify(report, null, 2));
process.exit(0);
