# GENESIS G04 — Instalação e operação nativa Windows (relatório)

Data: 2026-12-06. Logs: `evidencias/genesis/g04/`.

## T01 — Scripts criados (PowerShell + Linux, sem apagar os existentes)

| Script | Papel |
|---|---|
| `scripts/bgo-common.ps1` | Helpers: repo root, Node>=20/pnpm, `.env` (sem imprimir valores), guarda de loopback, portas, PID files, `taskkill /T` (árvore), health |
| `scripts/bgo-setup.ps1` | Setup: Node/pnpm, `.env` a partir de `.env.example` (NUNCA sobrescreve), `pnpm install`, `pnpm db:generate`, `pnpm build` |
| `scripts/bgo-start.ps1` | Start produção (build) ou `-Dev` (tsx/vite); `-Worker` opcional; PID files + espera do health |
| `scripts/bgo-stop.ps1` | Stop por PID file, só se o processo for do próprio repo (verifica CommandLine) |
| `scripts/bgo-status.ps1` | Processos + portas + `/api/health` (exit 1 se API não responde) |
| `scripts/bgo-backup.ps1` | Wrapper de `scripts/bgo-backup.mjs` (backup/restore/list/verify, caminhos citados) |
| `scripts/bgo-start.sh` / `bgo-stop.sh` / `bgo-status.sh` | Espelhos Linux (PID files, kill da árvore via pgrep, health) |
| `scripts/install-ollama.ps1` (existente) | Preservado, sem alteração |

Novos scripts npm: `start:prod` em `apps/api` e `apps/worker`
(`node --env-file-if-exists=../../.env dist/index.cjs`); o build de produção
agora empacota tudo em `dist/index.cjs` (CJS), exceto Prisma/PGlite (ver T04).

## T02 — Revisão cuidadosa (sem execução — sem Windows real aqui)

- Caminhos com espaços/acentos: tudo via `Join-Path` + `Resolve-Path`; argumentos
  passados como array (splatting) — sem concatenação de strings de comando.
  `bgo-backup.ps1` cita os caminhos ao delegar para o Node.
- Node compatível: `Assert-BgoNode` exige Node >= 20 (mesmo `engines` do projeto);
  `Assert-BgoPnpm` orienta `npm install -g pnpm` ou corepack.
- Permissões: nenhuma operação exige admin; PID files e `var/` ficam dentro do repo.
- Processos e portas: `Get-NetTCPConnection` (Win 8+/2012+) para checar escuta em
  loopback; `Assert-BgoPortFree` recusa porta ocupada; `Stop-BgoProcess` verifica
  `Win32_Process.CommandLine` antes de encerrar (nunca mata Node alheio).
- PID correto: o PID file guarda o PID do lançador (pnpm); a parada usa
  `taskkill /PID <pid> /T /F` para encerrar a árvore (pnpm + node filho) — sem
  `/T` o node ficaria órfão. No Linux, `bgo-stop.sh` mata a árvore via `pgrep -P`
  recursivo. Documentado nos scripts.
- Limite conhecido: `Start-Process` com `.cmd` (pnpm) registra o processo do
  lançador; o health (`Wait-BgoHealth`, 30s) é a prova de que o serviço subiu,
  não o PID. O `MustContain` do stop casa com `@bgo/api|web|worker` na linha de
  comando do lançador.

## T03 — Loopback padrão e recusa de bind externo

- `Assert-BgoLoopback` (PS) e o guarda equivalente no `.sh`: `BGO_API_HOST` fora de
  `127.0.0.1|localhost|::1` aborta o start; `VITE_API_URL` fora de loopback aborta
  (a mesma validação existe em `apps/web/vite.config.ts`, G02).
- API escuta `127.0.0.1:4181`, web `127.0.0.1:4180` (preview/dev), PGlite
  `127.0.0.1:5437`, Redis `127.0.0.1:6387`. Nenhum script abre firewall nem aceita
  `--host 0.0.0.0`.

## T04 — Start de produção usa o build (validado em extração limpa Linux)

### Defeito encontrado e corrigido (G04-T04, 2026-12-06)

A primeira extração limpa **provou que o start de produção NÃO funcionava**:
`node apps/api/dist/index.js` morria com `ERR_MODULE_NOT_FOUND`
(`packages/contracts/src/enums` — os pacotes `@bgo/*` exportam `./src/index.ts`
e o build usava `--packages=external`, deixando-os externos; o Node não resolve
TS sem extensão). O build existia (exit 0), mas nunca tinha sido executado.

Correção aplicada (3 mudanças, todas validadas):
1. **Build api/worker**: `--packages=external` → bundle de tudo, exceto
   `--external:@prisma/* --external:@electric-sql/*` (engine nativo do Prisma
   e WASM do PGlite não podem ser embutidos). Formato `esm` → **`cjs`**
   (`dist/index.cjs` — o pacote é `"type": "module"`): o bundle ESM quebrava
   no `require` dinâmico do Fastify/avvio (`Dynamic require of "node:events"
   is not supported`). `start:prod` agora roda `dist/index.cjs`.
2. **Dependências diretas**: `@prisma/client@6.19.3`, `@electric-sql/pglite@0.3.7`
   e `@electric-sql/pglite-socket@0.0.12` adicionados como deps diretas de
   `apps/api` e `apps/worker`, para os externos resolverem a partir de
   `apps/*/dist/` (o pnpm não os exporia de outra forma).
3. **`moduleDir()` em `packages/db/src/pglite-server.ts`**: `import.meta.url` é
   indefinido no bundle CJS (o esbuild deixa o shim sem `url`) e derrubava o
   `startPglite` (fallback silencioso para memória). O helper usa
   `import.meta.url` em dev (tsx) e `__dirname` no bundle — a matemática
   relativa é idêntica (`packages/db/src` e `apps/api/dist` estão a 3 níveis
   da raiz). `packages/db/src/store.ts` (arquivo da senha inicial) usa o mesmo
   helper. Typecheck do pacote OK.
4. **Worker**: o entrypoint testava só `index.ts`/`index.js` — o bundle
   `index.cjs` importava e saía sem rodar. Corrigido para aceitar `index.cjs`.
5. **Migrations no PGlite**: um dataDir novo não tem schema — o `PrismaStore`
   falhava (`public.Workspace does not exist`) e a API caía para memória.
   Novo script `scripts/pglite-apply-migrations.mjs` (com `pnpm db:migrate:pglite`)
   aplica os 4 `migration.sql` via `PGlite.exec` e verifica `public.Workspace`.
   Escopo documentado: bootstrap de dev/PGlite apenas; Postgres real usa
   `prisma migrate deploy` (ainda BLOQUEADO neste VM — P1001, G03-T04); o script
   NÃO preenche `_prisma_migrations`.

### Resultado (3ª extração limpa — todas as etapas exit 0)

- Produção = `pnpm build` + `node apps/api/dist/index.cjs` (+ `vite preview` da web).
  O build produz: `apps/api/dist/index.cjs` (2,18 MB), `apps/worker/dist/index.cjs`
  (1,92 MB) e `apps/web/dist/` (vite). O `start:prod` usa `--env-file-if-exists`
  (Node >= 20) para carregar o `.env` sem tsx.
- Validação em extração limpa Linux: `evidencias/genesis/g04/clean-extraction.log`
  (cópia sem node_modules/dist/var → `pnpm install --ignore-scripts` →
  `pnpm db:generate:offline` → `pnpm build` → `pnpm db:migrate:pglite` →
  `bgo-start.sh` (modo padrão) → health `:4181` e via proxy `:4180` → login
  owner + `/me` → smoke do worker → `bgo-status.sh` → `bgo-stop.sh` →
  API e Web paradas). Todos os exit codes 0; health
  (`mode:"postgres", persistence:"postgres", simulated:true`); proxy da web
  `/api/health` 200; login owner 200; worker vivo (`store=memory queue=local`).
- Iterações da validação: 1ª rodada provou o defeito do bundle (ERR_MODULE_NOT_FOUND);
  2ª rodada provou o defeito do `import.meta.url` no bundle CJS e a falta do schema
  (fallback para memória); a 2ª rodada também expôs que o `PGlite.create` não cria
  o diretório-pai — corrigido com `mkdirSync(dataDir, {recursive:true})` no script
  de migrations. A 3ª rodada passou integralmente.

## T05 — Sessão CLI offline, segredos nunca expostos, sem rota pública de login

- Os scripts não criam rota de login nem expõem segredos: o `.env` é carregado
  só em memória do processo; nenhum `Write-Host` imprime valores de ambiente.
- A única entrada de autenticação continua sendo `POST /api/auth/login`
  (loopback, rate limit 5/5min, scrypt) — nenhuma rota nova foi criada para a CLI.
- `bgo-setup.ps1` nunca sobrescreve `.env` existente nem dados em `var/`.

## T06 — Health/ready, restart, stop do processo próprio

- Ready: `Wait-BgoHealth` aguarda `/api/health` com `ok:true` (30s) no start;
  `bgo-status.ps1/.sh` reporta health + processos + portas, exit 1 se a API
  não responde.
- Restart: `bgo-stop.ps1` + `bgo-start.ps1` (não há restart implícito; o operador
  controla a janela). O stop verifica o PID file e a linha de comando antes de
  encerrar; PID órfão (processo morto) só remove o arquivo.
- O worker é opcional (`-Worker`); sem ele, só API + Web sobem.

## T07 — Gates de qualidade em ambiente novo + NÃO homologado em Windows

- Em ambiente novo (extração limpa Linux): install → generate offline → build →
  start → health → stop, tudo com exit codes no log da T04. Os gates de qualidade
  (`pnpm lint && pnpm typecheck && pnpm test && pnpm build`) passam na cópia de
  trabalho (G02: 164/164 testes, typecheck/lint/build exit 0).
- **Windows: NÃO HOMOLOGADO.** Não há Windows real nem pwsh neste VM; os scripts
  `.ps1` foram escritos e revisados aqui (T02), mas nunca executados. Homologação
  no Windows do Marcelo fica pendente (próximo passo explícito). Nenhuma alegação
  de homologação Windows é feita.
- Comandos Windows de instalação e smoke (para executar no Windows do Marcelo):
  `powershell -ExecutionPolicy Bypass -File scripts\bgo-setup.ps1`,
  `... \bgo-start.ps1`, `... \bgo-status.ps1`, `... \bgo-stop.ps1`,
  `... \bgo-backup.ps1 backup`. Smoke: `Invoke-RestMethod http://127.0.0.1:4181/api/health`.

## T08 — Checkpoint GENESIS

Ver `evidencias/genesis/checkpoint-genesis.md` (árvore, hashes, diff, testes,
riscos, lock, handoff para AURORA).
