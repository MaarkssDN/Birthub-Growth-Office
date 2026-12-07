# AURORA A05 — Identidade visual e design system

Data: 2026-12-06. Coordenador AURORA.

## 1. Confronto: guia artístico × código real

Fonte alegada: `docs/onda-05/01-GUIA-ARTISTICO.md` (material histórico — tratado
como alegação, confrontado com o código).

| Alegação do guia | Verificação no código | Resultado |
|---|---|---|
| Paleta Birthub `#00D4FF/#FF2D9B/#FFC107/#8B7DFF` | `:root` em `apps/web/src/styles.css` traz as 4; `packages/ui` tokens traziam as mesmas 4 | CONFIRMADO (paleta-base) |
| Bonequinhos 3D cartoon premium: corpo cápsula, cabeça grande expressiva, íris colorida por agente, acessório funcional único | `characterModel.ts`: `CapsuleGeometry` no torso, cabeça esférica 0.42, olhos com íris `accent` + pupila + brilho, `accessory()` por agente (coroa/headset/fedora/óculos+prancheta/megafone/relógio+agenda) | CONFIRMADO |
| Iluminação cinematográfica (key+fill+rim) | `Office3D.tsx`: `directionalLight` key 1.1 com sombra + `ambientLight` 0.55 + `pointLight` violeta `#7c5cff` + `pointLight` ciano `#00d4ff` | CONFIRMADO |
| Expressividade v2: olhos c/ íris+pupila+brilho, sobrancelhas, boca, blush | `head()` em `characterModel.ts`: branco+íris+pupila+brilho, sobrancelha, boca torus, blush | CONFIRMADO |
| Animações: clips glTF por estado | GLBs têm os 6 clips (`idle/listening/processing/speaking/success/error`), verificado em `a06/glb-verificacao.txt` | CONFIRMADO, com ressalva D-A05-01 |
| Design 100% original | Geometria procedural própria, sem asset externo | CONFIRMADO |

### Divergência D-A05-01 — clips NÃO são rig esquelético
O guia fala em "rigging" e o `characterModel.ts` já documentava: animação por
NÓS rígidos (`Head/ArmL/ArmR/Body/Acc`), sem deformação esquelética (`skins: 0`
em todos os GLBs). Não é defeito funcional — é limite do pipeline atual.
Registrado como pendência de design (modelos finais rigados ficam para o NEXUS
ou decisão do Marcelo), não corrigido nesta onda.

## 2. Divergências encontradas e CORRIGIDAS

### D-A05-02 — tokens `packages/ui` ≠ CSS real (12 valores)
`packages/ui/src/index.ts` divergia do `:root` que realmente renderiza:
base `#0D0D0D` vs `#08090E`, surface `#16161A` vs `#10131E`, surfaceAlt
`#1E1E24` vs `#171B2A`, text `#E8E6F0` vs `#CBD5E1`, textDim `#9A97A8` vs
`#94A3B8`, success `#3DDC97` vs `#10B981`, radius md `10px` vs `12px`.
**Correção:** tokens alinhados ao `styles.css` (fonte que renderiza);
adicionados `textMuted`, `surfaceCard`, `borderSubtle`, `radius.xl`.
**Trava:** `tests/unit/aurora-design-system.test.ts` ("tokens == :root").

### D-A05-03 — 4 fontes de cor por agente
Catálogo canônico (API) × `AGENT_COLORS` (GLB/procedural) × `FALLBACK_COLORS`
(OfficeView) × `STATIONS` (Office3D) — o mesmo agente tinha corpo, pad da
estação e fallback com cores diferentes (ex.: scout `#0d9488` / `#38bdf8` /
`#4ADE80`).
**Correção:** fonte única = `AGENT_COLORS` em `characterModel.ts`, agora com
os valores do catálogo canônico (`catalog-29.json`); `FALLBACK_COLORS`
removido; override de catálogo em runtime removido de `OfficeView.tsx`;
`Office3D.tsx` deriva a cor da estação de `colorsByAgent[].secondary`
(o literal em `STATIONS` ficou só como fallback); GLBs **regenerados**
(`scripts/build-glbs.ts`) com a paleta canônica — verificação em
`a06/glb-verificacao.txt` (6/6 clips + 3 cores baked por agente).
**Trava:** teste "AGENT_COLORS == catálogo canônico" + teste de GLB.
Ressalva: o `accent` do catálogo repete-se (`#00D4FF` ×3, `#FFC107` ×3) —
a íris dos 6 agentes usa só 2 cores distintas. Limitação herdada do catálogo,
não alterada aqui (mudança de identidade visual é decisão do Marcelo).

### D-A05-04 — variáveis CSS usadas sem definição
- `var(--muted)` (2 usos, `.office-nogl`, `.office-detail h4`): indefinida,
  caía em herança — comportamento acidental.
- `var(--accent)`, `var(--border)`, `var(--green)` (onda12-views.tsx, 13 usos):
  indefinidas — bordas e textos de destaque caíam em `initial`/inválido
  (ex.: `.alert-card` sem borda esquerda colorida; `var(--border)` em
  `border: 1px solid var(--border)` é inválido → sem borda).
- `var(--line)` / `var(--panel)`: tinham fallback inline, mas sem definição.
**Correção:** definidos em `:root` — `--muted: #94A3B8`, `--line: #232a3a`,
`--panel: #10131c`, `--green: #10B981`, `--accent: #FFC107`,
`--border: rgba(255,255,255,0.08)`.
**Trava:** teste "toda var(--x) usada existe em :root".

### D-A05-05 — contraste WCAG AA abaixo de 4.5:1 (texto normal)
Medido por script (luminância relativa WCAG), baseline em
`contraste-candidatos.txt`:
- `--text-dim` `#64748B` sobre `#08090E`: **4.18:1**; placeholder sobre o
  input: **3.99:1** → alterado para `#8A9BB5` (**7.04:1** / **6.72:1**);
  placeholder passou a usar `var(--text-dim)`.
- `.btn.cta-modal-btn` texto branco sobre gradiente `#8B7DFF→#6366F1`:
  **3.24:1** / **4.47:1** → gradiente `#7C3AED→#4F46E5` (**5.70:1** / **6.29:1**),
  sombra ajustada.
- Demais pares medidos e APROVADOS (ex.: body `#CBD5E1` 13.40:1, muted
  `#94A3B8` 7.76:1, h1 ciano 11.24:1, h2 íris 6.13:1, h3 gold 12.20:1,
  magenta 5.78:1, botão primário texto `#03141F` sobre ciano 10.56:1,
  cta-gold 11.70:1, input `#F1F5F9` 17.33:1, `st-idle` 6.36:1).
**Trava:** teste de contraste no mesmo arquivo de testes.

### D-A05-06 — `.btn.danger` usado sem existir
`App.tsx` (botão Rejeitar da Central de Aprovações) usava `className="btn
danger small"`, mas não havia `.btn.danger` no CSS — o botão caía no
gradiente ciano padrão, indistinguível de "Aprovar".
**Correção:** estilo criado (`rgba(255,77,109,0.16)`, texto `#FFA3B5`,
9.58:1 sobre o card, borda danger). **Trava:** teste de contraste.

## 3. Estados honestos (SIMULADO visível)
Verificado em código e confirmado nos screenshots da A08:
- `sim-badge` "MODO SIMULAÇÃO" no topbar (todas as views autenticadas);
- badge `SIMULAÇÃO` no HUD do escritório e no dashboard;
- "simulado" por agente em Agentes/Dashboard; "SIMULAÇÃO" vs "REAL" por lead;
- `ATIVO · SIMULADO` / `PLANEJADO` no catálogo; aviso de protótipo procedural
  no painel do escritório ("não os assets finais").
- Nenhum texto de simulação foi removido ou suavizado nesta onda.

## 4. O que NÃO foi feito (fora de escopo / decisão pendente)
- Tema claro (light): o app é dark-only por design (tokens, guias e CSS só
  definem dark). Não foi inventado um tema claro nesta onda; screenshots da
  A08 cobrem dark + mobile. Se o Marcelo quiser light, é trabalho de design
  próprio (NEXUS/AURORA-follow-up).
- Rig esquelético dos GLBs (D-A05-01) e íris distintas por agente (D-A05-03,
  ressalva): decisões de design, não bugs.

## Arquivos alterados (A05)
- `apps/web/src/styles.css` — `:root` (+6 vars), `--text-dim`, placeholder,
  `.btn.cta-modal-btn`, `.btn.danger` (novo), `:focus-visible` global (A07),
  `.skip-link` (A07).
- `packages/ui/src/index.ts` — tokens alinhados ao CSS.
- `apps/web/src/office/characterModel.ts` — `AGENT_COLORS` = catálogo.
- `apps/web/src/office/OfficeView.tsx` — fim de `FALLBACK_COLORS` e do
  override de catálogo.
- `apps/web/src/office/Office3D.tsx` — cor da estação via `colorsByAgent`.
- `tests/unit/aurora-design-system.test.ts` — 6 testes novos (ver A08).

## Evidências
- `a05/contraste-candidatos.txt` — ratios antes/depois.
- `a05/relatorio-a05.md` — este arquivo.
- `tests/unit/aurora-design-system.test.ts` + `a08/test-final.log`.
