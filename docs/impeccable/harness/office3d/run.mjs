import { JSDOM } from "/tmp/verify/node_modules/jsdom/lib/api.js";
const dom = new JSDOM("<!doctype html><html><body></body></html>", { pretendToBeVisual: true });
for (const k of ["window", "document", "navigator", "HTMLElement", "HTMLCanvasElement", "ProgressEvent", "Image", "HTMLImageElement", "requestAnimationFrame", "cancelAnimationFrame"]) Object.defineProperty(globalThis, k, { value: dom.window[k], configurable: true, writable: true });
dom.window.matchMedia = (q) => ({ matches: process.env.REDUCED === "1" && q.includes("reduce"), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
globalThis.matchMedia = dom.window.matchMedia;
// Só no harness: serve os GLB oficiais do disco para o carregador do three.js.
import { readFileSync } from "node:fs";
const PUB = "/home/user/birthub-growth-office/apps/web/public";
const RealRequest = globalThis.Request;
globalThis.Request = class extends RealRequest { constructor(u, i) { super(typeof u === "string" && u.startsWith("/") ? "http://local" + u : u, i); } };
const realFetch = globalThis.fetch;
const glbLoads = [];
globalThis.fetch = async (req, init) => {
  const url = typeof req === "string" ? req : req.url;
  const m = url.match(/^http:\/\/local(\/.*)$/);
  if (m) { glbLoads.push(m[1]); return new Response(readFileSync(PUB + m[1]), { status: 200, headers: { "content-type": "model/gltf-binary" } }); }
  return realFetch(req, init);
};
const errors = [];
const origErr = console.error; console.error = (...a) => { errors.push(a.map(String).join(" ").slice(0, 200)); };
const { React, ReactThreeTestRenderer, OfficeScene } = await import("./bundle.mjs");
const AGENTS = ["aegis", "relay", "scout", "meridian", "beacon", "pledge"];
const colors = Object.fromEntries(AGENTS.map((a) => [a, { primary: "#00d4ff", secondary: "#0891b2", accent: "#7dd3fc" }]));
const visuals = Object.fromEntries(AGENTS.map((a, i) => [a, { state: ["idle", "processing", "speaking", "success", "error", "listening"][i], lastEvent: "evento.teste", correlationId: "abcdef1234" }]));
let selected = null;
const r = await ReactThreeTestRenderer.create(React.createElement(OfficeScene, { colorsByAgent: colors, agentVisuals: visuals, selectedAgent: undefined, onSelectAgent: (id) => { selected = id; }, selectedMission: undefined }));
const root3 = r.scene.instance;
const all = [];
root3.traverse((o) => all.push(o));
const count = (t) => all.filter((n) => n.type === t).length;
const out = {
  rendered: true,
  nodes: all.length,
  meshes: count("Mesh"),
  groups: count("Group"),
  lights: all.filter((n) => /Light$/.test(n.type)).length,
};
// cliques nas estações: procura nós com onClick
const clickable = all.filter((n) => n.__r3f?.handlers?.onClick);
out.clickableObjects = clickable.length;
const ev = { stopPropagation() {}, nativeEvent: {}, delta: 0 };
for (const n of clickable) { await ReactThreeTestRenderer.act(async () => n.__r3f.handlers.onClick(ev)); if (selected) break; }
out.textLabels = all.filter((n) => typeof n.text === "string").map((n) => n.text).slice(0, 20);
out.selectionWorks = selected;
// avança alguns quadros (animação)
await ReactThreeTestRenderer.act(async () => { await new Promise((res) => setTimeout(res, 1500)); });
await ReactThreeTestRenderer.act(async () => { await r.advanceFrames(30, 1 / 60); });
out.framesAdvanced = 30;
out.glbRequested = glbLoads;
out.skinnedOrGlbMeshes = all.length;
const all2 = []; root3.traverse((o) => all2.push(o));
out.nodesAfterGlb = all2.length;
out.reactErrors = errors.filter((e) => !/Warning: .*(act|unique "key")/.test(e)).slice(0, 5);
await r.unmount();
console.log(JSON.stringify(out, null, 2));
process.exit(0);
