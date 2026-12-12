# Onda 05 — polish, document

Branch `claude/project-thread-6mod7k`. Nuvem sem navegador: verificação visual **NÃO EXECUTADA**.

## polish
- **Títulos que explicam o trabalho**, em frase normal e sem jargão nem nome de empresa fixo:
  - "ICP Comercial Dinâmico & Versionado" → "Perfil de cliente ideal (ICP), com versões"
  - "Central de Comunicação Supervisionada & Sandbox" → "Comunicação supervisionada, sem envio real"
  - "Governança da Oferta Comercial (Birthub 360°)" → "Oferta comercial e alegações com evidência"
  - "Pipeline Comercial Integrado — Do Scout ao Follow-up" → "Pipeline comercial, da empresa encontrada ao acompanhamento"
  - "Custos de IA e Orçamento Operacional" → "Custos de IA e orçamento"
  - "Central de Provedores de IA Real — Prioridade Gratuita" → "Provedores de IA, com prioridade para os gratuitos"
  - "Catálogo canônico — 29 personagens" → "Catálogo de personas: N cadastradas" (N vem da API)
  - Menu "Timeline" → "Trilha auditável" (mesmo nome do título da tela).
  - Rótulos do menu usados por `scripts/pw-onda12.mjs` e `pw-onda14.mjs` foram mantidos.
- **Descrições do menu** sem jargão (ledger, claims, runs, outbound, gates, dossiê 360°). A da trilha descreve
  só o que a tela mostra hoje (quem agiu, ação, entidade, resultado); a justificativa da decisão está na
  Central de Aprovações, não na trilha.
- **Trilha auditável** agora usa `OperationalStateContainer` (carregando, erro com tentar de novo, vazio) e
  os botões Eventos/Auditoria têm `aria-pressed`; o estado ativo usa `--brand-ink` (legível no tema claro).
- **Foco visível de reserva** para links, `summary`, `[role=button]` e `[tabindex]` sem anel próprio.
- **Cartão de agente** sem a listra lateral de 4 px (todos os agentes usavam a mesma cor, então não informava
  nada); a borda inteira ganha um tom da cor do agente.
- **Escala**: tamanhos e cantos inline de ICP/Oferta/Comunicação/Provedores normalizados para o ramo
  documentado (12/13px; cantos de 8px); `h3` sem tamanho sobrescrito.

## document
- `DESIGN.md` na raiz, no formato do Impeccable (frontmatter com tokens + seções canônicas), extraído do CSS real.
  A "Creative North Star" (*A sala de controle do supervisor*) é **proposta**, a confirmar com o dono do produto.
- Detector Impeccable passou a comparar o código com o DESIGN.md: 139 achados consultivos na primeira leitura
  → 55 depois de documentar os degraus reais e normalizar os avulsos. Restam: 27 cores literais (tintas rgba
  e cores do 3D), 25 tamanhos de fonte quase iguais (9 a 15px, rem do portal), 2 `overused-font` (Inter, mantida).

## Verificações

| Verificação | Resultado |
|---|---|
| `pnpm typecheck` / `pnpm lint` / `pnpm build` | 0 / 0 erros (web 53 avisos) / 0 |
| `pnpm test` | 160/162; 2 falhas **PRÉ-EXISTENTES** (PostgreSQL): onda11 G140/G141, onda12 G164 |
| Varredura das 18 abas (jsdom) | 0 campos sem rótulo, 0 códigos em títulos, 0 estados de erro |
| Fluxo de aprovação (jsdom + API em memória) | contador 4→3, justificativa digitada gravada, confirmar desabilitado sem texto |
| Contraste do botão primário | #03141F sobre #0099FF = 6,23:1 (pior ponto do gradiente) |

## Não executado
- Navegador real: aparência, tema claro/escuro, 390 px, foco na tela.
- Consolidação total da escala de tipos (pede verificação visual).
