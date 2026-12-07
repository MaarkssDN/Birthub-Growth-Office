// AURORA A01-T06 — medição de contraste WCAG 2.1 (AA: 4.5:1 texto normal,
// 3:1 texto grande ≥18.66px bold/24px e componentes de UI).
// Uso: node scripts/aurora-contrast.mjs [--json]
// Lê os pares declarados aqui (espelho dos tokens de packages/ui + styles.css)
// e imprime a tabela com veredito. Não depende de navegador.
import fs from "node:fs";

function lum(hex) {
  const c = hex.replace("#", "");
  const rgb = [0, 2, 4].map((i) => {
    const v = parseInt(c.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}
function ratio(a, b) {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
// Mistura cor rgba sobre fundo opaco (para superfícies translúcidas).
function over(fg, alpha, bg) {
  const p = (h) => [0, 2, 4].map((i) => parseInt(h.slice(1 + i, 3 + i), 16));
  const [f, b] = [p(fg), p(bg)];
  const m = f.map((v, i) => Math.round(v * alpha + b[i] * (1 - alpha)));
  return "#" + m.map((v) => v.toString(16).padStart(2, "0")).join("");
}

// Pares medidos. bg pode ser hex ou [fgHex, alpha, bgHex] (rgba sobre fundo).
// `impl`: "sim" = valor implementado no CSS vigente (conta no exit code);
// "proposta" = valor proposto, NÃO implementado (tema claro não existe —
// decisão A05: dark-only por design; só medido como referência).
const PAIRS = [
  // --- tema escuro (valores vigentes de styles.css, pós-A05) ---
  ["dark", "texto corpo #CBD5E1 / base #08090E", "#CBD5E1", "#08090E", "texto", "sim"],
  ["dark", "texto muted #94A3B8 / base #08090E", "#94A3B8", "#08090E", "texto", "sim"],
  ["dark", "texto dim #8A9BB5 / base #08090E (placeholder)", "#8A9BB5", "#08090E", "texto", "sim"],
  ["dark", "h1 cyan #00D4FF / base", "#00D4FF", "#08090E", "grande", "sim"],
  ["dark", "h2 iris #8B7DFF / base", "#8B7DFF", "#08090E", "grande", "sim"],
  ["dark", "h3 gold #FFC107 / base", "#FFC107", "#08090E", "grande", "sim"],
  ["dark", "h4 #38BDF8 / base", "#38BDF8", "#08090E", "grande", "sim"],
  ["dark", "subtítulo ice-cyan #7DD3FC / base", "#7DD3FC", "#08090E", "texto", "sim"],
  ["dark", "subtítulo ice-iris #A5B4FC / base", "#A5B4FC", "#08090E", "texto", "sim"],
  ["dark", "subtítulo warm-gold #FDE68A / base", "#FDE68A", "#08090E", "texto", "sim"],
  ["dark", "subtítulo soft-magenta #F472B6 / base", "#F472B6", "#08090E", "texto", "sim"],
  ["dark", "texto input #F1F5F9 / campo #0D101A", "#F1F5F9", "#0D101A", "texto", "sim"],
  ["dark", "placeholder #8A9BB5 / campo #0D101A", "#8A9BB5", "#0D101A", "texto", "sim"],
  ["dark", "texto btn primário #03141F / cyan #00D4FF", "#03141F", "#00D4FF", "texto", "sim"],
  ["dark", "texto btn iris #FFFFFF / gradiente #7C3AED", "#FFFFFF", "#7C3AED", "texto", "sim"],
  ["dark", "texto btn iris #FFFFFF / gradiente #4F46E5", "#FFFFFF", "#4F46E5", "texto", "sim"],
  ["dark", "texto btn gold #1A0D00 / gold #FFC107", "#1A0D00", "#FFC107", "texto", "sim"],
  ["dark", "texto btn danger #FFA3B5 / card #121623", "#FFA3B5", "#121623", "texto", "sim"],
  ["dark", "danger #FF4D6D / base", "#FF4D6D", "#08090E", "texto", "sim"],
  ["dark", "success #10B981 / base", "#10B981", "#08090E", "texto", "sim"],
  ["dark", "badge gold #FFC107 / card rgba(18,22,35,.85)", "#FFC107", over("#121623", 0.85, "#08090E"), "texto", "sim"],
  ["dark", "badge magenta #FF2D9B / card", "#FF2D9B", over("#121623", 0.85, "#08090E"), "texto", "sim"],
  ["dark", "nav #7DD3FC / base", "#7DD3FC", "#08090E", "texto", "sim"],
  ["dark", "link cyan #00D4FF / base", "#00D4FF", "#08090E", "texto", "sim"],
  ["dark", "foco: anel cyan #00D4FF / base (componente)", "#00D4FF", "#08090E", "ui", "sim"],
  // --- tema claro (PROPOSTA não implementada — referência apenas) ---
  ["light", "texto corpo #1B2333 / base #F4F6FB", "#1B2333", "#F4F6FB", "texto", "proposta"],
  ["light", "texto muted #475569 / base #F4F6FB", "#475569", "#F4F6FB", "texto", "proposta"],
  ["light", "texto dim #5B6B80 / base #F4F6FB", "#5B6B80", "#F4F6FB", "texto", "proposta"],
  ["light", "h1 cyan-escuro #007A99 / base", "#007A99", "#F4F6FB", "grande", "proposta"],
  ["light", "h2 iris-escuro #5B4BD6 / base", "#5B4BD6", "#F4F6FB", "grande", "proposta"],
  ["light", "h3 gold-escuro #8A6100 / base", "#8A6100", "#F4F6FB", "grande", "proposta"],
  ["light", "h4 #0369A1 / base", "#0369A1", "#F4F6FB", "grande", "proposta"],
  ["light", "subtítulo ice-cyan-escuro #0369A1 / base", "#0369A1", "#F4F6FB", "texto", "proposta"],
  ["light", "subtítulo ice-iris-escuro #4F46E5 / base", "#4F46E5", "#F4F6FB", "texto", "proposta"],
  ["light", "subtítulo warm-gold-escuro #92400E / base", "#92400E", "#F4F6FB", "texto", "proposta"],
  ["light", "subtítulo magenta-escuro #BE185D / base", "#BE185D", "#F4F6FB", "texto", "proposta"],
  ["light", "texto input #1B2333 / campo #FFFFFF", "#1B2333", "#FFFFFF", "texto", "proposta"],
  ["light", "placeholder #64748B / campo #FFFFFF", "#64748B", "#FFFFFF", "texto", "proposta"],
  ["light", "texto btn primário #03141F / cyan #00D4FF", "#03141F", "#00D4FF", "texto", "proposta"],
  ["light", "texto btn iris #FFFFFF / gradiente #4F46E5", "#FFFFFF", "#4F46E5", "texto", "proposta"],
  ["light", "texto btn gold #1A0D00 / gold #FFC107", "#1A0D00", "#FFC107", "texto", "proposta"],
  ["light", "danger #C81E3A / base", "#C81E3A", "#F4F6FB", "texto", "proposta"],
  ["light", "success #047857 / base", "#047857", "#F4F6FB", "texto", "proposta"],
  ["light", "badge gold-escuro #8A6100 / card #FFFFFF", "#8A6100", "#FFFFFF", "texto", "proposta"],
  ["light", "badge magenta-escuro #BE185D / card #FFFFFF", "#BE185D", "#FFFFFF", "texto", "proposta"],
  ["light", "nav #0369A1 / base", "#0369A1", "#F4F6FB", "texto", "proposta"],
  ["light", "link #007A99 / base", "#007A99", "#F4F6FB", "texto", "proposta"],
  ["light", "foco: anel #007A99 / base (componente)", "#007A99", "#F4F6FB", "ui", "proposta"],
];

const rows = PAIRS.map(([theme, label, fg, bg, kind, impl]) => {
  const r = ratio(fg, bg);
  const need = kind === "texto" ? 4.5 : 3.0;
  return { theme, label, fg, bg, ratio: Math.round(r * 100) / 100, need, pass: r >= need, kind, impl };
});

const fails = rows.filter((r) => !r.pass && r.impl === "sim");
const propFails = rows.filter((r) => !r.pass && r.impl === "proposta");
const json = process.argv.includes("--json");
if (json) {
  console.log(JSON.stringify({ generatedAt: new Date().toISOString(), rows, fails: fails.length, propFails: propFails.length }, null, 2));
} else {
  console.log("tema | par | ratio | mínimo | veredito | estado");
  for (const r of rows) {
    console.log(`${r.theme} | ${r.label} | ${r.ratio}:1 | ${r.need}:1 | ${r.pass ? "PASS" : "FAIL"} | ${r.impl === "sim" ? "implementado" : "PROPOSTA (não implementado)"}`);
  }
  const impl = rows.filter((r) => r.impl === "sim");
  console.log(`\nImplementado: ${impl.length} pares, ${impl.length - fails.length} PASS, ${fails.length} FAIL`);
  console.log(`Proposta (tema claro, não implementado): ${rows.length - impl.length} pares, ${rows.length - impl.length - propFails.length} PASS, ${propFails.length} FAIL (referência apenas)`);
  if (fails.length) { for (const f of fails) console.log(`FAIL: ${f.theme} ${f.label} = ${f.ratio}:1 < ${f.need}:1`); }
}
process.exit(fails.length ? 1 : 0);
