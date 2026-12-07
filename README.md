# Birthub Growth Office

Operação comercial independente **"Comercial Enlouquecidamente"** que venderá o
**Birthub 360°** por meio de agentes especializados — com autonomia
supervisionada, trilha auditável e escritório virtual 3D.

> **Modo simulação por padrão.** Nenhum e-mail, WhatsApp, convite, proposta ou
> cobrança real é enviado. A UI exibe o selo `SIMULAÇÃO` e os eventos carregam
> `simulated: true`. Inferência real (G172) exige credencial externa autorizada
> e está **BLOQUEADA** por padrão — ver `RELATORIO-TECNICO-FINAL.md`.

## Estado do projeto (2026-12-06)

| Missão | Ondas | Status |
|---|---|---|
| GENESIS | G01–G04 | CONCLUÍDA — preservação, segurança, persistência, Windows (scripts) |
| AURORA | A05–A08 | CONCLUÍDA — design system, escritório 3D, acessibilidade, testes visuais |
| NEXUS | N09–N12 | CONCLUÍDA — worker contínuo (BullMQ), integração autorizada, E2E |
| ASCENSION | S13–S16 | CONCLUÍDA — auditoria interna, extração limpa, E2E final, entrega |

Gates finais: typecheck exit 0 · lint exit 0 (0 errors) · **215/215 testes** ·
build exit 0 · regressão visual **23/23** · E2E **21/21**.
Relatório completo: **`RELATORIO-TECNICO-FINAL.md`** (raiz deste projeto).

**Não homologado:** Windows real (B2), auditoria independente (G4) e
aprovação humana G7 — todos pendentes do Marcelo. Nada neste pacote substitui
qualquer um deles.

## Stack

pnpm 12.18.0 · TypeScript strict · React+Vite · Fastify · Zod · Vitest ·
Prisma 6.19.3 + PGlite (Postgres embutido, `127.0.0.1:5437`) · Redis/BullMQ
(`127.0.0.1:6387`) · Node.js >= 20. Tudo em loopback (`127.0.0.1`); sem
Docker, sem serviços pagos, R$ 0,00.

## Estrutura

```
apps/web        dashboard, leads, missões, aprovações, catálogo 29, timeline, escritório 3D
apps/api        Fastify :4181 — REST, auth local (scrypt), RBAC, policy engine, SSE
apps/worker     worker BullMQ — demo-flow, opportunity-mission, scout-import, agent-task
packages/contracts    schemas Zod, eventos versionados, estados
packages/agents       catálogo 29 (6 ativos), policy matrix, tetos de autonomia
packages/commercial   offer claims, ICP, rubrica, lead machine, aprovações, stores
packages/ai           gateway de IA (mock determinístico; real só com 3 variáveis)
packages/observability outbox, audit trail append-only, métricas
packages/ui           tokens de design e helpers de UI
packages/db           PrismaStore + PGlite (servidor e migrations)
prisma/         schema + 4 migrations SQL versionadas
infra/compose/  Postgres 17 + Redis (referência; Docker não usado nesta entrega)
scripts/        bgo-*.sh (Linux) e bgo-*.ps1 (Windows) — setup/start/stop/status/backup
docs/           docs oficiais por onda (onda-00 a onda-04 + infra nativa Windows)
references/     pacote-fonte original (documento mestre, catálogo, gates)
tests/          unit, policies, api, rbac, queue, worker, e2e-mock, isolation, nexus, ascension
evidencias/     logs brutos, screenshots e relatórios de GENESIS, AURORA, NEXUS e ASCENSION
```

## Instalação e operação (Linux)

```bash
pnpm install --ignore-scripts   # o postinstall do Prisma baixa engines do CDN;
                                  # se falhar, o generate offline abaixo resolve
BGO_PRISMA_ENGINES_DIR=<cache-de-engines> pnpm db:generate:offline
pnpm build
pnpm db:migrate:pglite          # aplica as 4 migrations ao PGlite em var/pglite
```

Subir produção local (API + Web + Worker):

```bash
cp .env.example .env            # EDITE as senhas: BGO_ADMIN_PASSWORD e BGO_SEED_OWNER_PASSWORD
BGO_REDIS_EMBEDDED=1 sh scripts/bgo-start.sh --worker
# API pronta em http://127.0.0.1:4181/api/health · Web em http://127.0.0.1:4180
sh scripts/bgo-status.sh
sh scripts/bgo-stop.sh --worker
```

Desenvolvimento:

```bash
pnpm dev:api                    # http://127.0.0.1:4181 (modo mock/memória com BGO_PERSISTENCE=memory)
pnpm dev:web                    # http://127.0.0.1:4180
pnpm test                       # suíte completa (exige REDISMS_SYSTEM_BINARY p/ os testes BullMQ;
                                # ver evidencias/aurora/a08/test-infra-retry2.log)
```

Login local (seed): `owner@bgo.local` / senha definida em `.env`
(ver `.env.example`). Sem `BGO_SEED_OWNER_PASSWORD`, o login em memória
fica desabilitado (fail-closed, sem senha padrão).

> **Armadilha (ABS07-T07) — CORRIGIDA na ABS08-T01:** sem
> `BGO_ADMIN_PASSWORD` definida, o seed gera uma senha aleatória e a grava
> em `var/bgo-admin-initial-password.txt` (0600) — mas o mesmo seed rodava
> em testes que levantam bancos PGlite efêmeros, e cada um deles reescrevia
> esse arquivo com uma senha válida só no banco efêmero dele. Depois de
> rodar a suíte, o arquivo podia não corresponder mais ao banco dev e o
> login passava a dar 401 (verificado em 2026-12-06). Desde a ABS08-T01 o
> seed NÃO grava o arquivo em runtime de teste (`VITEST=true` ou
> `NODE_ENV=test`); a senha do owner sobrevive à suíte (provado por
> `tests/unit/abs08-seed-password-file.test.ts`, 2 testes). A exceção é
> `BGO_ADMIN_PASSWORD_FILE` explícito (intenção do operador prevalece). Se
> o login falhar por outro motivo, rode
> `bash scripts/abs07-reset-owner-password.sh` (redefine a senha do
> owner/approver no banco dev e regrava o arquivo; a senha nunca é
> impressa). Definir `BGO_ADMIN_PASSWORD` no `.env` evita o problema.

## Instalação e operação (Windows)

Ver **`evidencias/ascension/s14/checklist-windows.md`** — roteiro passo a
passo (ainda NÃO executado em Windows real; B2 pendente):

```powershell
powershell -ExecutionPolicy Bypass -File scripts\bgo-setup.ps1
# edite o .env (BGO_ADMIN_PASSWORD), depois:
powershell -ExecutionPolicy Bypass -File scripts\bgo-start.ps1 -Worker
powershell -ExecutionPolicy Bypass -File scripts\bgo-status.ps1
powershell -ExecutionPolicy Bypass -File scripts\bgo-stop.ps1 -Worker
```

**Prisma Client no Windows:** o `pnpm db:generate` normal baixa os engines
Windows do CDN (`binaries.prisma.sh`) — é o caminho oficial lá. O script
`scripts/prisma-generate-offline.mjs` é SÓ para Linux sem acesso do Node ao
CDN e aborta no Windows com instrução. Sem acesso ao CDN, o `generate`
falha — libere `binaries.prisma.sh` ou providencie o cache de engines.

## Regras invioláveis (resumo de `AGENTS.md`)

Isolamento `bgo_*`, portas 4180/4181/5437/6387, bind `127.0.0.1` · sem envios
externos reais · só dados sintéticos, sem PII real · OfferClaim `approved`
como pré-requisito · eventos versionados + auditoria append-only ·
autonomia L4 PROIBIDA · honestidade de estado
(IMPLEMENTADO/SIMULADO/PLANEJADO/BLOQUEADO/PENDENTE_DE_VALIDACAO) · catálogo
canônico de exatamente 29 personas (6 ativas) · TypeScript strict · sem
push/deploy automático · sem autoaprovação (executor não audita o próprio
trabalho).

## Fluxo demonstrativo (E2E)

`POST /api/demo/run` cria um lead sintético e executa:
criação → triagem Meridian → missão Aegis → dispatch Relay → dossiê Scout →
qualificação Meridian → rascunho Beacon → lembrete Pledge →
`ApprovalRequest` pendente → decisão humana → auditoria.

## Documentação

- `RELATORIO-TECNICO-FINAL.md` — status por missão/onda, testes reais,
  bloqueios, pendências e G7.
- `docs/onda-00/00-ESCOPO-E-DECISOES.md` e `docs/onda-00/09-EVIDENCIAS-DE-EXECUCAO.md`
  (gates G00–G09).
- `docs/onda-04/00-INFRA-NATIVA.md` — Postgres/Redis nativos no Windows.
- `evidencias/ascension/checkpoint-ascension.md` — checkpoint da missão final.
