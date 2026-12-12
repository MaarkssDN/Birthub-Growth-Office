# Restauração das telas do Hub — Prontidão, Ficha Consolidada e Métricas do Piloto

Data: 2026-12-12 · Branch: `claude/project-thread-6mod7k`

## Problema (registrado na Onda 01, achado F1)

`apps/web/src/onda13-views.tsx` usava cerca de 223 classes Tailwind (`bg-slate-900`, `grid-cols-*`,
`space-y-6`…), mas o app não tem Tailwind instalado. As três telas renderizavam sem layout.
Além disso: a Ficha Consolidada ficava carregando para sempre quando não havia oportunidades, erros
iam só para o console, o selo "Consentimento Expresso LGPD" era fixo (não lia `consentGiven`) e a
rejeição podia seguir sem justificativa escrita.

## O que mudou

- `onda13-views.tsx` reescrito com classes semânticas `ov-*` em `styles/operations-views.css`, só com
  tokens de `official-identity.css`. Sem Tailwind, sem emoji como ícone, sem `any`.
- Estados de carregando, erro (com "Tentar novamente") e vazio usam `components/feedback/OperationalState`.
- Códigos internos (Onda 13, G171, G176–G178, G180) saíram dos títulos e ficam no bloco
  "Rastreabilidade" de cada tela.
- Estados em português (Aprovado, Aguardando validação, Homologado, etapas do pipeline…).
- Ficha: seletor com rótulo, selo de consentimento lido da API, decisão com confirmação mostrando
  ação, destino e efeito esperado, e justificativa escrita obrigatória (sem motivo automático).
- Métricas: funil do piloto em oito passos e distribuição por etapa com barras proporcionais.
- Novos tokens de tinta de estado por tema (`--brand-ink`, `--ok-ink`, `--warn-ink`, `--danger-ink`,
  `--info-ink`), com contraste ≥ 4.5:1 nos dois temas (`/tmp/bgo-logs/contrast-ink.txt`; pior caso
  5.1:1, no tema claro, depois de escurecer o verde para `#166534`).

## Verificação

| Verificação | Resultado |
|---|---|
| `pnpm lint` | exit 0 (0 erros; avisos caíram de 91 para 83) |
| `pnpm typecheck` | exit 0 |
| `pnpm build` | exit 0 |
| `pnpm test` | 160/162; as 2 falhas são as PRÉ-EXISTENTES que exigem PostgreSQL (onda11 G140/G141, onda12 G164) |
| `impeccable detect` nos arquivos alterados | 2 achados, ambos "overused-font Inter" em `official-identity.css` (compromisso de marca, mantido). Os 2 achados de paleta de IA em onda13 sumiram. |
| Render das 3 telas em jsdom com dados reais da API local (memória, dados sintéticos) | VERIFICADO: títulos, painéis e botões esperados; 0 classes sem CSS no bundle; 0 campos sem rótulo; nenhum código interno nos rótulos principais (`restauracao-verificacao-dados.json`) |
| API fora do ar | VERIFICADO: as 3 telas mostram o estado de erro com "Tentar novamente" (`restauracao-verificacao-erro.json`) |
| Nenhuma oportunidade | VERIFICADO: a Ficha mostra o estado vazio em vez de carregar para sempre (`restauracao-verificacao-vazio.json`) |
| Verificação visual no navegador (layout, temas claro/escuro, responsivo, foco) | NÃO EXECUTADO: a nuvem não tem navegador (download do Chromium bloqueado). Precisa ser feita no PC do Marcelo. |

## Observação para decisão

Na API local, a ficha da oportunidade criada a partir de um lead com consentimento chegou com
`subject.consentGiven: false` (a oportunidade aponta para a empresa, não para o lead). A tela antiga
mostrava "Consentimento Expresso LGPD" fixo; a nova mostra o que a API diz. Corrigir o vínculo é
mudança de backend, fora do escopo deste redesenho.
