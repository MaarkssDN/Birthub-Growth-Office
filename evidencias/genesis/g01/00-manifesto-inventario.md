# GENESIS G01 — Inventário e preservação (Birthub Growth Office)

Data: 2026-12-06. Executor: coordenador GENESIS (subagente). Cópia de trabalho:
`~/workspace/Birthub-Growth-Office/Birthub-Growth-Office-evoluido/` — o original
NUNCA foi modificado (ver T01).

## T01 — Validação do zip de origem e do original

| Item | Valor |
|---|---|
| Zip de origem | `~/workspace/user/files/Birthub-Growth-Office-main_3_sl8e.zip` |
| SHA-256 REAL (medido) | `02ac2f12aee76798e79251a491cef6f30fc86d0ec0287f0cc8e60ed8c9e7dfac` |
| SHA-256 citado no briefing | `901abb6e…` (valor divergente, incompleto) |
| Divergência | **CONFIRMADA e registrada**: o valor `901abb6e…` do briefing NÃO corresponde ao zip. O zip está íntegro: `unzip -t` → "No errors detected", 513 entradas, 20.239.942 bytes. A divergência é do briefing, não do arquivo. |
| Original extraído | `~/workspace/Birthub-Growth-Office/Birthub-Growth-Office-main/` — 434 arquivos, 21 MB |
| Manifesto de hashes do original | `evidencias/genesis/g01/manifesto-original-sha256.txt` (434 linhas SHA-256, gerado nesta onda) |
| Diff original × evoluido (excl. node_modules, evidencias) | **Idênticos, exceto** `packages/contracts/dist/` (artefato de build gerado na cópia; nenhum fonte alterado antes da GENESIS). Nenhum arquivo do original foi apagado, movido ou editado. |

## T02 — Catálogo (contagens medidas, não alegadas)

- Arquivos na cópia (excl. node_modules): 472 (434 originais + `packages/contracts/dist` + evidências GENESIS criadas nesta onda).
- Por extensão (excl. node_modules): 163 .md, 104 .ts, 98 .png, 26 .json, 12 .mjs, 10 .tsx, 6 .glb, 4 .sql, 3 .txt, 3 .mts, 2 .yaml, 2 .log, 2 .html, 1 .yml, 1 .toml.
- Testes: 33 arquivos, 162 blocos `it`/`test` (contagem por grep; baseline executada: 148 testes — 143 passed, 5 skipped).
- Rotas API (`apps/api/src/app.ts`, 2.078 linhas): **74 rotas** (GET/POST; sem PUT/PATCH/DELETE).
- Prisma: schema com **29 models**, 4 migrations (649 linhas SQL): `20250101000000_init_onda01` (363), `20261113000000_onda10_scout_costs` (112), `20261113183000_onda11_commercial_pipeline` (50), `20261114000000_onda12_icp_communication_sandbox` (124). **NENHUMA migration das ondas 13/14/15.**
- Docs: `docs/onda-00/` (10 docs oficiais) + `docs/onda-01/` … `docs/onda-15/` + `docs/roadmap-onda-16-30.md`; `references/onda-00/` (8 arquivos-fonte).
- Dependências (lockfile): pnpm 12.18.0, Node ≥20 (VM: v24.22.1, npm 10.9.4), Prisma/@prisma/client 6.19.3, TypeScript 5.9.3, Vitest 3.0.5, Fastify 5.12.8, React 18.3.1.
- Scripts: `scripts/` com 12 .mjs + `install-ollama.ps1` (único .ps1); `prisma-safe-generate.mjs` é Windows-only por desenho (usa `powershell.exe`/`Win32_Process`).
- Sem CI: `.github/` ausente (confirmado). Sem `var/`, sem backups, sem `.env` real, sem `.bak`/`.sqlite` na cópia.

## T03 — Confronto docs/onda-00 × código × testes (ver `02-confronto-docs-codigo.md`)

Resumo: a maior parte das alegações da Onda 00 confere no código (auth scrypt, RBAC,
policy engine, SSE, catálogo 29/6, OfferClaim approved como pré-requisito, isolamento).
Divergências materiais registradas em `02-confronto-docs-codigo.md`, incluindo as duas
auditorias recebidas como complemento (código — 434 arquivos; estado — ondas 13–15):
- G172 (inferência real) bloqueado por credencial; parecer da Onda 13 declara homologação
  "com êxito" sem condicionamento formal do bloqueio.
- Onda 14 sem matriz de gates nem parecer final consolidados; nenhuma inferência com
  `simulated=false` demonstrada; desbloqueio do G172 prometido sem evidência.
- `/api/health` retorna `mode:"mock"`, `simulated:true` FIXOS (confirmado no código, linhas 229–232).
- Login impossível em modo memória (seed `seed-no-real-auth`, `packages/commercial/src/store.ts:64,71`).
- Senha em claro em `scripts/test-live-api.mjs` (P0 — tratado na G02).
- API nunca enfileira missões; worker só processa `demo-flow`/`noop` (GAP central).
- Rotas duplicadas `POST /api/approvals/:id/decision` e `/decide` (linhas 513 e 538).
- Doc 09 da Onda 00 é resumo sem logs brutos; G07 sem screenshot no doc 07; G02 numa só máquina.
- Nome do banco diverge entre docs (`birthub_growth_office` vs `birthub_growth_dev`); custo
  "0,03 unidades" é tarifação interna sem unidade explicada.

## T04 — Instalação determinística

- `pnpm install --ignore-scripts` na cópia: OK (416 pacotes, lockfile íntegro) — reproduzido
  pela baseline do orquestrador; o `pnpm install` simples FALHA só no postinstall de
  `@prisma/engines@6.19.3` (ECONNRESET ao baixar binários Prisma — ver G02).
- Não foi feita instalação em cópia descartável separada nesta onda porque a cópia de trabalho
  já é descartável por definição (original preservado + manifesto) e o `node_modules` atual
  é o da instalação `--ignore-scripts` da baseline. Reinstalação limpa fica para a G04-T04
  (extração limpa Linux).
- Versões do ambiente: Node v24.22.1, pnpm 12.18.0 (global, `/usr/bin/pnpm`; corepack ausente),
  npm 10.9.4. Sem Docker, sem pwsh/Windows real.

## T05 — Reprodução da baseline (logs em `/tmp/bgo-baseline-*.log`)

| Comando | Exit | Resultado (baseline do orquestrador, conferida nos logs) |
|---|---|---|
| `pnpm lint` | 0 | 0 errors, **94 warnings** (correção: o briefing citava "6 warnings"; a soma das seções `✖ N problems` do log é 7+9+64+3+5+6 = 94) |
| `pnpm typecheck` | 1 | SÓ `packages/db`: `@prisma/client` sem `PrismaClient`/`Prisma` (cliente nunca gerado) + TS7006 em cascata |
| `pnpm test` (vitest run) | 1 | 143 passed, 5 skipped (148); 29 arquivos ok, 4 falharam: `tests/api/onda11.test.ts`, `onda12.test.ts`, `tests/worker/persistent.test.ts` (`Cannot find module '.prisma/client/default'`) e `tests/queue/bullmq.test.ts` (RedisMemoryServer: hook timeout 60s ao baixar Redis) |
| `pnpm build` | 1 | Mesma causa raiz (`packages/db`; web abortada por SIGTERM do pnpm recursive) |

Conclusão T05: **causa raiz única** — Prisma Client não gerado. Corrigida na G02
(`prisma generate` com engines baixadas via curl e SHA-256 conferidos; re-verificação em
`evidencias/genesis/g02/full-check-post-generate.log`).

## T06 — Dados, backups, .env, segredos, PII (varredura; valores NUNCA publicados)

- Nenhum `.env` real na cópia; só `.env.example` (placeholders; mistura Docker e caminhos
  `C:\bgo` — ver G02/G04). `.gitignore` cobre `.env`, `.env.*`, `var/`, `node_modules/`, `dist/`.
- Nenhum backup/`.bak`/SQLite na cópia; `var/` não existe (PGlite ainda não rodou aqui).
- Varredura de segredos em claro (grep por `password: "..."` em ts/mjs/js/json, excl. fixtures):
  **1 ocorrência real**: `scripts/test-live-api.mjs:5` — e-mail + senha do owner em texto claro
  (P0, removido na G02; a senha NÃO é reproduzida em nenhum documento GENESIS).
  Fixtures de teste (`tests/api/api.test.ts`, senhas de usuários inexistentes) não são segredos reais.
- `packages/db/src/store.ts:92` imprime no log a senha inicial gerada aleatoriamente quando
  `BGO_ADMIN_PASSWORD` não está definida (vazamento de credencial em log — tratado na G02).
- PII: só dados sintéticos nos seeds/fixtures (CNPJs e nomes de empresas fictícias de teste);
  nenhuma PII real encontrada.

## T07 — Isolamento `bgo_*` e nomes

- Prefixos/portas/bind confirmados: `bgo_*`/`birthub_growth_*`, 4180/4181/5437/6387,
  bind `127.0.0.1` em `apps/api/src/index.ts`, `apps/web/vite.config.ts`,
  `infra/compose/docker-compose.yml`; `tests/isolation/isolation.test.ts` (5 testes).
- Nenhum bind `0.0.0.0` no código de `apps/` e `packages/` (grep sem ocorrências).
- Nenhuma referência operacional ao Birthub 360° (isolamento é também de dados/paths/volumes).
- Divergência de nome de banco entre docs (ver T03): `birthub_growth_office` vs
  `birthub_growth_dev` — o código usa `birthub-growth` (slug) e `DATABASE_URL` padrão
  PGlite `./var/pglite`; o nome efetivo do banco Postgres é o da `DATABASE_URL` do ambiente.

## T08 — Lock, matriz de pendências, baseline de restauração, riscos, handoff

- Lock G01: missão GENESIS, onda G01, 8/8 tarefas concluídas, cópia de trabalho, início 2026-12-06 00:39 -03.
- Baseline de restauração: original intacto (manifesto com 434 SHA-256) + zip de origem íntegro
  (SHA-256 `02ac2f12…e7dfac`). Reversão = apagar a cópia de trabalho e re-extrair o zip.
- Riscos (para a matriz GENESIS): R1 Prisma engines indisponíveis via `pnpm`/`prisma` CLI neste
  VM (mitigado na G02 com download via curl + SHA); R2 Redis/Postgres reais indisponíveis
  (Docker ausente — testes dependentes ficam BLOQUEADOS com evidência); R3 senha em claro no
  repo (P0, corrigido na G02); R4 homologação Windows impossível neste VM (registrado como
  NÃO homologado na G04); R5 parecer Onda 13 sem condicionamento do G172 (risco de governança,
  fora do escopo de correção da GENESIS — registrado para ASCENSION/auditoria).
- Handoff → G02: causa raiz Prisma identificada e com caminho de correção validado
  (engines via curl + `PRISMA_SCHEMA_ENGINE_BINARY`/`PRISMA_QUERY_ENGINE_LIBRARY`); P0 de
  segurança pendente de correção imediata; baseline de testes conhecida (143/5/148).
