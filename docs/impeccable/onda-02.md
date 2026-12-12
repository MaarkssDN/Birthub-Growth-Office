# Onda 02 — colorize e typeset (shape, layout e bolder sem mudança de estrutura)

Pedido do supervisor: preservar neon ciano, rosa e dourado e as fontes Sora, Inter e IBM Plex Mono,
e melhorar o contraste no tema claro.

## O que mudou
- **Tokens por tema** em `apps/web/src/styles/official-identity.css`: `--title-1..4`, `--magenta-ink`,
  `--emerald-ink`, `--sub-*`, `--topbar-bg`, `--on-neon`, `--on-iris`, `--on-danger`. No escuro os
  valores são os neons de antes; no claro são variantes escuras da mesma família de cor.
- **Títulos h1–h4 e classes `.title-*`/`.subtitle-*`** deixaram de usar hex fixo e passaram a usar
  esses tokens. Antes o tema claro mostrava neon claro sobre fundo claro.
- **Texto em gradiente removido** (`.title-gradient-*`): agora cor sólida da mesma família. Era o
  único achado "gradient-text" do detector.
- **Badges, pills, `sim-badge` e estados do escritório** usam os tokens `*-ink` (AA nos dois temas).
- **Superfícies escuras fixas** (topbar, stat-card, agent-showcase-card, faq-card, privacy-card,
  modal) usam `var(--surface)`/`--topbar-bg`, então o tema claro deixa de ter blocos escuros soltos.
  O palco 3D do escritório continua escuro de propósito.
- **Botões**: texto branco sobre neon reprovava contraste. `cta-neon` usa texto escuro,
  `cta-modal-btn` virou cor sólida `--iris` com `--on-iris`, `danger:hover` usa `--on-danger`.
- **`onda14-views.tsx`, `views.tsx`, `scout.tsx`**: cores inline fixas de tema escuro viraram tokens.
- **Tipografia**: famílias passam por `--font-display`, `--font-interface`, `--font-mono`; títulos com
  `text-wrap: balance`; números de `.stat-number` com `tabular-nums`.

## Verificação
| Verificação | Resultado |
|---|---|
| Contraste dos tokens de texto (script, `onda-02-contraste.txt`) | pior caso 4,63:1, todos ≥ 4,5 |
| Contraste dos botões | pior caso 4,83:1 |
| `pnpm lint` | exit 0, 83 avisos (igual à restauração) |
| `pnpm typecheck` | exit 0 |
| `pnpm build` | exit 0 (aviso pré-existente de chunk three > 500 kB) |
| `pnpm test` | 160/162; as 2 falhas são as pré-existentes que exigem PostgreSQL |
| Detector Impeccable | 2 achados, ambos "Inter" (fonte da marca, mantida) |
| Render em jsdom das 3 telas restauradas | sem classes indefinidas, sem inputs sem rótulo |
| Comparação visual em navegador, claro e escuro | NÃO EXECUTADO (sem navegador na nuvem) |
