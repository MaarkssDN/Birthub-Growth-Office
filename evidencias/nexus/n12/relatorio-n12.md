# N12 — Relatório (E2E e gates NEXUS)

Data: 2026-12-06. Coordenador NEXUS. Status: **8/8 tarefas concluídas**.

## Jornada E2E (Playwright/Chromium headless)

Script: `evidencias/nexus/n12/pw-nexus.mjs` (padrão `pw-aurora.mjs`: Chromium do
cache local, `--no-sandbox`, UM login com senha só via env `BGO_TEST_PASSWORD`,
portas dev 4180/4181, loopback). Log: `pw-nexus.log`. Screenshots `n12-*.png`.

**Resultado: 21/21 checagens PASS** (duas execuções; a primeira com estado
limpo provou a jornada completa, a segunda provou idempotência — reimportação
com 0 persistidas, oportunidade reutilizada sem duplicação).

| Etapa | Evidência |
|---|---|
| O-03 portal sem alegações | sem "100% auditabilidade", sem "privacidade absoluta", sem "conformidade estrita lgpd"; sinaliza "em validação" |
| Login owner | OK |
| Hash routing / 404 | `#/approvals` abre a aba; hash desconhecido mostra 404 com botão "Voltar ao Dashboard" |
| O-02 Beacon | "bloqueado pela política" + badge "bloqueio esperado" após fluxo demo (não "erro") |
| CSV sintético → import | 3 novas, 0 duplicadas, 0 rejeitadas, Persistidas: 3 |
| Qualificação (revisão humana) | empresa "aprovada" (badge) |
| Oportunidade criada | `opp_mxbfkw34_0`, estágio `approved_target` |
| Missão (6 agentes) → rascunho | `pipeline-beacon-draft` presente |
| Fila de revisão → aprovação humana | item `draft.review` pendente → aprovado com motivo |
| Provedores (N09-T07) | xAI "bloqueado", mock "assistido", "não verificadas" |
| Mobile 390px | dashboard sem overflow (scrollWidth=390) |
| Erros de console/página | 0 pageerrors; 2 console-401 correlacionados 1:1 aos 401 de `/api/auth/me` pré-login (cheque de sessão fail-closed, esperado); nenhum erro HTTP inesperado |

Ajustes no script durante a N12 (não são defeitos de produto): CNPJ armazenado
sem máscara (`11222333000181`); detalhe do pipeline abre pelo botão
"Detalhes / Orquestrar" (a linha da tabela não tem onClick); badge de status
exibe o valor bruto `pending`; badge de revisão exibe "aprovada" (feminino).

## Defeito encontrado e corrigido (D-N12-01 — o achado da N12)

**Sintoma:** no smoke test do bundle de produção, o heartbeat do worker
alternava `processed: 0 → 3` e `uptimeSec: 40 → 135` entre leituras.

**Causa raiz:** o guarda do entrypoint do worker (`endsWith("index.cjs")`)
também casava o bundle da API (`apps/api/dist/index.cjs`). O import dinâmico
de `@bgo/worker` feito pela API (N10) disparava um **segundo consumidor
BullMQ dentro do processo da API**, com stores de memória próprios (resultados
de missão invisíveis para a API) e disputando a chave de heartbeat
`bgo:worker:heartbeat`. Evidência: `smoke-api.log` continha
`[bgo-worker] BullMQ ativo … heartbeat ligado` dentro do processo da API.

**Correção:** `isWorkerEntrypoint(entry)` exportada em
`apps/worker/src/index.ts` — o entrypoint só dispara quando `argv[1]` é o
caminho do worker (`worker/dist/index.cjs|js` ou `worker/src/index.ts`).
Regressão: `tests/nexus/nexus-n12.test.ts` (3 testes, incluindo o caso exato
do bug: bundle da API → false).

**Verificação pós-correção (smoke2):** API com 0 linhas `[bgo-worker]` no log;
2 jobs (noop + demo-flow) completados (failed 0, dlq 0); heartbeat estável
(processed=2, uptimeSec 35 → 40, único escritor). Logs: `smoke2-*.log`,
`smoke2-resumo.log`.

## Gates finais (pós-correção, logs brutos neste diretório)

| Gate | Resultado |
|---|---|
| `pnpm typecheck` | exit 0 (`typecheck-nexus.log`) |
| `pnpm lint` | exit 0, 0 erros (100 linhas "warning", igual ao baseline) (`lint-nexus.log`) |
| `pnpm test` (com `REDISMS_SYSTEM_BINARY`) | **42 arquivos, 209 testes, 209 passed, 0 failed** (`test-nexus-full.log`) |
| `pnpm build` | exit 0 (`build-nexus.log`) |
| Original 434/434 SHA-256 | OK (`original-434-check.log`) |

## Observações para a ASCENSION

- **O-N12-01:** o bundle da API ignora SIGTERM para encerramento (o handler
  só fecha a fila; foi preciso SIGKILL no smoke test). O worker encerra
  graciosamente com `process.exit(0)`. Alinhar o shutdown da API.
- **O-N12-02:** a primeira execução do E2E deixou o estado em memória
  "sujo" (empresa aprovada, oportunidade criada); o script tolera reexecução
  (caminhos idempotentes), mas para uma execução limpa é preciso reiniciar a
  API em modo memória.
- **O-N12-03:** o badge de status de aprovação exibe o valor bruto em inglês
  (`pending`) — cosmético; considerar traduzir na AURORA/ASCENSION.

## Evidências

- `pw-nexus.mjs`, `pw-nexus.log`, `n12-*.png`
- `test-baseline.log` (181 baseline), `test-nexus-full.log` (209 final)
- `typecheck-nexus.log`, `lint-nexus.log`, `build-nexus.log`,
  `build-worker-fix.log`, `build-api-fix.log`
- `smoke-worker.log`, `smoke-api.log` (antes da correção),
  `smoke2-worker.log`, `smoke2-api.log`, `smoke2-resumo.log` (depois)
- `original-434-check.log`
