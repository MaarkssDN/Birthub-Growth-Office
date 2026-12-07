# RELATÓRIO TÉCNICO FINAL — Birthub Growth Office

Data: 2026-12-06. Orquestrador Humano: Marcelo.
Coordenação: GENESIS + AURORA + NEXUS + ASCENSION (chat dedicado
"Birthub Growth Office", uma frente de edição por vez).

> **Leitura obrigatória antes de usar:** este projeto é de uso **local**,
> em modo **simulação** por padrão. Não há homologação Windows, não há
> auditoria independente (G4) e não há aprovação humana G7 — os três
> seguem **pendentes**. Nada neste documento substitui qualquer um deles.

## 1. O que é

O Birthub Growth Office (BGO) é a operação comercial independente
"Comercial Enlouquecidamente" que venderá o Birthub 360° por meio de
agentes especializados, com autonomia supervisionada, trilha auditável e
escritório virtual 3D. Repositório independente do Birthub 360°: nenhum
arquivo, secret, banco, volume ou credencial daquele projeto é
referenciado aqui.

Stack: pnpm 12.18.0 · TypeScript strict · React+Vite · Fastify ·
Prisma 6.19.3 + PGlite · Redis/BullMQ · Vitest · Node.js >= 20.
Tudo em loopback (`127.0.0.1`, portas 4180/4181/5437/6387).
Custo operacional: **R$ 0,00** — sem serviços pagos, sem envios externos
reais, só dados sintéticos.

## 2. Status por missão e onda

| Missão | Onda | Status | Evidência |
|---|---|---|---|
| GENESIS | G01 Preservação/inventário | CONCLUÍDA | `evidencias/genesis/checkpoint-genesis.md` |
| GENESIS | G02 Segurança/Persistência | CONCLUÍDA | `evidencias/genesis/g02/relatorio-seguranca.md` |
| GENESIS | G03 Backup/recuperação | CONCLUÍDA | `evidencias/genesis/g03/` |
| GENESIS | G04 Windows/start produção | CONCLUÍDA (scripts; homologação Windows BLOQUEADA) | `evidencias/genesis/g04/` |
| AURORA | A05 Identidade/design system | CONCLUÍDA | `evidencias/aurora/checkpoint-aurora.md` |
| AURORA | A06 Escritório 3D/personagens | CONCLUÍDA | `evidencias/aurora/a06/relatorio-a06.md` |
| AURORA | A07 UX/acessibilidade | CONCLUÍDA (com pendências P-A07-01–04) | `evidencias/aurora/a07/relatorio-a07.md` |
| AURORA | A08 Testes visuais/gates | CONCLUÍDA | `evidencias/aurora/a08/relatorio-a08.md` |
| NEXUS | N09 Consolidação/inventário | CONCLUÍDA | `evidencias/nexus/n09/relatorio-n09.md` |
| NEXUS | N10 Worker contínuo (GAP B6) | CONCLUÍDA — **GAP CENTRAL FECHADO** | `evidencias/nexus/n10/relatorio-n10.md` |
| NEXUS | N11 Integração/monitoramento | CONCLUÍDA (G172 BLOQUEADO) | `evidencias/nexus/n11/relatorio-n11.md` |
| NEXUS | N12 E2E/gates NEXUS | CONCLUÍDA | `evidencias/nexus/n12/relatorio-n12.md` |
| ASCENSION | S13 Auditoria interna | CONCLUÍDA (não é auditoria independente) | `evidencias/ascension/s13/relatorio-s13.md` |
| ASCENSION | S14 Homologação/extração limpa | CONCLUÍDA (Windows BLOQUEADO) | `evidencias/ascension/s14/relatorio-s14.md` |
| ASCENSION | S15 E2E final/regressão | CONCLUÍDA | `evidencias/ascension/s15/relatorio-s15.md` |
| ASCENSION | S16 Ativação/entrega | CONCLUÍDA (este relatório + pacote) | `evidencias/ascension/s16/relatorio-s16.md` |

## 3. Testes reais (números finais, 2026-12-06)

| Verificação | Resultado | Evidência |
|---|---|---|
| typecheck (`pnpm typecheck`) | exit 0 | `evidencias/ascension/s15/typecheck.log` |
| lint (`pnpm lint`) | exit 0, 0 errors, 100 warnings (idêntico ao baseline GENESIS/AURORA/NEXUS) | `evidencias/ascension/s15/lint.log` |
| testes (`pnpm test`, com `REDISMS_SYSTEM_BINARY`) | **215 passed, 0 failed, 0 skipped — 43 arquivos** | `evidencias/ascension/s15/test.log` |
| build (`pnpm build`) | exit 0 | `evidencias/ascension/s15/build.log` |
| Regressão visual Playwright (Chromium headless) | **23/23 PASS** | `evidencias/ascension/s15/pw-aurora.log` |
| E2E Playwright (jornada completa) | **21/21 PASS** | `evidencias/ascension/s15/pw-nexus.log` |
| Extração limpa Linux (cópia descartável → install → generate → build → migrate → start → health → login → worker → stop) | **PASS integral** (2ª rodada) | `evidencias/ascension/s14/clean-extract-master.log` |
| Smoke SIGTERM do bundle da API | **PASS — exit 0 em 171 ms** | `evidencias/ascension/s14/06-sigterm.log` |
| Validação do pacote ZIP (extração limpa do ZIP → manifesto + typecheck + build + testes) | **PASS** | `evidencias/ascension/s16/validate-zip.log` |
| Original preservado | **434/434 SHA-256 idênticos** ao manifesto da G01 | `evidencias/ascension/s16/original-434-check.log` |

Evolução da suíte: GENESIS 175 → AURORA 181 → NEXUS 209 → ASCENSION **215**
(+6 testes de regressão da auditoria S13).

## 4. O que funciona (IMPLEMENTADO, com prova)

- **Auth local:** scrypt N=16384, sessão 12 h (token 256 bits, só hash
  SHA-256 persistido), rate-limit de login 5/IP/5 min, RBAC
  (owner/approver/auditor), senha inicial aleatória em arquivo 0600,
  fail-closed sem senha de seed.
- **Policy engine (backend, nunca a UI):** `channel.send` negado mesmo com
  aprovação (W00, simulação); L4 sempre bloqueado (pagamento, contrato,
  disparo em massa, infra, cross-tenant, bypass de política, autoaprovação).
- **Worker contínuo (B6, ex-GAP CENTRAL):** API enfileira via BullMQ
  (`POST /api/missions/enqueue`, 202; 503 honesto sem fila); worker
  processa `demo-flow`, `opportunity-mission`, `scout-import`, `agent-task`
  e `noop`, com idempotência, recuperação de stalled e persistência após
  restart (provadas em teste + smoke).
- **Comercial:** catálogo canônico de 29 personas (6 ativas com GLB);
  OfferClaim com `approved` como pré-requisito; ICP dinâmico; sandbox de
  comunicação (sem envio real); dossiê consolidado; prontidão comercial;
  jornada CSV sintético → qualificação → rascunho → aprovação humana →
  fila de revisão (E2E 21/21).
- **Operação:** PGlite embutido (4 migrations), backup/restore com envelope
  versionado + SHA-256, métricas de host, rate-limit por agente (60/h),
  alertas de orçamento (warning ≥80%, critical ≥100%), saúde API/worker
  com heartbeat (TTL 30 s), shutdown gracioso da API em SIGTERM/SIGINT.
- **Experiência:** design system dark neon, escritório 3D com 6 personagens
  (GLB verificados), hash routing, breadcrumbs, 404/401/403, preferências
  persistidas, acessibilidade base (teclado, foco, Escape, reduced-motion),
  responsivo 1440/390 sem overflow (320 px verificado em grids).

## 5. Bloqueios (com evidência; nada simulado)

| # | Bloqueio | Estado |
|---|---|---|
| B1 | `prisma migrate deploy/validate` bloqueado neste VM (P1001 — schema-engine não alcança o socket PGlite) | Sem alteração. Caminho oficial para Postgres real continua `pnpm db:migrate`; PGlite usa `pnpm db:migrate:pglite`. |
| B2 | Windows real não homologado | Sem alteração. Scripts `.ps1` revisados, não executados. Checklist: `evidencias/ascension/s14/checklist-windows.md`. |
| B3/G172 | Inferência real bloqueada por credencial | Re-confirmado na S13/S14/S15: `/api/ops/health` declara `g172: BLOQUEADO`; nenhuma chamada real feita; modo SIMULADO. |
| B4 | Sem Docker / auditor independente / credenciais externas | Sem alteração. **G4 e G7 pendentes.** |
| B5 | Sem CI | Sem alteração. Gates são manuais (logs em `evidencias/`). |
| B6 | GAP CENTRAL do worker | **FECHADO na N10** (ver §4). Restrição: sem Redis configurado, enqueue responde 503; modo memória não compartilha estado entre processos. |

## 6. Pendências e decisões (não decididas pelo executor)

- **P-01 (decisão do Marcelo): tema claro.** O app é dark-only; há proposta
  com 23 pares AA em `scripts/aurora-contrast.mjs`. Nada implementado.
- **P-02 (S13-P01): `pnpm audit` não concluído.** A execução não retornou
  resultado utilizável e a confirmação associada expirou sem resposta; não
  foi repetida. **Não se afirma ausência de vulnerabilidades de
  dependências.** Executar com acesso ao registry aprovado ou deixar para
  o auditor independente (G4).
- **P-03 (A07):** 49 controles sem nome acessível em scout/onda12/13/14;
  sem trap completo de foco no modal; sem menu hambúrguer mobile;
  `className="input"` inexistente em onda14.
- **P-04 (A06):** GLBs sem rig esquelético; sem `useGLTF.preload`.
- **P-05 (N12):** modo memória — API e worker em processos separados NÃO
  compartilham estado; a topologia de produção local documenta isso
  (worker dono do Redis embutido; API conecta via `BGO_REDIS_URL`).
- **P-06 (S14-O01/O02):** instalação limpa exige o fallback
  `--ignore-scripts` quando o postinstall do Prisma não alcança o CDN;
  mensagem de fallback do `bgo-setup.ps1` é circular nesse caso.
- **P-07 (S15-O01):** parada de servidores dev (`tsx watch`) pode deixar
  o wrapper vivo — usar `fuser -k <porta>/tcp` e conferir o PID.
- **P-08:** números de testes em docs das ondas 11/12 (110, 128) são
  snapshots históricos desatualizados; a suíte atual tem **215 testes**.

## 7. Instalação e operação

### 7.1 Linux (validado por extração limpa — S14)

```bash
# 1. Extrair o pacote e entrar no diretório
# 2. Instalar (o postinstall do Prisma pode falhar sem acesso ao CDN;
#    nesse caso o --ignore-scripts + generate offline resolvem)
pnpm install --ignore-scripts
BGO_PRISMA_ENGINES_DIR=<cache> pnpm db:generate:offline   # Linux sem acesso do Node ao CDN
pnpm build
pnpm db:migrate:pglite
cp .env.example .env   # EDITE BGO_ADMIN_PASSWORD e BGO_SEED_OWNER_PASSWORD
BGO_REDIS_EMBEDDED=1 sh scripts/bgo-start.sh --worker
sh scripts/bgo-status.sh
sh scripts/bgo-stop.sh --worker
```

Login: `owner@bgo.local` + `BGO_ADMIN_PASSWORD`. Web em
`http://127.0.0.1:4180`, API em `http://127.0.0.1:4181/api/health`.

### 7.2 Windows (roteiro NÃO executado — B2 pendente)

Roteiro completo: `evidencias/ascension/s14/checklist-windows.md`.

```powershell
powershell -ExecutionPolicy Bypass -File scripts\bgo-setup.ps1
# edite o .env (BGO_ADMIN_PASSWORD)
powershell -ExecutionPolicy Bypass -File scripts\bgo-start.ps1 -Worker
powershell -ExecutionPolicy Bypass -File scripts\bgo-status.ps1
powershell -ExecutionPolicy Bypass -File scripts\bgo-stop.ps1 -Worker
```

### 7.3 Prisma Client no Windows (como gerar)

O `pnpm db:generate` normal baixa os engines **Windows** do CDN
(`binaries.prisma.sh`) — é o caminho oficial no Windows e é o que o
`bgo-setup.ps1` executa. Pré-requisito: acesso à internet para o CDN.
Sem acesso ao CDN o generate falha — libere `binaries.prisma.sh` ou
providencie o cache de engines. O script
`scripts/prisma-generate-offline.mjs` é **só para Linux** sem acesso do
Node ao CDN e aborta no Windows com instrução; os binários Linux
(`prisma-engines-linux/`) **não** entram no pacote e **não** servem no
Windows. Versão do Prisma: **6.19.3**.

### 7.4 Topologia do Redis embutido (A-S14-01)

O **worker é dono** do Redis embutido (`BGO_REDIS_EMBEDDED=1`); a API
conecta via `BGO_REDIS_URL=redis://127.0.0.1:6387`. Os scripts
`bgo-start.sh --worker` / `bgo-start.ps1 -Worker` já impõem isso
(antes, a API tentava subir um segundo Redis na mesma porta e o enqueue
caía para 503). Com Redis externo, defina só `BGO_REDIS_URL` para todos.

## 8. Pacote de entrega

- **Arquivo:** `BIRTHUB-GROWTH-OFFICE-FINAL.zip` (na raiz de `~/workspace/`).
- **SHA-256 e tamanho:** registrados no arquivo lado-a-lado
  `BIRTHUB-GROWTH-OFFICE-FINAL.zip.sha256` (mesmo diretório do ZIP) e no
  relatório de entrega do coordenador — o hash do ZIP não pode constar
  dentro do próprio ZIP.
- **Conteúdo:** fontes, docs, evidências (logs brutos e screenshots de
  GENESIS/AURORA/NEXUS/ASCENSION), scripts `.sh`/`.ps1`, este relatório e
  o manifesto SHA-256 (`evidencias/ascension/s16/manifesto-final-sha256.txt`).
- **Excluídos:** `node_modules/`, `dist/`, `var/` (dados locais, inclui a
  senha inicial gerada), `.env` real, binários Prisma, `coverage/`.
- **Verificação do pacote:** extrair o ZIP, conferir o manifesto
  (`sha256sum -c`, exceto o próprio manifesto — ver §9) e rodar
  `pnpm typecheck && pnpm build` (validação feita pela ASCENSION em
  `evidencias/ascension/s16/validate-zip.log`).

## 9. Manifesto SHA-256

`evidencias/ascension/s16/manifesto-final-sha256.txt` lista todos os
arquivos do pacote com seu SHA-256 (formato `sha256sum`, caminhos
relativos à raiz do projeto). O próprio arquivo de manifesto NÃO está
listado nele (ele é gerado depois da lista); na verificação, ele é a
única exceção admitida como "arquivo extra". O original do projeto
(`Birthub-Growth-Office-main/`) NÃO faz parte do pacote — está preservado
separadamente e foi re-verificado: **434/434 SHA-256 idênticos** ao
manifesto da G01.

## 10. Governança (resumo de `AGENTS.md`)

Isolamento `bgo_*`, portas 4180/4181/5437/6387, bind `127.0.0.1` · sem
envios externos reais · só dados sintéticos, sem PII real · OfferClaim
`approved` como pré-requisito · eventos versionados + auditoria
append-only · autonomia L4 PROIBIDA · honestidade de estado
(IMPLEMENTADO/SIMULADO/PLANEJADO/BLOQUEADO/PENDENTE_DE_VALIDACAO) ·
catálogo canônico de exatamente 29 personas (6 ativas) · TypeScript strict ·
sem push/deploy automático · sem autoaprovação.

## 11. Próximos passos (para o Marcelo)

1. **G7 — aprovar ou não esta entrega** (nada aqui substitui a aprovação humana).
2. **G4 — auditoria independente** (inclui a pendência P-02, `pnpm audit`).
3. **B2 — homologação Windows** com o checklist da S14.
4. **P-01 — decidir tema claro** (sim/não) antes de qualquer implementação.
5. Roadmap pós-entrega (do inventário N09): Onda 16 (`agentTask` em steps),
   17 (embeddings), 19 (agendador de cadência), 20 (direitos do titular
   LGPD), 21 (analytics de funil), 22 (multi-workspace/RBAC granular).
