# A01 — COLISÃO COM O COORDENADOR A05–A08 (fato registrado, não alegação)

Data: 2026-12-06. Coordenador A01–A04 (este relatório).

## 1. O que aconteceu

- Às ~04:50 (início desta sessão) a árvore estava no estado GENESIS: baseline
  de hashes conferido contra `evidencias/genesis/manifesto-evoluido-sha256.txt`
  (`styles.css` 92cebae0…, `App.tsx` c41dd7c3…, `packages/ui/src/index.ts`
  67026991… — todos idênticos ao manifesto).
- Entre 04:51 e 05:01, UM SEGUNDO coordenador AURORA trabalhou NA MESMA cópia
  de trabalho (`Birthub-Growth-Office-evoluido/`), nas ondas **A05, A06, A07 e
  A08**, com evidências em `evidencias/aurora/a05/`–`a08/` e relatórios
  `relatorio-a05.md`, `relatorio-a06.md`, `relatorio-a07.md`.
- O segundo coordenador segue com processos vivos no momento deste registro:
  API em `127.0.0.1:4281` (modo memória, `BGO_SEED_OWNER_PASSWORD` próprio) e
  Web em `127.0.0.1:4280` (`VITE_API_URL=http://127.0.0.1:4281`), iniciados
  04:57 via `nohup pnpm exec tsx/vite` (portas alternativas 4280/4281 — sem
  conflito com as portas 4180/4181 deste coordenador). `a08/pw-aurora.log`
  estava com 0 bytes às 05:01 (execução de navegador em andamento ou
  recém-encerrada); não há `relatorio-a08.md` ainda.
- Este coordenador (A01–A04) NÃO foi informado da existência do segundo
  coordenador: o briefing designa A01–A04 e ordena "trabalhe de forma autônoma",
  sem menção a A05–A08 ou a trabalho paralelo na mesma árvore.

## 2. Arquivos alterados pelo segundo coordenador (antes das 05:00)

| Arquivo | Mudança (conforme relatórios a05–a07 + hashes) |
|---|---|
| `packages/ui/src/index.ts` | Tokens alinhados ao CSS (D-A05-02); editado ~04:51 |
| `apps/web/src/styles.css` | `:root` +6 vars, `--text-dim` #8A9BB5, placeholder, gradiente iris #7C3AED→#4F46E5, `.btn.danger` novo, `:focus-visible` global, `.skip-link` (A05/A07) |
| `apps/web/src/App.tsx` | `aria-current`, skip link, `role="status"` (A07) |
| `apps/web/src/views.tsx` | Modal: Escape fecha, gestão de foco (A07) |
| `apps/web/src/office/characterModel.ts` | `AGENT_COLORS` = catálogo canônico (D-A05-03) |
| `apps/web/src/office/OfficeView.tsx` | Fim de `FALLBACK_COLORS` e do override de catálogo |
| `apps/web/src/office/Office3D.tsx` | Cor da estação via `colorsByAgent` |
| `apps/web/public/assets/characters/glb/*.glb` | 6 GLBs REGENERADOS com paleta canônica (A06); hashes divergem do manifesto GENESIS |
| `tests/unit/aurora-design-system.test.ts` | 6 testes novos (tokens==CSS, vars definidas, contraste, AGENT_COLORS==catálogo, GLBs) |
| `scripts/pw-aurora.mjs` (em `a08/`) | Script de screenshots/QA da A08 |

## 3. Dano causado por este coordenador e REPARO aplicado

- Às 05:00 este coordenador sobrescreveu `packages/ui/src/index.ts` com uma
  versão própria (A01-T03) com valores divergentes: `textDim` #7E8FA8 (vs
  #8A9BB5 da A05), `surfaceCard` #121623 (vs `rgba(18, 22, 35, 0.85)`),
  `radius.md` 10px (vs 12px), sem `borderSubtle`. Essa versão QUEBRAVA 3+
  asserções de `tests/unit/aurora-design-system.test.ts` (A05).
- **Reparo aplicado às 05:02** (este arquivo, versão reparada): tokens
  reconstruídos a partir do `:root` vigente (valores A05), com as chaves
  aditivas sem conflito mantidas (`fontFiles`, `elevation`, `spacing`,
  `breakpoints`, `motion`, `focusRing`, `THEME_STORAGE_KEY`,
  `PROVIDER_VISUAL_STATE`). As chaves de tema claro da versão sobrescrita
  foram REMOVIDAS (tema claro não existe no CSS — decisão A05: dark-only).
- **Verificação do reparo:** `tests/unit/aurora-design-system.test.ts`
  6/6 PASS (`a01/test-reparo-tokens.log`); `pnpm --filter @bgo/ui run
  typecheck` exit 0. Nenhum outro arquivo-fonte compartilhado foi editado
  por este coordenador.

## 4. Sobreposição de escopo (A01–A04 × A05–A08 já executado)

| Minha onda | Já executado pelo 2º coordenador | Ainda aberto (não feito por ninguém) |
|---|---|---|
| A01 design system | A05: tokens==CSS, contraste (25/25), vars indefinidas, `.btn.danger`, cores de agentes | Fontes auto-hospedadas (woff2 baixados, NÃO ligados ao CSS); tema claro (decisão pendente do Marcelo); componentes compartilhados (empty/loading/error); guia visual consolidado |
| A02 shell/navegação | A07: skip link, aria-current, foco global, modal Escape | Hash routing/deep-link, breadcrumbs, 401/403/404, 320px overflow (FAIL medido em `a01/shots-antes.log`), persistência de preferências, smoke por grupo de telas |
| A03 provedores/personas | A06: GLBs + cores canônicas + fallback | Cards de provedores, estados assistido/configurado/desconectado/bloqueado, copiar/baixar handoff, capabilities não verificadas, xAI bloqueado na UI |
| A04 QA visual | A08: screenshots + `pw-aurora.mjs` (em andamento) | Gates finais sobre a árvore CONSOLIDADA (typecheck/lint/test/build + extração limpa), checkpoint AURORA, handoff NEXUS |

## 5. Decisão deste coordenador

- **PARAR edições em arquivos-fonte compartilhados** (`App.tsx`,
  `styles.css`, `views.tsx`, `office/*`, `onda*-views.tsx`, `scout.tsx`)
  até que o orquestrador (pai) sequencie os dois coordenadores. Editar os
  mesmos arquivos em paralelo é destrutivo (a sobrescrita das 05:00 prova).
- **Concluir apenas o que é seguro e aditivo:** evidências A01 (inventário,
  confronto, contraste), scripts novos (`aurora-shots.mjs`,
  `aurora-contrast.mjs`), fontes woff2 (arquivos novos, sem ligação ao CSS),
  reparo dos tokens, verificação da suíte.
- **Não parar os servidores do 2º coordenador** (4280/4281 — não são meus);
  meus servidores (4180/4181) serão parados ao fim deste relatório.

## 6. Recomendação ao orquestrador

1. Confirmar com o 2º coordenador o término da A08 e recolher o relatório
   dele (relatorio-a08.md + checkpoint) ANTES de retomar A01–A04.
2. Retomar A01–A04 como **rebase sobre a árvore pós-A05–A08** (o "antes"
   GENESIS não existe mais: GLBs, tokens, CSS e App.tsx já mudaram), com
   UMA única frente de edição por vez na mesma árvore.
3. Decidir com o Marcelo: tema claro (a A05 declinou; a A02-T04 o exigia) e
   o destino das fontes woff2 já baixadas (`apps/web/public/fonts/`,
   SHA em `a01/fontes-sha256.txt`).
4. Nenhum arquivo do original (`Birthub-Growth-Office-main/`) foi tocado por
   nenhum dos dois coordenadores (verificação pendente no checkpoint final).
