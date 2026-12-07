#!/usr/bin/env node
/**
 * ABS07-T04 — Inspeção dos GLBs oficiais (sem dependências novas).
 * Lê o chunk JSON de cada .glb e reporta: tamanho, meshes, skins (joints),
 * animações (nomes) e nós com skin. Um "rig esquelético" só existe se o
 * GLB tiver skin + joints; clips de animação só existem se `animations`
 * estiver presente. Saída JSON em stdout.
 */
import { readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";

const AGENTS = ["aegis", "relay", "scout", "meridian", "beacon", "pledge"];
const out = {};
for (const id of AGENTS) {
  const path = resolve(`apps/web/public/assets/characters/glb/${id}.glb`);
  const buf = readFileSync(path);
  const magic = buf.toString("ascii", 0, 4);
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.toString("utf8", 20, 20 + jsonLen));
  const skins = json.skins ?? [];
  const animations = json.animations ?? [];
  const skinnedNodes = (json.nodes ?? []).filter((n) => n.skin !== undefined).length;
  out[id] = {
    arquivo: `${id}.glb`,
    bytes: statSync(path).size,
    magic,
    meshes: (json.meshes ?? []).length,
    nodes: (json.nodes ?? []).length,
    skins: skins.length,
    jointsPorSkin: skins.map((s) => (s.joints ?? []).length),
    nosComSkin: skinnedNodes,
    animacoes: animations.map((a) => a.name ?? "(sem nome)"),
    rigEsqueletico: skins.length > 0 && skinnedNodes > 0,
  };
}
console.log(JSON.stringify(out, null, 2));
const rigados = Object.values(out).filter((o) => o.rigEsqueletico).length;
const comAnim = Object.values(out).filter((o) => o.animacoes.length > 0).length;
console.log(`\nRESUMO: ${rigados}/6 com rig esquelético (skin+joints); ${comAnim}/6 com clips de animação.`);
