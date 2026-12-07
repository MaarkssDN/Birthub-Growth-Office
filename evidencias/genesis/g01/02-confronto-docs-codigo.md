# G01-T03 — Confronto docs/onda-00 × código × testes (reconciliação GENESIS)

Fontes: `docs/onda-00/*.md` (10 docs), código atual (434 arquivos), testes (33 arquivos,
162 blocos), `docs/onda-11|12|13|14|15/`, `docs/roadmap-onda-16-30.md`, e as duas auditorias
de leitura recebidas como complemento (auditoria de código estática; auditoria de estado
ondas 13–15). Cada auditoria foi conferida pontualmente no código antes de ser incorporada
abaixo — nada aqui é aceito só por citação.

## Comprovações (alegação → evidência no código)

| Alegação (docs) | Veredito | Evidência |
|---|---|---|
| Auth local real com scrypt, TTL 12h, cookie httpOnly | COMPROVADO | `packages/commercial/src/auth.ts` (`hashPassword`/`verifyPassword` scrypt N=16384, `SESSION_TTL_MS` 12h); login em `apps/api/src/app.ts` |
| RBAC por rota (owner/operator/approver/auditor) | COMPROVADO | `apps/api/src/app.ts` (dev-header `x-bgo-user`/`x-bgo-role` + checagens por rota); `tests/rbac/granular.test.ts` |
| Policy engine bloqueia `channel.send` | COMPROVADO | `packages/agents/src/policy.ts`; `POST /api/policy/evaluate`; `tests/policies/policy.test.ts` |
| SSE real | COMPROVADO | `GET /api/events/stream` em `apps/api/src/app.ts:1131` |
| Catálogo 29 personas, 6 ativas | COMPROVADO | `packages/agents/src/catalog.ts` (lança erro se ≠29; MVP ids aegis/relay/scout/meridian/beacon/pledge); `assets/characters/manifest.json` (`total_personagens: 29`); teste `tests/unit/catalog.test.ts` |
| OfferClaim approved como pré-requisito | COMPROVADO | `packages/commercial/src/offer-catalog.ts` / `offer.ts` (8 claims, só `claim-name` approved na Onda 00); `tests/unit/offer-claims.test.ts` |
| Isolamento bgo_*, portas, loopback | COMPROVADO | `tests/isolation/isolation.test.ts` (5 testes); nenhum bind `0.0.0.0` em `apps/`/`packages/` |
| Persistência: `BGO_PERSISTENCE!=memory` tenta PrismaStore; sem `DATABASE_URL` sobe PGlite `./var/pglite`; em falha cai para memória com warning | COMPROVADO | `apps/api/src/index.ts:22-56` (try/catch com `console.warn` de queda para memória) |
| Web chama API real (proxy Vite → 127.0.0.1:4181), sem mock no cliente | COMPROVADO | `apps/web/src/api.ts`; `apps/web/vite.config.ts` |
| Worker: LocalQueue + PersistentQueue (BullMQ real só com Redis) | COMPROVADO | `apps/worker/src/queue.ts`, `persistent-queue.ts` |
| IA: router com 7 providers, mock default; real exige `BGO_AI_MODE=real` + `BGO_AI_ENABLED=1` + `BGO_AI_API_KEY` | COMPROVADO | `packages/ai/src/` (router); `.env.example` documenta as três condições |
| Onda 13: 140 testes alegados; matriz G170–G183 com 13 HOMOLOGADO + 1 BLOQUEADO (G172) | COMPROVADO (docs) | `docs/onda-13/11-matriz-gates.md` (G172 `BLOQUEADO POR CREDENCIAL (Honesto)`) |
| Claims Onda 13: 11 no inventário (9 approved, 2 pending_validation) | COMPROVADO (docs) | `docs/onda-13/03-inventario-claims.md` (pendentes: integração com cartórios; garantia de 80% em 30 dias) |
| Onda 15 em andamento (só `00-EXECUCAO.md`) | COMPROVADO | `docs/onda-15/` contém só `00-EXECUCAO.md`; portal público + `agentTask` para 5 agentes; embeddings/benchmark/métricas de host em backlog |

## Divergências e gaps (alegação ≠ código, ou alegação sem evidência)

1. **D-G01-01 — `/api/health` mente por desenho.** Retorna `mode:"mock"`, `simulated:true`
   FIXOS (`apps/api/src/app.ts:229-232`) mesmo com Postgres/provedor real. Corrigido na G02
   (health passa a refletir `persistence` real e modo de IA).
2. **D-G01-02 — Login impossível em modo memória.** `packages/commercial/src/store.ts:61-72`
   semeia `owner@bgo.local` com `passwordHash: "seed-no-real-auth"`, que `verifyPassword`
   rejeita (exige formato `scrypt$…`). Só o `PrismaStore` semeia hash scrypt real (de
   `BGO_ADMIN_PASSWORD` ou senha aleatória impressa no log). Corrigido na G02 (seed de dev
   com hash scrypt de senha de ambiente ou, sem ela, login em memória explicitamente
   desabilitado com erro honesto — ver decisão em `evidencias/genesis/g02/`).
3. **D-G01-03 — Senha em claro no repo (P0).** `scripts/test-live-api.mjs:5` contém e-mail e
   senha do owner em texto claro. Corrigido na G02 (variáveis de ambiente; senha NUNCA
   reproduzida nas evidências GENESIS).
4. **D-G01-04 — GAP CENTRAL: API nunca enfileira.** Missões rodam síncronas na rota via
   `runOpportunityMission`; o worker só processa `demo-flow`/`noop`. Confirmado em
   `apps/api/src/app.ts` (nenhum `enqueue` de missão) e `apps/worker/src/`. Não é corrigível
   com segurança dentro da GENESIS sem mudar semântica de execução — registrado como
   pendência para NEXUS (worker contínuo), com risco explícito.
5. **D-G01-05 — Rotas duplicadas.** `POST /api/approvals/:id/decision` (linha 513) e
   `/decide` (linha 538). Verificar se têm semântica distinta; se idênticas, unificar com
   alias documentado (G02).
6. **D-G01-06 — Parecer Onda 13 sem condicionamento formal.** Declara "homologação com
   êxito" (`docs/onda-13/12-parecer-final.md:5`) com o G172 bloqueado embutido, sem
   condicionar a homologação ao bloqueio. Governança: o bloqueio honesto é o comportamento
   correto, mas a homologação deveria ser "condicionada". Registrado para ASCENSION/auditoria;
   a GENESIS não reescreve pareceres de ondas passadas.
7. **D-G01-07 — Onda 14 sem matriz de gates nem parecer final.** `docs/onda-14/` tem 14 docs
   (01–14) mas nenhum consolida gates/parecer; o desbloqueio do G172 prometido não tem
   evidência; NENHUMA inferência com `simulated=false` demonstrada. Estado honesto da
   Onda 14: IMPLEMENTADO (multiprovedor especificado) / PENDENTE_DE_VALIDACAO (inferência real).
8. **D-G01-08 — Doc 09 (Onda 00) é resumo sem logs.** `docs/onda-00/09-EVIDENCIAS-DE-EXECUCAO.md`
   cita "9 arquivos, 50 testes, 50 passed" sem logs brutos anexos; não é reproduzível a
   partir do documento. A GENESIS adota o padrão oposto: logs brutos em `evidencias/`.
9. **D-G01-09 — G07 sem screenshot; G02 numa só máquina.** `docs/onda-00/07-MATRIZ-DE-TESTES-E-GATES.md`
   alega cobertura visual sem artefato; `docs/onda-00/02-ARQUITETURA-E-ADR.md` registra
   decisão de infra numa só máquina sem evidência de teste em segunda máquina. Aceitos como
   PENDENTE_DE_VALIDACAO, não como comprovados.
10. **D-G01-10 — Nome do banco diverge.** Docs citam `birthub_growth_office` e
    `birthub_growth_dev` em lugares distintos; o código usa slug `birthub-growth` e o nome
    efetivo vem da `DATABASE_URL`. Unificar na documentação de operação (G04).
11. **D-G01-11 — Custo "0,03 unidades" sem unidade.** Tarifação interna arbitrária
    (`costUnits`, `packages/commercial/src/cost-ledger.ts`); sem unidade explicada em docs.
    Registrado; não bloqueia operação (modo SIMULAÇÃO, custo zero real).
12. **D-G01-12 — `VITE_API_URL` e `BGO_MODE` sem uso.** Variáveis documentadas no
    `.env.example` sem consumo no código (grep). Limpeza documentada na G02 (ou remover do
    `.env.example` ou ligar ao comportamento real).
13. **D-G01-13 — `.env.example` mistura Docker e `C:\bgo`.** Seção Onda 04 descreve infra
    Windows provisionada numa máquina específica (PostgreSQL 17.12, Memurai) como se fosse
    padrão. Reorganizar na G04 (seções por ambiente, sem presumir a máquina).
14. **D-G01-14 — Checklist Onda 13 com 100% (9/9) apesar de 2 claims pendentes.** O score
    mede dimensões com ≥1 item aprovado, não claims. Não é erro aritmético, mas a métrica
    induz leitura errada; registrar o critério junto ao número (G02, relatório de segurança).
15. **D-G01-15 — Prisma: 29 models, 4 migrations, nenhuma das ondas 13/14/15.** Modelos novos
    dessas ondas (portal, agentTask, provedores) não têm migration. `prisma validate` não
    roda neste VM (CLI tenta baixar engines via Node fetch — ver G02); schema validado
    indiretamente pelo `prisma generate` bem-sucedido (G02).
16. **D-G01-16 — Playwright: relatórios `.md` resumidos (16/16), não HTML report com
    trace/vídeo; PNGs existem (97 em `docs/`).** Evidência visual parcial — aceita como tal,
    sem alegar E2E com trace.
17. **D-G01-17 — `prisma-safe-generate.mjs` é Windows-only; sem CI (`.github` ausente).**
    Confirmado. G02 adiciona caminho Linux/offline; G04 documenta CI como pendência (sem
    criar CI que não possa ser testada aqui).
18. **D-G01-18 — Office 3D: 6 GLBs procedurais com nós rígidos, não rig esquelético.**
    Confirmado em `apps/web/src/office/` + `apps/web/public/assets/characters/glb/`.
    Animação é por transformação de nós; documentar o limite para AURORA (não fingir rig).

## Estado por onda (reconciliação final G01)

| Onda | Estado honesto |
|---|---|
| 00–12 | IMPLEMENTADO (com as divergências D-G01-01/02/03/05 acima) |
| 13 | IMPLEMENTADO com G172 BLOQUEADO POR CREDENCIAL; parecer sem condicionamento formal (D-G01-06) |
| 14 | IMPLEMENTADO / PENDENTE_DE_VALIDACAO (multiprovedor sem inferência real demonstrada; sem matriz/parecer) |
| 15 | EM ANDAMENTO (só `00-EXECUCAO.md`; portal + agentTask; resto em backlog) |
| 16–30 | PLANEJADO (`docs/roadmap-onda-16-30.md`; 18 condicionado a credencial; 30 exige auditoria final independente) |
