import { JSDOM } from "/tmp/verify/node_modules/jsdom/lib/api.js";
const dom = new JSDOM("<!doctype html><html class='dark' data-theme='dark'><body><div id='root'></div></body></html>", { url: "http://127.0.0.1:4180/", pretendToBeVisual: true });
for (const k of ["window", "document", "navigator", "HTMLElement", "Node", "sessionStorage", "localStorage", "HTMLTextAreaElement", "Event", "KeyboardEvent", "MouseEvent", "getComputedStyle", "requestAnimationFrame", "cancelAnimationFrame"]) Object.defineProperty(globalThis, k, { value: dom.window[k], configurable: true, writable: true });
dom.window.matchMedia = dom.window.matchMedia || ((q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }));
globalThis.matchMedia = dom.window.matchMedia;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const BASE = process.env.API_BASE ?? "http://127.0.0.1:4199";
const ROLE = "operator";
const realFetch = globalThis.fetch;
const hdr = { "x-bgo-user": `user:${ROLE}_1`, "x-bgo-role": ROLE };
globalThis.fetch = (url, init = {}) => {
  // Só no harness: sessão simulada; as demais chamadas vão à API em memória com dev-auth.
  if (String(url).endsWith("/api/auth/me")) return Promise.resolve(new Response(JSON.stringify({ user: { id: `${ROLE}_1`, email: "harness@bgo.local", name: "Harness", role: ROLE } }), { status: 200, headers: { "content-type": "application/json" } }));
  return realFetch(BASE + url, { ...init, headers: { ...(init.headers || {}), ...hdr } });
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = { steps: [] };
const log = (k, v) => out.steps.push({ [k]: v });
const CSV = ["cnpj,razao_social,nome_fantasia,cnae,porte,situacao,municipio,uf",
  "11.222.333/0001-81,ALFA SISTEMAS B2B LTDA,Alfa Cloud,6201-5/01,MEDIO,ATIVA,Sao Paulo,SP",
  "11.444.777/0001-61,BETA ANALYTICS SOFTWARE S.A.,Beta Data,6202-3/00,DEMAIS,ATIVA,Curitiba,PR"].join("\n");
const imp = await realFetch(BASE + "/api/scout/import", { method: "POST", headers: { "content-type": "application/json", ...hdr }, body: JSON.stringify({ csv: CSV, fonte: "harness-sintetico" }) });
log("importStatus", imp.status);
const { createRoot, act, createElement, App } = await import("/tmp/verify/bundle-app.mjs");
const host = document.getElementById("root");
const root = createRoot(host);
await act(async () => root.render(createElement(App)));
const settle = async (n = 15) => { for (let i = 0; i < n; i++) await act(async () => { await sleep(100); }); };
await settle(20);
const nav = [...host.querySelectorAll("button.sidebar-nav-card")].find((b) => /Scout/i.test(b.getAttribute("aria-label") || b.textContent));
log("navFound", !!nav);
await act(async () => nav.click());
await settle(15);
const type = async (el, text) => act(async () => {
  Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value").set.call(el, text);
  el.dispatchEvent(new window.Event("input", { bubbles: true }));
});
const facts = () => [...host.querySelectorAll("form.ov-confirm .ov-decision-facts dt")].map((dt) => `${dt.textContent}: ${dt.nextElementSibling?.textContent}`);
// 1) Aprovar na tabela
const A = "11222333000181", B = "11444777000161";
await act(async () => host.querySelector(`[data-testid=scout-approve-btn-${A}]`).click());
await settle(3);
log("approveConfirmRow", !!host.querySelector(`[data-testid=scout-confirm-row-${A}]`));
log("approveFacts", facts());
const ta = host.querySelector("[data-testid=scout-row-confirm-reason]");
const btn = () => host.querySelector("[data-testid=scout-row-confirm-confirm]");
log("textareaFocused", document.activeElement === ta);
log("textareaEmpty", ta?.value === "");
log("confirmDisabledBefore", btn()?.disabled);
log("apiCalledBeforeConfirm", (await (await globalThis.fetch(`/api/scout/companies?q=ALFA`)).json()).items?.[0]?.reviewStatus);
const R1 = "Aderência ao ICP conferida no dossiê";
await type(ta, R1);
log("confirmDisabledAfter", btn()?.disabled);
await act(async () => btn().click());
await settle(10);
const alfa = (await (await globalThis.fetch(`/api/scout/companies?q=ALFA`)).json()).items?.[0];
log("alfaStatusAfter", alfa?.reviewStatus);
const det = await (await globalThis.fetch(`/api/scout/companies/${alfa.id}`)).json();
log("auditReasonMatches", JSON.stringify(det).includes(R1));
log("confirmRowClosed", !host.querySelector(`[data-testid=scout-confirm-row-${A}]`));
// 2) Rejeitar e cancelar
await act(async () => host.querySelector(`[data-testid=scout-reject-btn-${B}]`).click());
await settle(3);
log("rejectFacts", facts());
log("rejectDanger", host.querySelector("[data-testid=scout-row-confirm-confirm]")?.className);
await act(async () => [...host.querySelectorAll("form.ov-confirm button")].find((b) => /Cancelar/i.test(b.textContent)).click());
await settle(3);
const beta = (await (await globalThis.fetch(`/api/scout/companies?q=BETA`)).json()).items?.[0];
log("betaStillPendingAfterCancel", beta?.reviewStatus);
// 3) Criar oportunidade pela linha
await act(async () => host.querySelector(`[data-testid=scout-create-opp-btn-${A}]`).click());
await settle(3);
log("promoteFacts", facts());
await type(host.querySelector("[data-testid=scout-row-confirm-reason]"), "Empresa aprovada com sinais de expansão");
await act(async () => btn().click());
await settle(10);
const alfa2 = (await (await globalThis.fetch(`/api/scout/companies?q=ALFA`)).json()).items?.[0];
log("alfaOpportunity", alfa2?.opportunityId ? "criada" : "nenhuma");
log("notice", [...host.querySelectorAll(".card, .alert, [role=status]")].map((e) => e.textContent).find((t) => /Oportunidade comercial criada|Idempotente/.test(t))?.slice(0, 160));
console.log(JSON.stringify(out, null, 2));
process.exit(0);
