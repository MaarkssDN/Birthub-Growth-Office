# GENESIS G02 — Execução governada e segurança (relatório)

Data: 2026-12-06. Logs brutos: `evidencias/genesis/g02/` (nesta cópia).

## T01 — Auth local, RBAC, policy engine

- Auth real: scrypt N=16384 (`packages/commercial/src/auth.ts`), sessão 12h, cookie
  `httpOnly` + `sameSite=lax`. Rate limit de login: 5 tentativas / 5 min por IP.
- RBAC: papéis owner/operator/approver/auditor; rotas exigem sessão ou dev-header
  (`BGO_DEV_AUTH=1` apenas). Testes: `tests/rbac/granular.test.ts`,
  `tests/api/api.test.ts` (401 sem sessão; dev-header não autentica com devAuth=false).
- Policy engine (`packages/agents/src/policy.ts`, `POST /api/policy/evaluate`):
  L4 sempre bloqueado (payment/contract/mass_send/infra/tenant/policy-modify),
  auto-aprovação negada, agente inativo negado, cross-tenant negado. Testes:
  `tests/policies/policy.test.ts` (negativos, incluindo channel.send negado mesmo
  com aprovação + opt-in).

## T02 — Prisma Client (causa raiz da baseline) — CORRIGIDO

- Baseline: typecheck exit 1, test 4 arquivos falhando, build exit 1 — tudo por
  `@prisma/client` nunca gerado.
- Tentativas registradas (com evidência):
  1. `pnpm install` (postinstall @prisma/engines): ECONNRESET ao baixar binários.
  2. `prisma --version` / `prisma generate --no-engine`: o CLI do Prisma aborta o
     TLS para `binaries.prisma.sh` (fetch do Node através do proxy de egresso;
     `Error: aborted`, ECONNRESET com retries) — ver `prisma-generate.log`.
  3. `prisma validate`: mesmo bloqueio (CLI tenta baixar engines via fetch do Node).
- Correção (sem fabricar client, sem baixar pisos): os 3 engines foram baixados
  com `curl` (que alcança o CDN) e conferidos por SHA-256 contra os `.sha256`
  publicados (`prisma-engines-sha256.txt`):
  - `schema-engine.gz` 6c1dfdfe34538487b088fd21b3152147e1bd3c9d0c00b4fc6ecae40ceba83d8a
  - `libquery_engine.so.node.gz` d380872cc8a17310c6ebb249dc000f4fcbfbbd51ddc36beb57b1ed0c54c6d610
  - `query-engine.gz` e851228727f44acea23121e61c999c9be3489dbdf119a6e4d5847c2effc332b9
  - Commit c2990dca591cba766e3b7ef5d9e8a84796e47ab7, plataforma debian-openssl-3.0.x.
- `prisma generate` com `PRISMA_SCHEMA_ENGINE_BINARY` + `PRISMA_QUERY_ENGINE_LIBRARY`
  → exit 0, Prisma Client 6.19.3 gerado (log `prisma-generate.log`); `PrismaClient`
  instancia e desconecta OK (smoke via node).
- Reprodutibilidade: `scripts/prisma-generate-offline.mjs` (curl + SHA + generate)
  e script `pnpm db:generate:offline` (package.json). Cache offline dos engines em
  `~/workspace/Birthub-Growth-Office/prisma-engines-linux/` (fora da cópia; os
  binários NÃO entram no pacote final — no Windows o `prisma generate` normal baixa
  os engines Windows do mesmo CDN).
- Resultado: typecheck exit 0, lint exit 0, build exit 0 (ver `*-final.log`).
- `prisma validate` segue BLOQUEADO neste VM (mesma causa do CLI); o schema foi
  validado indiretamente pelo `generate` (que o parseia com o schema-engine) e
  pelo `migrate deploy` contra PGlite (G03-T04).

## T03 — channel.send bloqueado, L4 proibido, auto-aprovação negada, preflight/fail-closed

- `channel.send` bloqueado pelo policy engine no backend em todos os canais exceto
  `internal_note`; UI nunca é autoridade (confirmado em código + testes de política).
- L4 proibido estruturalmente (policy.ts, alwaysBlocked); auto-aprovação negada
  (regra explícita + teste).
- Preflight/fail-closed equivalentes: login sem sessão → 401; papel insuficiente →
  403; rejeição sem motivo → 400; decisão de aprovação inexistente → 409;
  persistência Postgres indisponível → queda para memória COM warning + modo
  memória declarado no health (não silencioso).
- GAP CENTRAL (não corrigido na GENESIS — exige mudança de semântica de execução,
  vai para NEXUS): a API nunca enfileira missões; `runOpportunityMission` roda
  síncrono na rota; o worker só processa `demo-flow`/`noop`.

## T04 — Isolamento, loopback, portas

- `tests/isolation/isolation.test.ts` (5 testes) passando; nenhum bind `0.0.0.0`;
  API 127.0.0.1:4181, web 127.0.0.1:4180 (proxy Vite → 127.0.0.1:4181, agora com
  `VITE_API_URL` validada como loopback), PGlite 127.0.0.1:5437, Redis 127.0.0.1:6387.
- `VITE_API_URL` e `BGO_MODE` não eram lidas: `BGO_MODE` removida do `.env.example`;
  `VITE_API_URL` agora alimenta o proxy de dev com validação de loopback
  (`apps/web/vite.config.ts`).

## T05 — SSE / outbox / audit append-only / redactPII

- SSE real (`GET /api/events/stream`, hello agora honesto — G02); outbox com eventos
  versionados (`packages/contracts`); audit append-only via `packages/observability`
  (`recordAudit` + `appendAudit`); `redactPII` aplicado em `packages/observability/src/audit.ts`
  e `bus.ts` (payloads de eventos passam por redact antes de persistir/publicar).
- Verificação: testes `tests/unit/events.test.ts`, `tests/unit/outbox-publisher.test.ts`
  passando na suíte final.

## T06 — Modo SIMULAÇÃO honesto

- Selo `SIMULAÇÃO` na UI (App.tsx, OfficeView.tsx, `sim-badge` MODO SIMULAÇÃO);
  eventos com `simulated:true`; `GET /api/health` CORRIGIDO — antes retornava
  `mode:"mock"`/`simulated:true` fixos mesmo com Postgres/provedor real; agora
  `mode` reflete a persistência (`postgres`|`mock`), `aiMode` o modo do gateway e
  `simulated = aiMode !== "real"`. Em dev padrão (memória + IA simulada) o retorno
  continua `{mode:"mock", simulated:true}` (teste `tests/api/api.test.ts` mantido).
- SSE hello com os mesmos campos honestos.

## T07 — Catálogo 29 e OfferClaim

- Catálogo canônico: 29 personas, IDs únicos, 6 ativas (aegis, relay, scout, meridian,
  beacon, pledge); `loadCatalog()` lança erro se ≠ 29 (`packages/agents/src/catalog.ts`).
- OfferClaim: só `approved` pode ir para rascunhos do Beacon
  (`packages/commercial/src/offer.ts`, 8 claims, só `claim-name` approved na Onda 00;
  `approvedClaimIds()`/`isClaimApproved()`); testes `tests/unit/offer-claims.test.ts`.
- Nota de governança (auditoria de estado): o checklist Onda 13 (100%, 9/9) mede
  dimensões com ≥1 item aprovado, não claims — as 2 claims pendentes (cartórios;
  garantia de 80% em 30 dias) continuam bloqueadas para uso. O critério deve ser
  exibido junto ao número (não alterado aqui; registrado para ASCENSION).

## T08 — Testes adversariais e correções de segurança aplicadas (P0/P1)

### P0 — Senha em claro no repo (RESOLVIDO)
- `scripts/test-live-api.mjs` continha e-mail + senha do owner em texto claro.
  A varredura completa encontrou o MESMO valor como fallback em 8 scripts
  Playwright (`pw-glb`, `pw-mobile`, `pw-office`, `pw-visual`, `pw-onda11..14`)
  e citado em `docs/onda-04/01-RELATORIO-CONTINUIDADE.md`.
- Correção: todos os scripts agora exigem a senha por variável de ambiente
  (`BGO_TEST_PASSWORD` / `BGO_ADMIN_PASSWORD`) e falham imediatamente sem ela;
  o doc histórico teve o valor redigido com nota explícita. Verificação:
  `grep -rn "bgo-dev-local-2026" --exclude-dir=node_modules .` → zero ocorrências
  (a senha NÃO é reproduzida em nenhum documento GENESIS).
- **Rotação obrigatória**: como a senha circulou em claro no repo, ela deve ser
  considerada comprometida — trocar `BGO_ADMIN_PASSWORD` / `BGO_SEED_OWNER_PASSWORD`
  em qualquer ambiente onde tenha sido usada.

### P1 — Senha inicial impressa em log (RESOLVIDO)
- `packages/db/src/store.ts:92` imprimia a senha gerada no console. Agora a senha
  aleatória é gravada em arquivo 0600 (`var/bgo-admin-initial-password.txt` ou
  `BGO_ADMIN_PASSWORD_FILE`); o log informa só o caminho. `var/` está no `.gitignore`.

### P1 — Login impossível em modo memória (RESOLVIDO)
- Seed usava `"seed-no-real-auth"` (rejeitado por `verifyPassword`). Agora
  `BGO_SEED_OWNER_PASSWORD` gera hash scrypt real no seed (`hashPasswordSync`,
  `packages/commercial/src/auth.ts`); sem ela, login falha 401 (fail-closed, sem
  senha padrão). Teste novo: `tests/unit/memory-login.test.ts` (2 testes).
  A API registra a orientação no boot em modo memória (`apps/api/src/index.ts`).

### P2 — Rotas duplicadas (RESOLVIDO)
- `POST /api/approvals/:id/decision` e `/decide` eram handlers idênticos. Handler
  único extraído; `/decide` mantido como alias documentado (usado por onda12).

### P2 — Testes Postgres sem banco (RESOLVIDO)
- G140/G141 (onda11) e G164 (onda12) falhavam por falta de `DATABASE_URL`.
  Helper `tests/helpers/pglite-test-db.ts` sobe PGlite efêmero + 4 migrations
  (mesmo padrão de `persistent.test.ts`), portas dedicadas 5443/5444, com limpeza
  do dataDir no stop (evita ENOSPC em /tmp — ver abaixo).

### P2 — Redis para testes (RESOLVIDO neste VM)
- `redis-memory-server` baixa/compila o Redis via fetch do Node (mesmo bloqueio do
  Prisma). Redis 7.4.0 baixado via curl (`download.redis.io`, SHA-256
  57b47c2c6682636d697dbf5d66d8d495b4e653afc9cd32b7adf9da3e433b8aaf) e compilado
  localmente (gcc/make; MAKE_EXIT=0; smoke PONG). Binário em
  `~/workspace/Birthub-Growth-Office/redis-linux/redis-server`; testes rodam com
  `REDISMS_SYSTEM_BINARY=<binário>` (variável oficial do pacote; sem mudança de
  código). No Windows usa-se Memurai (Onda 04), sem mudança.

### Incidente de ambiente — ENOSPC em /tmp (RESOLVIDO)
- A primeira suíte final falhou com `ENOSPC: no space left on device` em 23
  arquivos: /tmp é tmpfs de 512 MB e acumulava dataDirs PGlite (~28 MB cada) de
  smokes e execuções anteriores. Limpeza feita; helper passa a remover o dataDir
  no stop. Lição registrada: testes com PGlite DEVEM limpar o dataDir efêmero.

## Resultados da suíte (pós-G02) — finais, logs em `evidencias/genesis/g02/*-final.log`

| Métrica | Baseline | Pós-G02 (final) |
|---|---|---|
| typecheck | exit 1 (só packages/db) | **exit 0** |
| lint | exit 0 (94 warnings) | **exit 0** (94 warnings, mesmos da baseline) |
| build | exit 1 | **exit 0** |
| testes | 143 passed, 5 skipped (148); 4 arquivos falhando | **164 passed, 0 failed, 0 skipped (164); 34 arquivos** |
| testes novos | — | `tests/unit/memory-login.test.ts` (2 testes) |

Evolução: 143 → 164 passed. Os 4 arquivos que falhavam na baseline agora passam
(onda11 G140/G141 e onda12 G164 via fixture PGlite; bullmq + persistent via
`REDISMS_SYSTEM_BINARY` com Redis 7.4.0 compilado localmente). Zero skips.

## Riscos residuais (explícitos)

- R-G02-01: Prisma engines e Redis precisam de download do CDN no Windows do
  Marcelo; se a rede dele bloquear, usar `db:generate:offline` (Linux) / baixar
  manualmente os engines Windows e `REDISMS_SYSTEM_BINARY` (documentado no runbook G04).
- R-G02-02: senha em claro circulou no repo — rotação obrigatória (P0 acima).
- R-G02-03: GAP CENTRAL do worker (missões síncronas na rota) — NEXUS.
- R-G02-04: G172 (inferência real) segue BLOQUEADO POR CREDENCIAL; nenhuma
  inferência com `simulated=false` demonstrada até a Onda 14.
- R-G02-05: `prisma validate` e `prisma migrate deploy` via CLI dependem do
  schema-engine; validados por `generate` + deploy contra PGlite (G03-T04).
- R-G02-06: sem CI (`.github` ausente) — pendência para ASCENSION (não criada aqui
  porque não pode ser testada neste VM).
