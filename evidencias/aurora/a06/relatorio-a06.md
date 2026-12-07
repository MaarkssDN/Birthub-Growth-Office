# AURORA A06 — Escritório 3D e personagens

Data: 2026-12-06. Coordenador AURORA.

## 1. Inventário verificado (código + binário)

| Item | Verificação | Resultado |
|---|---|---|
| 6 GLB em `apps/web/public/assets/characters/glb/` | `file`: glTF binary v2; tamanhos 182–191 KB (regenerados, ver §2) | OK |
| Clips por GLB | Parse do chunk JSON: `idle, listening, processing, speaking, success, error` em todos | OK 6/6 (antes e depois da regeneração) |
| Rig esquelético | `skins: 0` em todos; animação por nós rígidos (`Head/ArmL/ArmR/Body/Acc`) | Confirmado: sem rig (ver D-A05-01) |
| Meshes/nós | aegis 31/39, beacon 28/36, meridian 32/41, pledge 29/37, relay 29/37, scout 28/36 | OK, inalterado pela regeneração |
| Cores baked | `baseColorFactor` (sRGB→linear) contém primary/secondary/accent do catálogo nos 6 GLB regenerados | OK (ver `glb-verificacao.txt`) |
| Carregamento | `characters.tsx`: `useGLTF` + `Suspense` (fallback procedural) + `GlbBoundary` (erro → procedural); `AnimationMixer` com crossfade 250 ms; sem clips → pose base | OK |
| Fallback sem WebGL | `OfficeView.tsx`: `webglAvailable()` (webgl2/webgl) → `.office-nogl` com texto + lista de estações funcional | OK em código; verificado em navegador na A08 (`a08/office-sem-webgl.png`) |
| Cena | `Office3D.tsx`: 6 estações + núcleo, key+fill+rim, sombras, `OrbitControls`, labels DOM, `dpr [1, 1.75]` | OK |
| Estados reativos | `useOfficeEvents` (SSE) → `STATE_TUNE` (bob/speed/pulse/shake/spin por estado) | OK em código; verificado na A08 (estados após missão demo) |
| Aviso de protótipo | Painel do escritório: "Bonequinhos 3D são protótipos visuais procedurais, não os assets finais" | OK — honestidade mantida |

## 2. Regeneração dos GLBs (paleta canônica)
- Motivo: D-A05-03 (4 fontes de cor). `AGENT_COLORS` passou a espelhar o
  catálogo canônico; os GLBs antigos estavam baked com a paleta antiga.
- Comando: `pnpm --filter @bgo/web exec tsx scripts/build-glbs.ts`
  (log: `build-glb.log`) — exit 0; 6 arquivos, mesmos meshes/clips.
- Backup dos GLBs antigos em `/tmp/` antes da regeneração (não entram no
  pacote; os originais do projeto seguem intactos em
  `Birthub-Growth-Office-main/`).
- Verificação pós-regeneração: `glb-verificacao.txt` — clips 6/6 e as 3 cores
  do catálogo presentes em cada GLB. Teste automatizado correspondente em
  `tests/unit/aurora-design-system.test.ts` ("GLBs dos 6 agentes").

## 3. Desempenho — chunks three.js (> 500 kB)

Build baseline (`a06/build-baseline.log`, antes das alterações AURORA):
- `three-core` **683.82 kB** (gzip 176.30 kB) — warning do Vite persiste.
- `three-ecosystem` 374.88 kB (gzip 118.49 kB).
- `OfficeView` (lazy) 27.51 kB; `index` 170.37 kB; CSS 20.51 kB.

Avaliação da mitigação:
- **Já mitigado na origem:** `App.tsx` carrega `OfficeView` com
  `React.lazy` — o three.js **não entra no bundle inicial**; só carrega ao
  abrir a aba Escritório. O `manualChunks` do `vite.config.ts`
  (three-core / three-ecosystem) já existe desde antes da AURORA.
- **Não mitigado com segurança:** `three-core` é o pacote `three` como um
  único módulo — não há subdivisão segura via `manualChunks` sem cirurgia
  nos imports internos do `@react-three/fiber`/`drei` (risco de regressão
  alto, ganho nulo em bytes totais: o código continuaria o mesmo, só
  repartido). Subir `chunkSizeWarningLimit` para esconder o aviso foi
  **rejeitado** (desonesto: o aviso é verdadeiro).
- **Decisão:** manter o warning visível; custo real é um download único de
  ~176 kB gzip só quando o usuário abre o Escritório, em uso local
  (loopback). Registrado como risco residual R-A06-01 no checkpoint.
- Pós-AURORA: os tamanhos serão re-medidos no build final da A08
  (`a08/build-final.log`); variação esperada ≈ 0 (só mudaram cores/vars).

## 4. Defeitos / pendências

### D-A08-01 — CORRIGIDO: canvas 3D com 150 px de altura (cena invisível)
Encontrado pela verificação visual da A08 (não pelos checks automatizados
anteriores, que só verificavam a existência do `<canvas>`): o Canvas do R3F
tem `height: 100%` do pai, mas `.office-stage` tinha só `min-height: 480px`
(altura indefinida) — o canvas caía para a altura padrão de 150 px e a cena
aparecia como uma faixa fina no topo do palco, com os bonequinhos invisíveis
e os labels sobrepostos. **Defeito herdado do original**: a própria evidência
da Onda 03 (`docs/onda-03/evidencias/office-3d-inicial.png`) mostra a mesma
faixa — o escritório 3D nunca renderizou em altura cheia.
**Correção (AURORA):** wrapper `.office-canvas-wrap` com altura definida
(480 px desktop / 340 px ≤900 px) em torno do `<OfficeScene />`
(`OfficeView.tsx` + `styles.css`). Sonda de diagnóstico: `a08/pw-probe3d.mjs`
(mediu `canvasH 150 → 480`). **Trava:** checagem "canvas ocupa a altura do
palco (>=400px)" em `a08/pw-aurora.mjs` (23/23 PASS). Screenshots
`a08/office-3d.png` e `a08/probe3d.png` mostram a cena completa pela
primeira vez: 6 estações, bonecos, holograma central, labels legíveis.

- Nenhum outro defeito funcional encontrado no carregamento, fallback ou estados.
- P-A06-01 (pendência, NEXUS): GLBs sem rig esquelético (D-A05-01) — os
  clips animam nós rígidos; expressividade facial (piscar, boca) não existe
  nos GLBs, só no procedural.
- P-A06-02 (pendência): `useGLTF` não faz preload; a primeira abertura do
  Escritório busca 6 GLBs (~1,1 MB) sob demanda. Aceitável no uso local;
  `useGLTF.preload` é melhoria futura trivial.

## Evidências
- `a06/build-baseline.log` — build antes das alterações (chunks).
- `a06/build-glb.log` — regeneração dos GLBs.
- `a06/glb-verificacao.txt` — clips + cores baked pós-regeneração.
- `a08/*.png` — screenshots do escritório (WebGL e fallback sem WebGL).
