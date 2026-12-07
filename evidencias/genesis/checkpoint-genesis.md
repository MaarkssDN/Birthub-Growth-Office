# CHECKPOINT GENESIS — Birthub Growth Office (G01–G04)

Data: 2026-12-06. Coordenador GENESIS. Árvore congelada para handoff à AURORA.

## Lock

- Original: `~/workspace/Birthub-Growth-Office/Birthub-Growth-Office-main/` —
  **intocado, verificado**: 434/434 SHA-256 idênticos ao manifesto da G01
  (`evidencias/genesis/g01/manifesto-original-sha256.txt`).
- Cópia de trabalho: `~/workspace/Birthub-Growth-Office/Birthub-Growth-Office-evoluido/`
- Manifesto da árvore evoluída: `evidencias/genesis/manifesto-evoluido-sha256.txt`
  — 482 arquivos, SHA-256 do manifesto:
  `ec60656b090c4f4fe14f81f325ff2c8d1a7b489516526d65253537f17c54a87d`
- Diff original × evoluído (excl. node_modules/dist/var/evidencias): **43 entradas** —
  26 arquivos alterados, 17 criados (12 scripts + 5 arquivos de teste/helper).
  Nenhum arquivo do original foi apagado.

## Gates finais (logs em `evidencias/genesis/g04/`)

| Gate | Resultado |
|---|---|
| typecheck | exit 0 (`typecheck-final.log`) |
| lint | exit 0, 94 warnings (7+9+64+3+5+6, mesmos da baseline), 0 errors (`lint-final.log`) |
| testes (vitest) | **175 passed, 0 failed, 0 skipped — 37 arquivos** (`test-final.log`); baseline 143/148. Evolução: G02 corrigiu a causa raiz (Prisma Client, 143→164); G03 somou 11 testes novos (backup/restore/persistência, 164→175) |
| build | exit 0 (`build-final.log`); `apps/api/dist/index.cjs` 2,18 MB, `apps/worker/dist/index.cjs` 1,92 MB, `apps/web/dist/` |
| extração limpa Linux | **todas as etapas exit 0** (`clean-extraction.log`, 3ª rodada): install → generate offline → build → migrate PGlite → start produção → health `:4181` (`mode:"postgres", persistence:"postgres", simulated:true`) → proxy `/api/health` via `:4180` 200 → login owner 200 + `/me` 200 → worker vivo → status → stop → API e Web paradas |

## Status por onda

- **G01 Inventário e preservação — CONCLUÍDA (8/8).** Zip íntegro (SHA real
  `02ac2f12…e7dfac`; divergência do briefing registrada). 434 arquivos, 74 rotas,
  29 models Prisma, 4 migrations. Confronto docs×código com 18 divergências
  (D-G01-01 a D-G01-18). Riscos R1–R5.
- **G02 Execução governada e segurança — CONCLUÍDA (8/8).** Prisma Client gerado
  offline (engines via curl + SHA). **P0 resolvido**: senha em claro removida de 9
  scripts + 1 doc (considerá-la comprometida; rotação obrigatória). Login em modo
  memória, health honesto, rotas `/decision`/`/decide` unificadas, PGlite/Redis
  para testes. Riscos residuais R-G02-01 a R-G02-06.
- **G03 Persistência, backup e recuperação — CONCLUÍDA (8/8).** Backup/restore
  in-memory com SHA (rotas admin + script `bgo-backup.mjs`), restore drill com
  logs. `prisma migrate deploy` **BLOQUEADO** neste VM (P1001, evidência em
  `g03/migrate-deploy-pglite*.log`); schema validado por SQL direto + generate.
- **G04 Instalação e operação nativa Windows — CONCLUÍDA (8/8).** Scripts PS
  (setup/start/stop/status/backup + common) e espelhos `.sh`; loopback obrigatório;
  PID correto (árvore via `taskkill /T` / `pgrep -P`); **start de produção
  CORRIGIDO** (o bundle nunca tinha bootado — ver abaixo). **Windows: NÃO
  homologado** (sem Windows real neste VM).

## Defeitos encontrados e corrigidos na G04 (o mais relevante da GENESIS)

1. Bundle de produção não bootava (`ERR_MODULE_NOT_FOUND`, `@bgo/*` externos com
   `--packages=external`). Corrigido: bundle CJS (`dist/index.cjs`) com tudo
   embutido, exceto `@prisma/*` e `@electric-sql/*` (externos, agora deps
   diretas de api/worker); formato ESM→CJS (Fastify/avvio usam `require` dinâmico).
2. `import.meta.url` indefinido no bundle CJS derrubava o `startPglite`
   (fallback silencioso para memória). Corrigido com `moduleDir()` (ESM→`import.meta`,
   bundle→`__dirname`), usado também em `store.ts`.
3. Worker `index.cjs` não executava o entrypoint (cheque de `argv[1]` só aceitava
   `.ts`/`.js`). Corrigido.
4. DataDir novo sem schema → fallback para memória. Novo
   `scripts/pglite-apply-migrations.mjs` (`pnpm db:migrate:pglite`, 4 migrations,
   verificação de `public.Workspace`; também corrige `mkdir` do diretório-pai).

## Bloqueios (com evidência; nada simulado)

| # | Bloqueio | Evidência / próximo passo |
|---|---|---|
| B1 | `prisma migrate deploy` / `prisma validate` neste VM (schema-engine não alcança socket PGlite — P1001) | `g03/migrate-deploy-pglite*.log`; homologar contra Postgres real (Windows) |
| B2 | Homologação Windows real (scripts `.ps1` escritos e revisados, nunca executados) | `g04/relatorio-windows.md`; executar `bgo-setup/start/status/stop` no Windows do Marcelo |
| B3 | G172 — inferência real bloqueada por credencial (`simulated:false` nunca demonstrado) | D-G01; NEXUS (Onda 18 do roadmap prevê piloto com inferência real, condicional a credencial) |
| B4 | Sem Docker (Postgres/Redis reais), sem auditor independente, sem credenciais externas | G7 pendente do Marcelo |
| B5 | Sem CI (`.github` ausente) | NEXUS/ASCENSION |
| B6 | GAP CENTRAL: API nunca enfileira missões (síncronas via `runOpportunityMission`); worker só `demo-flow`/`noop` | NEXUS |

## Riscos residuais para a AURORA

- R-G02-01 a R-G02-06 (ver `g02/relatorio-seguranca.md`): download de engines/Redis
  no Windows; rotação da senha comprometida; GAP do worker; G172; `prisma validate`
  dependente do schema-engine; sem CI.
- R-G04-01: `vite preview` em produção serve o `dist/` com proxy `/api` — adequado
  para uso local, sem TLS nem autenticação de borda (loopback apenas).
- R-G04-02: o bundle CJS embute fastify/zod/`@bgo/*` — atualizações de dependências
  exigem rebuild; os externos (`@prisma/*`, `@electric-sql/*`) devem manter as
  versões pinadas em `apps/api` e `apps/worker` iguais às de `@bgo/db`.
- R-G04-03: `pglite-apply-migrations.mjs` não preenche `_prisma_migrations`
  (documentado no script); um `migrate deploy` futuro contra o mesmo dataDir
  PGlite continuaria bloqueado pelo P1001 — Postgres real usa `db:migrate`.

## Handoff para AURORA

Pronto para a AURORA: árvore preservada e verificada; gates verdes; start de
produção provado em extração limpa (API + Web + worker); backup/restore e runbook
de recuperação (`g03/runbook-recuperacao.md`); scripts de operação Windows/Linux;
inventário e confronto docs×código (`g01/`); relatório de segurança (`g02/`).
A AURORA trabalha sobre esta árvore, sem tocar no original, mantendo as regras
invioláveis (loopback, SIMULAÇÃO, dados sintéticos, sem push/deploy).
Pendências que a AURORA NÃO deve assumir como resolvidas: B1–B6 acima.

## Evidências

- `evidencias/genesis/g01/00-manifesto-inventario.md`, `02-confronto-docs-codigo.md`, `manifesto-original-sha256.txt`
- `evidencias/genesis/g02/relatorio-seguranca.md`, `*-final.log`, `prisma-generate.log`
- `evidencias/genesis/g03/relatorio-persistencia.md`, `runbook-recuperacao.md`, `backup-drill.log`, `migrate-deploy-pglite*.log`
- `evidencias/genesis/g04/relatorio-windows.md`, `clean-extraction.log`, `typecheck-final.log`, `lint-final.log`, `test-final.log`, `build-final.log`
- `evidencias/genesis/manifesto-evoluido-sha256.txt`
- Fora da cópia (não entram no pacote): `~/workspace/Birthub-Growth-Office/prisma-engines-linux/`, `~/workspace/Birthub-Growth-Office/redis-linux/`
