# ABS07-T04 — Personagens 3D (A06-T01/T08)

- **Estado: VALIDADA**
- **Data:** 2026-12-06

## Inspeção dos GLBs (antes de qualquer mudança)

Script: `scripts/abs07-3d-inspect.mjs` (lê o chunk JSON de cada `.glb`).
Resultado em `evidencias/ABSOLUTE/ABS07/ABS07-T04/glb-inspect.json`:

| GLB | Bytes | Meshes | Skins | Joints | Nós c/ skin | Clips |
|---|---|---|---|---|---|---|
| aegis | 183.908 | 31 | 0 | — | 0 | idle, listening, processing, speaking, success, error |
| relay | 190.224 | 29 | 0 | — | 0 | idem (6) |
| scout | 194.760 | 28 | 0 | — | 0 | idem (6) |
| meridian | 191.200 | 32 | 0 | — | 0 | idem (6) |
| beacon | 186.132 | 28 | 0 | — | 0 | idem (6) |
| pledge | 186.120 | 29 | 0 | — | 0 | idem (6) |

**Rig esquelético: 0/6 com skin+joints — INVIÁVEL sem refazer os modelos.**
Os GLBs são modelos de partes rígidas animados por trilhas de transformação
de nós (não há malha com skinning). Adicionar rig exigiria re-skinning dos
6 modelos no Blender — fora do escopo desta onda e sem ferramenta/modelador
aqui. NÃO foi feito; registrado no comentário de `characters.tsx`.

O que já existia e foi mantido: o `AnimationMixer` em `GlbFigure` já toca
os 6 clips por nó com crossfade de 250 ms e troca por estado visual
(`idle` ao montar; `state` ao mudar). Ou seja: as animações por estado já
funcionavam — o que faltava era preload e animação de entrada.

## O que foi feito (`apps/web/src/office/characters.tsx`)

1. **`useGLTF.preload` nos 6 GLBs** — no escopo do módulo (quando o chunk
   do escritório é avaliado, antes do primeiro `useGLTF`): o cache drei já
   está quente quando a aba Escritório abre.
2. **Animação de entrada** — `GlbFigure` agora envolve o modelo num grupo
   que surge na montagem (escala 0,85→1, y −0,15→0, easeOutCubic, 700 ms);
   com `prefers-reduced-motion` aparece direto no estado final.

## Desempenho medido (Chromium headless, SwiftShader — software)

Script: `scripts/abs07-3d-perf.mjs`. Canvas 964×480 nas 3 medições
(o 480 px corrigido na onda anterior está intacto); 6/6 GLBs 200 sempre.

| Medição | Tempo até canvas | Tempo até 6 GLBs | FPS (rAF, 5 s) |
|---|---|---|---|
| ANTES (`perf-antes.json`) | 5.898 ms | 5.898 ms | 1,7 (9 frames) |
| DEPOIS run 1 (`perf-depois.json`) | 9.993 ms | 9.993 ms | 1,1 (6 frames) |
| DEPOIS run 2 (`perf-depois-2.json`) | 8.179 ms | 8.179 ms | 1,3 (7 frames) |

**Leitura honesta: sem mudança mensurável de desempenho neste ambiente.**
A variação entre runs (5,9 s → 10,0 s → 8,2 s; FPS 1,7 → 1,1 → 1,3) é
maior que qualquer efeito do preload/entrada: o gargalo é a renderização
por software do headless (SwiftShader) + o transform do Vite em dev, não
o fetch dos GLBs (10–92 ms cada, servidor local). Nenhum número foi
inventado; os 3 JSONs estão no diretório desta tarefa. O ganho real do
preload é estrutural (cache quente na troca de aba), não visível nesta
medição.

## Canvas intacto

`scripts/abs07-3d-check.mjs`: canvas 1, 6 agentes no painel, screenshot
`office-depois.png`. Únicos "erros" de console: dois 401 em
`/api/auth/me` antes do login (sem sessão — esperado, não é erro 3D).

## Validação

- Typecheck do web: exit 0.
- Nenhum teste quebrado por esta tarefa (gates completos na T07).
