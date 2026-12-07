/**
 * AURORA A05/A06 — design system: tokens, cores dos agentes e GLBs.
 *
 * Trava o que a AURORA consolidou para que o próximo drift volte a falhar
 * aqui em vez de silenciosamente:
 *  1. `packages/ui` tokens == `:root` de `apps/web/src/styles.css`.
 *  2. `AGENT_COLORS` (characterModel, fonte única do 3D) == catálogo
 *     canônico (catalog-29.json) para os 6 agentes ativos.
 *  3. Toda `var(--x)` usada em CSS/TSX existe em `:root` (exceto
 *     `--agent-color`, definida inline por elemento em App.tsx).
 *  4. Contraste WCAG AA (4.5:1 texto normal) dos pares corrigidos na A05.
 *  5. Cada GLB em `public/assets/characters/glb/` é glTF 2 válido, tem os
 *     6 clips de estado e traz as 3 cores do catálogo baked.
 */
import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { tokens } from "@bgo/ui";
import { AGENT_COLORS, buildAgentCharacter } from "../../apps/web/src/office/characterModel";
import { loadCatalog, MVP_AGENT_IDS } from "@bgo/agents";

const ROOT = resolve(__dirname, "../..");
const css = readFileSync(resolve(ROOT, "apps/web/src/styles.css"), "utf8");

function cssRootVar(name: string): string | null {
  const m = css.match(new RegExp(`--${name}:\\s*([^;]+);`));
  return m ? m[1].trim() : null;
}

function lum(hex: string): number {
  const c = hex.replace("#", "");
  const v = [0, 2, 4].map((i) => {
    const x = parseInt(c.slice(i, i + 2), 16) / 255;
    return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
}

function ratio(a: string, b: string): number {
  const l1 = lum(a);
  const l2 = lum(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

describe("AURORA A05 — tokens alinhados ao CSS real", () => {
  it("tokens == :root do styles.css (fonte que renderiza)", () => {
    expect(tokens.colors.base).toBe(cssRootVar("base"));
    expect(tokens.colors.surface).toBe(cssRootVar("surface"));
    expect(tokens.colors.surfaceAlt).toBe(cssRootVar("surface-alt"));
    expect(tokens.colors.surfaceCard).toBe(cssRootVar("surface-card"));
    expect(tokens.colors.borderSubtle).toBe(cssRootVar("border-subtle"));
    expect(tokens.colors.text).toBe(cssRootVar("text"));
    expect(tokens.colors.textMuted).toBe(cssRootVar("text-muted"));
    expect(tokens.colors.textDim).toBe(cssRootVar("text-dim"));
    expect(tokens.colors.cyan).toBe(cssRootVar("cyan"));
    expect(tokens.colors.magenta).toBe(cssRootVar("magenta"));
    expect(tokens.colors.gold).toBe(cssRootVar("gold"));
    expect(tokens.colors.iris).toBe(cssRootVar("iris"));
    expect(tokens.colors.danger).toBe(cssRootVar("danger"));
    expect(tokens.colors.success).toBe(cssRootVar("success"));
    expect(tokens.radius.md).toBe(cssRootVar("radius"));
    expect(tokens.radius.lg).toBe(cssRootVar("radius-lg"));
    expect(tokens.radius.xl).toBe(cssRootVar("radius-xl"));
  });

  it("toda var(--x) usada existe em :root (exceto --agent-color, inline)", () => {
    const defined = new Set([...css.matchAll(/--([a-z-]+):/g)].map((m) => m[1]));
    const tsx = readdirSync(resolve(ROOT, "apps/web/src"), { recursive: true })
      .filter((f) => typeof f === "string" && (f.endsWith(".tsx") || f.endsWith(".ts")))
      .map((f) => readFileSync(resolve(ROOT, "apps/web/src", f as string), "utf8"))
      .join("\n");
    const used = new Set([
      ...css.matchAll(/var\(--([a-z-]+)/g),
      ...tsx.matchAll(/var\(--([a-z-]+)/g),
    ].map((m) => m[1]));
    const missing = [...used].filter((v) => !defined.has(v) && v !== "agent-color");
    expect(missing).toEqual([]);
  });

  it("contraste WCAG AA dos pares corrigidos na A05", () => {
    const base = cssRootVar("base")!;
    // texto-dim / placeholder (era 4.18:1 / 3.99:1)
    expect(ratio(base, tokens.colors.textDim)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(base, tokens.colors.text)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(base, tokens.colors.textMuted)).toBeGreaterThanOrEqual(4.5);
    // botão cta-modal: texto branco sobre os dois stops do gradiente
    // (era 3.24:1 sobre #8B7DFF e 4.47:1 sobre #6366F1)
    expect(ratio("#7C3AED", "#FFFFFF")).toBeGreaterThanOrEqual(4.5);
    expect(ratio("#4F46E5", "#FFFFFF")).toBeGreaterThanOrEqual(4.5);
    // botão primário: texto escuro sobre ciano
    expect(ratio("#00D4FF", "#03141F")).toBeGreaterThanOrEqual(4.5);
    // botão danger (novo estilo): texto sobre o card
    expect(ratio("#121623", "#FFA3B5")).toBeGreaterThanOrEqual(4.5);
  });
});

describe("AURORA A05/A06 — cores dos agentes: fonte única", () => {
  it("AGENT_COLORS == catálogo canônico para os 6 agentes ativos", () => {
    const catalog = loadCatalog();
    for (const id of MVP_AGENT_IDS) {
      const persona = catalog.personas.find((p) => p.id === id);
      expect(persona).toBeDefined();
      expect(AGENT_COLORS[id]).toEqual({
        primary: persona!.colors.primary,
        secondary: persona!.colors.secondary,
        accent: persona!.colors.accent,
      });
    }
    expect(Object.keys(AGENT_COLORS).sort()).toEqual([...MVP_AGENT_IDS].sort());
  });

  it("buildAgentCharacter monta corpo + cabeça + acessórios por agente", () => {
    for (const id of MVP_AGENT_IDS) {
      const g = buildAgentCharacter(id, AGENT_COLORS[id]);
      expect(g.name).toBe(`bgo-char-${id}`);
      expect(g.children.map((c) => c.name).sort()).toEqual(["Acc", "Body", "Head"]);
    }
  });
});

describe("AURORA A06 — GLBs dos 6 agentes", () => {
  const GLB_DIR = resolve(ROOT, "apps/web/public/assets/characters/glb");
  const EXPECTED_CLIPS = ["error", "idle", "listening", "processing", "speaking", "success"];

  function srgbToLinear(hex: string): [number, number, number] {
    const c = hex.replace("#", "");
    return [0, 2, 4].map((i) => {
      const v = parseInt(c.slice(i, i + 2), 16) / 255;
      return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    }) as [number, number, number];
  }

  it("existem os 6 GLB, glTF 2, com os 6 clips e as cores do catálogo baked", () => {
    const catalog = loadCatalog();
    for (const id of MVP_AGENT_IDS) {
      const buf = readFileSync(resolve(GLB_DIR, `${id}.glb`));
      expect(buf.subarray(0, 4).toString("ascii")).toBe("glTF");
      expect(buf.readUInt32LE(4)).toBe(2);
      const jsonLen = buf.readUInt32LE(12);
      const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString());
      expect((json.animations ?? []).map((a: { name: string }) => a.name).sort()).toEqual(EXPECTED_CLIPS);
      expect((json.meshes ?? []).length).toBeGreaterThan(0);
      const baseColors: number[][] = (json.materials ?? [])
        .map((m: { pbrMetallicRoughness?: { baseColorFactor?: number[] } }) => m.pbrMetallicRoughness?.baseColorFactor)
        .filter(Boolean);
      const persona = catalog.personas.find((p) => p.id === id)!;
      for (const hex of [persona.colors.primary, persona.colors.secondary, persona.colors.accent]) {
        const lin = srgbToLinear(hex);
        const found = baseColors.some(
          (f) => Math.abs(f[0] - lin[0]) < 0.02 && Math.abs(f[1] - lin[1]) < 0.02 && Math.abs(f[2] - lin[2]) < 0.02,
        );
        expect(found, `${id} deve trazer a cor ${hex} baked no GLB`).toBe(true);
      }
    }
  });
});
