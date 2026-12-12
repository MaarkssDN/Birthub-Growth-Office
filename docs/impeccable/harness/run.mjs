import { JSDOM } from "/tmp/verify/node_modules/jsdom/lib/api.js";
import fs from "node:fs";
const dom = new JSDOM("<!doctype html><html class='dark' data-theme='dark'><body><div id='root'></div></body></html>", { url: "http://127.0.0.1:4180/" });
for (const k of ["window", "document", "navigator", "HTMLElement", "Node", "sessionStorage", "localStorage"]) Object.defineProperty(globalThis, k, { value: dom.window[k], configurable: true, writable: true });
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const realFetch = globalThis.fetch;
globalThis.fetch = (url, init = {}) => realFetch((process.env.API_BASE ?? "http://127.0.0.1:4199") + url, { ...init, headers: { ...(init.headers || {}), "x-bgo-user": "user:operator_1", "x-bgo-role": "operator" } });
const { views, createRoot, act, createElement } = await import("/tmp/verify/bundle.mjs");
const css = fs.readFileSync(process.argv[2], "utf8");
const defined = new Set([...css.matchAll(/\.(-?[_a-zA-Z][_a-zA-Z0-9-]*)/g)].map((m) => m[1]));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const report = {};
for (const [name, View] of Object.entries(views)) {
  const host = document.createElement("div"); document.body.appendChild(host);
  const root = createRoot(host);
  await act(async () => { root.render(createElement(View)); });
  for (let i = 0; i < 40; i++) { await act(async () => { await sleep(100); }); if (!host.querySelector('[aria-busy="true"][data-testid="feedback-loading-state"]')) break; }
  const used = new Set(); host.querySelectorAll("[class]").forEach((el) => el.className.toString().split(/\s+/).filter(Boolean).forEach((c) => used.add(c)));
  const undefinedClasses = [...used].filter((c) => !defined.has(c));
  const headings = [...host.querySelectorAll("h2,h3,h4")].map((h) => `${h.tagName}:${h.textContent.trim()}`);
  const states = [...host.querySelectorAll("[data-testid^=feedback-], [data-testid=canonical-empty-state]")].map((e) => e.getAttribute("data-testid"));
  const buttons = [...host.querySelectorAll("button")].map((b) => `${b.textContent.trim()}${b.disabled ? " (desabilitado)" : ""}`);
  const unlabeledInputs = [...host.querySelectorAll("select,textarea,input")].filter((el) => !el.id || !host.querySelector(`label[for="${el.id}"]`)).length;
  const rawCodesVisible = /Onda 13 \/|G17\d|G180/.test([...host.querySelectorAll("h2,h3,.ov-lede,.ov-status")].map((e) => e.textContent).join(" "));
  report[name] = { headings, states, buttons, undefinedClasses, unlabeledInputs, rawCodesInMainLabels: rawCodesVisible, textSample: host.textContent.replace(/\s+/g, " ").slice(0, 600) };
  await act(async () => root.unmount());
}
console.log(JSON.stringify(report, null, 2));
process.exit(0);
