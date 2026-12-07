# Checklist de homologação Windows — Birthub Growth Office (ASCENSION S14)

Data: 2026-12-06. Status: **BLOQUEADO — sem Windows real neste VM (B2/B-WIN)**.
Nada abaixo foi executado; é o roteiro para o Marcelo rodar no Windows dele.
Pré-requisitos e scripts revisados no Linux; a execução Windows é
pré-requisito de homologação e NÃO pode ser alegada a partir desta revisão.

**Revisão ABS06-T07 (2026-12-06, noite, -03):** releitura completa de
`bgo-setup.ps1`, `bgo-start.ps1`, `bgo-status.ps1`, `bgo-stop.ps1` e
`bgo-common.ps1`; duas correções por leitura (S14-O01 e porta do Web —
ver abaixo); `bgo-gates.ps1` (novo na ABS06-T06) incluído na revisão.
PowerShell **ausente** neste ambiente (`which pwsh powershell` → exit 1,
nada instalado) — NÃO houve teste de sintaxe com o interpretador real;
a única checagem executável aqui foi o balanceamento estrutural
(`{}`, `()`, `[]` fora de strings/comentários, via tokenizador):
6/6 arquivos OK. Isso NÃO é homologação de sintaxe.

## Pré-requisitos (máquina do Marcelo)

- [ ] Windows 10/11 64-bit, usuário com permissão de instalar software.
- [ ] Node.js >= 20 LTS instalado e no PATH (`node --version`).
- [ ] pnpm 12.18.0 instalado (`npm install -g pnpm@12.18.0` ou
      `corepack enable` + `corepack prepare pnpm@12.18.0 --activate`).
- [ ] PostgreSQL 17.x OU uso do PGlite embutido (padrão; sem instalação).
      Se optar por Postgres real: serviço local, banco `birthub_growth_office_dev`,
      porta `127.0.0.1:5437`, role `bgo_app` (ver `docs/onda-04/00-INFRA-NATIVA.md`).
- [ ] Redis/Memurai (opcional): sem ele, a fila usa modo memória (enqueue
      responde 503 sem fila persistente; worker local). Com Memurai Developer,
      porta `127.0.0.1:6387` (ver `docs/onda-04/00-INFRA-NATIVA.md`).
- [ ] Acesso à internet para `pnpm install` e para o `prisma generate`
      baixar os engines Windows do CDN (ou cache local equivalente).
- [ ] Extrair o `BIRTHUB-GROWTH-OFFICE-FINAL.zip` para um caminho SEM espaços
      nem acentos, de preferência curto (ex.: `C:\bgo\Birthub-Growth-Office`).
      Caminhos longos com espaços/acentos são suportados pelos scripts, mas
      o caminho curto evita limites do Windows.

## Execução

- [ ] 1. `powershell -ExecutionPolicy Bypass -File scripts\bgo-setup.ps1`
      Esperado: `.env` criado a partir de `.env.example` (se inexistente),
      `pnpm install`, `prisma generate`, `pnpm build`,
      `pnpm db:migrate:pglite` — tudo exit 0.
      Se o `pnpm install` falhar no postinstall do Prisma, o setup tenta
      `--ignore-scripts` sozinho e orienta o `db:generate`.
- [ ] 2. Editar `.env`: definir `BGO_ADMIN_PASSWORD` (senha forte, só local)
      e `BGO_SEED_OWNER_PASSWORD` (modo memória). NUNCA commitar o `.env`.
- [ ] 3. `powershell -ExecutionPolicy Bypass -File scripts\bgo-start.ps1 -Worker`
      Esperado: "API pronta: mode=postgres aiMode=simulated simulated=True
      persistence=postgres" + `Web: http://127.0.0.1:4180`.
      O worker é dono do Redis embutido quando `BGO_REDIS_EMBEDDED=1`
      (A-S14-01: a API conecta em `127.0.0.1:6387`, não sobe um segundo).
- [ ] 4. Abrir `http://127.0.0.1:4180` no navegador: portal carrega, login
      com `owner@bgo.local` + senha do `.env`, dashboard abre sem erro.
- [ ] 5. `powershell -ExecutionPolicy Bypass -File scripts\bgo-status.ps1`
      Esperado: API/Web/Worker rodando, portas 4180/4181 em loopback,
      `Health: ok=True ...`.
- [ ] 6. Jornada de fumaça: criar lead sintético → qualificar → rascunho →
      solicitar aprovação → aprovar como owner → missão enfileirada e
      concluída (ver `evidencias/nexus/n12/pw-nexus.mjs` para o roteiro E2E).
- [ ] 7. `powershell -ExecutionPolicy Bypass -File scripts\bgo-backup.ps1 backup`
      e `... verify <dir>`: backup do PGlite com manifesto SHA-256 OK.
- [ ] 8. `powershell -ExecutionPolicy Bypass -File scripts\bgo-stop.ps1 -Worker`
      Esperado: "Stop concluído." e portas livres. Repetir o start/stop
      2× para confirmar que não há processo órfão (Task Manager).

## Itens observados na revisão (não executados — validar no Windows)

- S14-O01: `bgo-setup.ps1` — a mensagem de fallback do `pnpm install`
  ("rode: pnpm db:generate") era circular quando o próprio generate
  falhava por falta de rede; se a rede do CDN estiver bloqueada, o
  operador precisa do cache de engines ou de liberar
  `binaries.prisma.sh`. **CORRIGIDO POR LEITURA na ABS06-T07:** a
  mensagem agora explica que repetir o comando não resolve e lista as
  três saídas (liberar `binaries.prisma.sh`; `PRISMA_ENGINES_MIRROR`;
  engines pré-baixados no cache). Validar no Windows.
- S14-O02: `bgo-start.ps1`/`bgo-status.ps1`/`bgo-common.ps1` tinham a porta
  da API fixa em 4181 no health-check; corrigido na ASCENSION para respeitar
  `BGO_API_PORT` (A-S14-02). **Verificado por leitura na ABS06-T07:**
  `apps/api/src/index.ts` honra `BGO_API_PORT`/`BGO_API_HOST`, e
  `/api/health` devolve exatamente `{ok, mode, aiMode, simulated,
  persistence, workspace, time}` — o que os scripts imprimem. Validar
  no Windows com porta customizada.
- S14-O03: `bgo-backup.ps1` é wrapper fino de `bgo-backup.mjs`; o `.mjs`
  recusa backup com a API viva e preserva snapshot prévio no restore —
  validar o comportamento no Windows.
- S14-O04 (novo, ABS06-T07): a porta do **Web não era honrada** — o
  `vite.config.ts` e os scripts `dev`/`preview` fixam `--port 4180`, e
  `BGO_WEB_PORT` não existe no código do Web. Com `BGO_WEB_PORT`
  customizado, o start checava a porta customizada mas subia o Web na
  4180, e o status reportava a porta customizada como "livre".
  **CORRIGIDO POR LEITURA na ABS06-T07** em `bgo-start.ps1`: a porta é
  repassada ao vite (`pnpm ... run preview -- --port $webPort --host
  127.0.0.1`, idem para `dev`); o último `--port` vence — verificado
  no Linux (`vite preview --port 4180 --port 4185` sobe na 4185).
  Validar no Windows.
- S14-O05 (novo, ABS06-T07): `scripts/bgo-gates.ps1` (espelho do gate,
  criado na ABS06-T06) **nunca foi executado** — mesmo motivo B-WIN.
  Antes de confiar no gate no Windows, rodar uma vez com
  `-SkipCoverage` e conferir cada passo. O `.sh` é a referência
  canônica (ver `docs/gates.md`).
- S14-O06 (observação, ABS06-T07, fora de escopo): o espelho Linux
  `scripts/bgo-start.sh` tem o mesmo problema da porta do Web
  (honra `BGO_WEB_PORT` na checagem/mensagem, mas lança `preview` na
  4180 fixa). Corrigir numa onda futura, junto com a validação
  Windows — não foi alterado nesta onda.

## Critério de homologação

Windows é considerado homologado quando TODOS os itens acima passam e os
logs/comprovantes (saídas dos scripts + screenshots do portal) são
arquivados em `evidencias/ascension/s14/windows/` — a serem anexados pelo
Marcelo ou pelo operador Windows. Até lá, B2 permanece BLOQUEADO.
