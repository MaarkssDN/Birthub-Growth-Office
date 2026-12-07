# S14 — Homologação Windows e extração limpa (ASCENSION)

Data: 2026-12-06. Coordenador ASCENSION (chat dedicado "Birthub Growth Office").
Árvore: `~/workspace/Birthub-Growth-Office/Birthub-Growth-Office-evoluido/`.
Driver: `evidencias/ascension/s14/clean-extract.sh` (reutilizável).

## Tarefas (8/8)

| # | Tarefa | Status |
|---|--------|--------|
| S14-T01 | Revisão dos scripts `bgo-*.ps1` / `bgo-*.sh` (leitura integral) | Feita — achados A-S14-01/02, obs. O-S14-01/02 |
| S14-T02 | Homologação Windows | **BLOQUEADA (B2)** — sem Windows real aqui; checklist escrita |
| S14-T03 | Extração limpa Linux: cópia descartável sem node_modules/dist/var/.env | Feita — 543 arquivos, 34M, 0 artefatos proibidos |
| S14-T04 | install → generate offline → build → migrate PGlite | Feita — logs 02/03/04/05 |
| S14-T05 | Prova SIGTERM no bundle da API (A-S13-01) | **PASS — exit 0 em 171 ms** |
| S14-T06 | Stack produção: API + Web + Worker, health, login owner, /me | Feita — todos PASS |
| S14-T07 | Worker vivo: enqueue noop + demo-flow → concluídos | **PASS — 2/2** |
| S14-T08 | Stop + portas livres + remoção da cópia descartável | Feita — 4180/4181/6387 livres |

## Resultado da extração limpa (2ª rodada — logs vigentes)

| Etapa | Resultado | Evidência |
|---|---|---|
| Cópia descartável | 543 arquivos, 34M; `var/`, `.env`, `node_modules/`, `dist/` ausentes | `01-copia.log` |
| `pnpm install --prefer-offline` | FALHOU no postinstall do Prisma (download de engines, como na GENESIS); fallback `--ignore-scripts` OK — 416 pacotes, 0 baixados | `02-install.log` |
| `pnpm db:generate:offline` | OK — Prisma Client 6.19.3, SHA-256 dos 3 engines conferidos | `03-generate.log` |
| `pnpm build` | OK (exit 0) | `04-build.log` |
| `pnpm db:migrate:pglite` | OK — 4 migrations aplicadas; `public.Workspace` existe | `05-migrate.log` |
| Bundle API + SIGTERM | **PASS — exit 0 em 171 ms** (1ª rodada: 1102 ms); porta livre após | `06-sigterm.log`, `06-sigterm-api.log` |
| `bgo-start.sh --worker` | OK — `API pronta: mode=postgres aiMode=simulated persistence=postgres` | `07-start.log` |
| `GET /api/health` | `ok:true, mode:postgres, aiMode:simulated, simulated:true` | `07-probes.log` |
| Login `owner@bgo.local` + `/api/auth/me` | OK — role `owner` (token nunca registrado) | `07-probes.log` |
| `/api/ops/health` | worker `alive:true`, heartbeat age 4 s, `backend:bullmq`; `g172: BLOQUEADO` | `07-probes.log` |
| Enqueue noop + demo-flow | 2× `status:queued` (202); **concluídos 2/2** | `07-probes.log` |
| Web `:4180` | HTTP 200, 1178 bytes, `<title>Birthub Growth Office · Comercial Enlouquecidamente</title>`, `id="root"` | `07-probes.log` |
| Logs dos serviços | API `fila de missões ativa: 1`; worker `Redis embutido: 1`, `BullMQ ativo: 1`, `demo-flow concluído: 1`; `[bgo-worker]` indevido na API: **0** | `07-probes.log` |
| `bgo-stop.sh --worker` | API/Web/Worker parados; portas 4180/4181/6387 livres; nenhum processo restante | `08-stop.log` |

Nota de honestidade: a 1ª rodada do driver declarou "jobs NÃO concluídos em
20s" por um BUG DO DRIVER (lia `.completed` no topo do `queue/status`, mas o
formato real é `counts.main.completed`); o worker já tinha concluído
(`demo-flow concluído: 1` no log). O driver foi corrigido e a extração
**re-executada integralmente**; os logs vigentes são os da 2ª rodada.

## Achados

| # | Severidade | Achado | Ação |
|---|------------|--------|------|
| A-S14-01 | **MÉDIA** | `bgo-start.sh --worker` / `bgo-start.ps1 -Worker` com `BGO_REDIS_EMBEDDED=1` no ambiente compartilhado faziam a API tentar subir um SEGUNDO Redis embutido na porta 6387 (bind em conflito) — o enqueue cairia para 503. Causa raiz: `resolveRedisUrl()` inicia um `RedisMemoryServer` em quem o chama, e a API o chama quando há `BGO_REDIS_EMBEDDED=1`. A topologia documentada (N10) diz que o WORKER é dono do embutido, mas os scripts não a impunham. | **CORRIGIDO** nos dois scripts: com `--worker`/`-Worker` + embutido + sem `BGO_REDIS_URL`, a API/Web recebem `BGO_REDIS_URL=redis://127.0.0.1:6387` e o worker é lançado SEM essa variável (só quando o próprio script a definiu — URL externa do usuário é preservada). **Provado** na extração limpa: fila ativa na API, Redis embutido só no worker, 2/2 jobs. O `.sh` foi executado; o `.ps1` foi revisado, não executado (sem Windows). |
| A-S14-02 | BAIXA | `Wait-BgoHealth` (`bgo-common.ps1`), `bgo-status.ps1` e a mensagem de erro tinham a porta da API fixa em 4181, ignorando `BGO_API_PORT` (o `bgo-start.sh` já usava a variável). | **CORRIGIDO**: `Wait-BgoHealth -Port`, `bgo-start.ps1` passa `$apiPort`, `bgo-status.ps1` usa `$apiPort`/`$webPort`. Revisado por leitura; **não executado** (sem Windows). |
| O-S14-01 | INFO | Instalação limpa: o `postinstall` do Prisma tenta baixar engines do CDN e falha neste ambiente (TLS/proxy) — o fallback `--ignore-scripts` + generate offline é OBRIGATÓRIO aqui. O `bgo-setup.ps1` já prevê esse fallback no Windows. | Registrado; o driver documenta o caminho. Sem mudança de código. |
| O-S14-02 | INFO | `bgo-setup.ps1`: a mensagem de fallback ("rode: pnpm db:generate") é circular quando o próprio generate falhou por falta de rede — o operador precisaria do cache de engines ou de liberar `binaries.prisma.sh`. | Registrado no checklist Windows; sem mudança (mensagem informativa). |

## Windows — BLOQUEADO (B2, sem alteração)

Evidência: `00-windows-bloqueado.log` — Linux `htch-runtime 7.0.0-44-generic`,
`powershell`/`pwsh`/`cmd.exe` ausentes, `/mnt/c` inexistente. Nenhuma
homologação Windows é alegada. Checklist de execução no Windows do Marcelo:
`s14/checklist-windows.md` (pré-requisitos, 8 passos, critério de
homologação). Os `.ps1` foram revisados por leitura e corrigidos
pontualmente (A-S14-01/02), mas **não executados**.

## Arquivos alterados pela S14 (fontes; fora evidências)

- `scripts/bgo-start.sh` (topologia Redis embutido — A-S14-01)
- `scripts/bgo-start.ps1` (idem + porta — A-S14-01)
- `scripts/bgo-common.ps1` (`Wait-BgoHealth -Port` — A-S14-02)
- `scripts/bgo-status.ps1` (portas por env — A-S14-02)
- `evidencias/ascension/s14/clean-extract.sh` (novo, driver reutilizável)
- `evidencias/ascension/s14/checklist-windows.md` (novo)

## Evidências

- `evidencias/ascension/s14/00-windows-bloqueado.log` — SO + ausência de PowerShell.
- `evidencias/ascension/s14/01-copia.log` … `08-stop.log` — logs brutos por etapa (2ª rodada).
- `evidencias/ascension/s14/clean-extract-master.log` — mestre da 2ª rodada.
- `evidencias/ascension/s14/06-sigterm-api.log` — log do bundle da API no teste SIGTERM.
