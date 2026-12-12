# Onda 04 — harden, optimize, extract

Branch `claude/project-thread-6mod7k`. Ambiente: nuvem, sem navegador (download do Chromium bloqueado).
Verificação visual em navegador: **NÃO EXECUTADA**. As verificações abaixo são estruturais (jsdom + CSS do build).

## O que mudou

### harden
- **Telas sem estilo**: ICP Dinâmico, Oferta Comercial, Comunicação, Provedores IA e o portal de entrada usavam
  28 classes que não existiam em nenhuma folha de estilo (`header-row`, `list-group`, `pill`, `panel`, `btn-tiny`,
  `badge success/warning/muted`, `login-hint-item`…). Na prática essas telas apareciam sem layout.
  Nova folha `apps/web/src/styles/legacy-views.css`, com regras restritas aos contêineres das telas.
- **Variáveis CSS inexistentes** (`--border`, `--green`, `--accent`, `--panel`) trocadas por tokens reais.
  Varredura final: nenhuma `var(--x)` sem definição no CSS do build (exceto `--agent-color`, definida inline).
- **Cores fixas que quebravam o tema claro**: painel de Provedores IA com gradiente escuro fixo, banners e
  seleção com `rgba` fixo → tokens (`--surface-2`, `color-mix` com `--cyan`).
- **Formulários sem rótulo associado**: 32 campos encontrados na varredura das abas, mais os campos dos modais (filtros do Scout, Pipeline, Custos, tarifas, solicitação de
  supervisão, formulários de ICP, Oferta, Comunicação, Provedores IA). Os rótulos visíveis agora ficam ligados
  por `htmlFor`/`id`; filtros só com placeholder ganharam `aria-label`. `data-testid` preservados.
- **Teclado**: itens de lista de ICP e Comunicação eram `div` clicáveis. Agora têm `role="button"`, `tabIndex`,
  `aria-pressed`, Enter/Espaço e foco visível.
- **Modais** de ICP e Oferta ganharam `role="dialog"`, `aria-modal` e título associado; largura limitada à tela.
- **Grade de duas colunas** dessas telas passa para uma coluna abaixo de 860 px (antes era fixa em 2 colunas).
- **Estado REAL/SIMULADO**: quando a API não informa a flag, o selo mostra "NÃO INFORMADO" em vez de presumir
  "REAL" (regra do AGENTS.md: nunca mostrar simulado como real).
- **Navegação**: "Agentes (6)" e "Catálogo 29" eram números fixos no menu. Agora "Agentes ativos" e
  "Catálogo de personas"; a tela de agentes mostra "X de Y cadastrados" vindo da API.
  `scripts/pw-visual.mjs` atualizado para o novo rótulo.

### optimize
- `useAsync` descarta respostas antigas (guarda de sequência): trocar de aba ou filtro rápido não deixa uma
  resposta atrasada sobrescrever a atual.

### extract
- `components/ui/StateBadge.tsx` (`SimulationBadge`) substitui 6 cópias do selo REAL/SIMULADO em App, Scout e
  Provedores IA.
- Classe `primary` removida de botões (não existia; o `.btn` padrão já é o primário).

## Verificações

| Verificação | Resultado |
|---|---|
| `pnpm typecheck` | 0 (verde) |
| `pnpm lint` | 0 erros; web 53 avisos (linha de base 61) |
| `pnpm build` | 0 (aviso pré-existente de chunk > 500 kB do three) |
| `pnpm test` | 160/162. 2 falhas **PRÉ-EXISTENTES** (exigem PostgreSQL): onda11 G140/G141, onda12 G164 |
| Detector Impeccable | 2 achados `overused-font` (Inter, fonte da marca, mantida) — igual à Onda 03 |
| Varredura das 18 abas (jsdom, `harness/run-tabs.mjs`) | 0 campos sem rótulo; 0 códigos em títulos; 0 estados de erro. Escritório 3D pulado (WebGL) |
| 3 telas restauradas (`harness/run.mjs`) | 0 classes indefinidas, 0 campos sem rótulo |
| Fluxo de aprovação (`harness/run-approvals.mjs`) | contador 4→3, confirmação com ação/destino/efeito, justificativa digitada gravada |

Classes ainda sem regra própria em ICP/Oferta/Comunicação: `section`, `alert-card`, `active-icp-card`,
`selected`, `data-table`. São marcadores: o visual vem de estilo inline, de `.card` ou do estilo base de `table`.

## Não executado
- Navegador real (Chromium indisponível na nuvem): aparência, foco visível, tema claro/escuro, 390 px.
- Escritório 3D (WebGL) não roda em jsdom.
