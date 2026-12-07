#!/usr/bin/env node
/**
 * ABS07-T01 — Varredura de controles de formulário sem nome acessível.
 *
 * Reproduz o método da A07 (evidencias/aurora/a07/controles-sem-nome.txt):
 * um controle <input>/<select>/<textarea> tem nome acessível quando:
 *  (a) tem aria-label ou aria-labelledby no próprio elemento;
 *  (b) está dentro de um <label>...</label>;
 *  (c) tem id="x" e existe <label htmlFor="x"> no mesmo arquivo.
 * Controles com tabIndex={-1} (honeypot anti-spam, fora da tela) são
 * reportados à parte como "excluído por desenho" e NÃO contam como defeito
 * (A07 §1.3: o único caso em views.tsx é intencional).
 *
 * Uso: node scripts/abs07-scan-controls.mjs [--json]
 * Exit 0 sempre (é medição, não gate); imprime contagens por arquivo.
 */
import { readFileSync } from "node:fs";

const FILES = [
  "apps/web/src/scout.tsx",
  "apps/web/src/onda12-views.tsx",
  "apps/web/src/onda13-views.tsx",
  "apps/web/src/onda14-views.tsx",
  "apps/web/src/views.tsx",
  "apps/web/src/App.tsx",
];

function findOpeningTagEnd(src, start) {
  // start = índice do '<'; retorna o índice do '>' que fecha a tag de abertura.
  let depth = 0;
  let quote = null;
  for (let i = start; i < src.length; i++) {
    const c = src[i];
    if (quote) {
      if (c === quote) quote = null;
      continue;
    }
    if (c === '"' || c === "'") {
      quote = c;
      continue;
    }
    if (c === "{") depth++;
    else if (c === "}") depth--;
    else if (c === ">" && depth === 0) return i;
  }
  return -1;
}

function scanFile(path) {
  const src = readFileSync(path, "utf8");
  const lines = src.split("\n");
  const lineOf = (idx) => src.slice(0, idx).split("\n").length;

  // Intervalos <label>...</label> (labels que envolvem o controle).
  const labelRanges = [];
  const labelFor = new Set();
  const labelRe = /<label\b([^>]*)>([\s\S]*?)<\/label>/g;
  let m;
  while ((m = labelRe.exec(src)) !== null) {
    labelRanges.push([m.index, m.index + m[0].length]);
    const htmlFor = /htmlFor=\{?"([^"}]+)"\}?/.exec(m[1]);
    if (htmlFor) labelFor.add(htmlFor[1]);
  }

  const results = [];
  const tagRe = /<(input|select|textarea)\b/g;
  while ((m = tagRe.exec(src)) !== null) {
    const end = findOpeningTagEnd(src, m.index);
    if (end === -1) continue;
    const tagText = src.slice(m.index, end + 1);
    const line = lineOf(m.index);
    const hasAria = /aria-label=|aria-labelledby=/.test(tagText);
    const idMatch = /id=\{?"([^"}]+)"\}?/.exec(tagText);
    const insideLabel = labelRanges.some(([a, b]) => m.index >= a && m.index < b);
    const labelledByFor = idMatch ? labelFor.has(idMatch[1]) : false;
    const isHoneypot = /tabIndex=\{-1\}/.test(tagText);
    const named = hasAria || insideLabel || labelledByFor;
    results.push({
      file: path,
      line,
      tag: m[1],
      named,
      excludedByDesign: !named && isHoneypot,
      detail: hasAria ? "aria-label" : insideLabel ? "dentro de <label>" : labelledByFor ? `label htmlFor=${idMatch[1]}` : "SEM NOME",
    });
  }
  return results;
}

const all = FILES.flatMap(scanFile);
const unnamed = all.filter((r) => !r.named && !r.excludedByDesign);
const excluded = all.filter((r) => r.excludedByDesign);

const byFile = {};
for (const f of FILES) {
  const rows = all.filter((r) => r.file === f);
  byFile[f] = {
    total: rows.length,
    semNome: rows.filter((r) => !r.named && !r.excludedByDesign).length,
    excluidosPorDesenho: rows.filter((r) => r.excludedByDesign).length,
  };
}
console.log("ABS07-T01 — controles sem nome acessível (método A07)");
for (const [f, c] of Object.entries(byFile)) {
  console.log(`  ${f} | total: ${c.total} | sem nome: ${c.semNome} | excluído por desenho: ${c.excluidosPorDesenho}`);
}
console.log(`TOTAL sem nome: ${unnamed.length} (de ${all.length} controles)`);
if (excluded.length) {
  console.log("Excluídos por desenho (honeypot tabIndex=-1, fora da tela):");
  for (const r of excluded) console.log(`  ${r.file}:${r.line} <${r.tag}>`);
}
if (unnamed.length) {
  console.log("Sem nome:");
  for (const r of unnamed) console.log(`  ${r.file}:${r.line} <${r.tag}>`);
}
if (process.argv.includes("--json")) {
  console.log(JSON.stringify({ byFile, total: all.length, unnamed: unnamed.length, excluded }, null, 2));
}
