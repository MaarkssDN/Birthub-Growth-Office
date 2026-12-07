# ABS07-T07 — Docs e gates — RELATÓRIO

**Estado: VALIDADA**
**Data: 2026-12-06 (UTC; -03 no fuso do Marcelo)**
**Executor: ABS07-coordenador (única frente de edição)**

## Gates completos

A suíte completa foi rodada via `scripts/bgo-gates.sh` na T06(a), após o
último commit de código da onda (T06) — ver
`evidencias/ABSOLUTE/ABS07/ABS07-T06/gates-20261206T224100Z.md|.json`
(cópia em `ABS07-T06/`). Depois dessa rodada só houve alterações de
documentação (este relatório, `docs/gates.md`, `docs/onda-26/RELATORIO.md`,
`README.md`) e de scripts de evidência (`scripts/abs07-e2e-real.mjs`,
`evidencias/.../pw-aurora-abs07.mjs`), que não afetam typecheck, lint,
testes, build, audit ou cobertura — por isso não houve nova rodada do
gates; os números abaixo são os da rodada pós-congelamento de código.

**OVERALL: PASS** — `gates-20261206T224100Z`

| Verificação | Resultado | Detalhe |
|---|---|---|
| pré-requisito (Redis 6387) | PASS | |
| typecheck | PASS | 67 s |
| lint | PASS | 0 erros / 0 warnings (limite 0) — 30 s |
| testes | PASS | **74 arquivos, 456 testes, 0 falha** — 120 s |
| build | PASS | 57 s |
| audit | PASS | 0 vulnerabilidades — 1 s |
| cobertura | PASS | **linhas 80,15% (piso 80%) / branches 61,37% (piso 61%)** — 151 s |

Meta 90%/80% continua NÃO atingida (distância: 9,85 p.p. linhas,
18,63 p.p. branches) — ressalva explícita, não bloqueio.

**Regressão zero:** baseline ABS06 era 451 testes / 72 arquivos; agora
456 / 74 (+5 testes novos da T06(c)), nenhum teste anterior quebrou.
A primeira rodada desta onda falhou (OVERALL FAIL) e foi corrigida na
T06 — ver `ABS07-T06/RELATORIO.md` (colisão de porta 5446 minha, race
6392 pré-existente, cobertura 79,98%).

## Playwright visual — 23/23 PASS

Script `evidencias/ABSOLUTE/ABS07/ABS07-T07/pw-aurora-abs07.mjs` (cópia
do `evidencias/aurora/a08/pw-aurora.mjs`, com `BASE` em 4180) contra a
stack dev real (API 4181 postgres + web 4180). Log em
`ABS07-T07/pw-aurora.log`; screenshots em `ABS07-T07/*.png`.

**TOTAL: 23 checagens, 0 falhas** — portal, selo MODO SIMULAÇÃO, modal
(abre / fecha com Escape / foco volta ao botão — A07/T02), login owner +
dashboard, 6 cards de agentes, fluxo demo → aprovação pendente, botão
Rejeitar `.btn.danger`, canvas WebGL 480px com 6 agentes, badge
SIMULAÇÃO no HUD, detalhe do agente, estados reativos, `role=status`,
fallback sem WebGL, `prefers-reduced-motion`, mobile 390 sem overflow
(portal e dashboard).

## E2E real — 33/33 PASS

Script `scripts/abs07-e2e-real.mjs` (cópia de `scripts/abs06-e2e-real.mjs`,
evidência em `ABS07-T07/`). API + worker reais em loopback, Postgres 17.5
real (5437) + Redis 7.4.0 real (6387), `BGO_DEV_AUTH=1`. Log em
`ABS07-T07/e2e-run-abs07.log`.

**RESUMO: 33/33 passos PASS; apiExit=0 workerExit=0** — CSV → missão →
oportunidade → rascunho Beacon → aprovação → cadência → follow-up →
analytics reconciliado (ok=true, sem mismatches) → dados conferidos no
Postgres → filas dedicadas com contagens reais.

**Mudança de comportamento registrada (efeito da T06(c)):** a primeira
rodada parou em 23/24 — o passo "worker processou outreach-dispatch"
esperava `blocked_unapproved` (limitação antiga: o worker não via a
aprovação da API). Com o `PrismaChannelsStore`, o worker VERIFICA a
aprovação e registra o dry-run (`dry_run_recorded`, `sent=false`) — o
log do worker confirma (`outreach-dispatch email ... status=
dry_run_recorded sent=false approval=msgappr_...`). O script foi
atualizado para o novo desfecho correto e a segunda rodada passou 33/33.
Nenhum envio real ocorreu em nenhum passo (`sent` sempre false).

## Tema claro (P-01) — NÃO implementado, proposta verificada

Por decisão do Marcelo (pendente), o tema claro NÃO foi implementado; o
default continua dark-only. Verificação da proposta existente
(`scripts/aurora-contrast.mjs`, log em `ABS07-T07/aurora-contrast.log`):

- **Implementado (dark): 25 pares, 25 PASS, 0 FAIL.**
- **Proposta (tema claro, não implementado): 23 pares, 23 PASS, 0 FAIL**
  (referência apenas) — todos os pares AA (≥4,5:1 texto, ≥3:1 títulos
  grandes/componentes), incluindo texto corpo 14,55:1, h1 4,58:1, links
  4,58:1 e anel de foco 4,58:1.

**Pronta-para-decisão:** a proposta está medida e válida; implementar é
só decisão do Marcelo (G7/P-01), sem trabalho de contraste pendente.

## Docs atualizadas

- `docs/gates.md`: lint `warnings > 95` → `> 0`; testes 451 → 456;
  seção de limites reescrita (lint 0, cobertura ABS07-T06 80,15% /
  61,37%, distâncias 9,85 / 18,63 p.p.); execução de referência ABS06-T06
  → ABS07-T06.
- `docs/onda-26/RELATORIO.md`: adendo ABS07-T06(c) — `PrismaChannelsStore`,
  fim da limitação do `MemoryChannelsStore`, provas e referências.
- `README.md`: armadilha documentada — o seed reescreve
  `var/bgo-admin-initial-password.txt` a partir de testes com PGlite
  efêmero (ver incidente abaixo); como recuperar
  (`scripts/abs07-reset-owner-password.sh`); definir `BGO_ADMIN_PASSWORD`
  evita o problema.

## Incidente I-ABS07-PW — senha do owner invalidada pelos testes (resolvido)

Durante a T07, o login do owner passou a dar 401 na regressão visual
(Playwright) e no curl, embora tivesse funcionado às 22:20 (E2E de
canais). Investigação com evidência:

- `verifyPassword` (projeto, scrypt) da senha do arquivo contra o hash do
  banco: **false**.
- `AuditEvent`: `auth.login` **allowed 22:20:13** → **denied 22:50:01 e
  22:50:28**.
- Tabela `User`: `createdAt == updatedAt == 22:01:59` nos dois usuários —
  o hash do banco NUNCA foi alterado.
- Arquivo `var/bgo-admin-initial-password.txt`: mtime **22:46:00** —
  reescrito DURANTE a segunda rodada do gates.
- Log do gates: `"[bgo-db] senha inicial gerada ... gravada em
  .../var/bgo-admin-initial-password.txt"` — **várias vezes**.

**Causa raiz:** o seed (`packages/db/src/store.ts`, `seedStaticData`)
grava a senha gerada no arquivo do repo sempre que o owner não existe
**no banco que o store aponta**. Testes que levantam PGlite efêmero
(`tests/worker/persistent.test.ts` e outros que chamam
`PrismaStore.init()`) não têm owner no banco efêmero → geram senha nova
e **sobrescrevem o arquivo do repo** com uma senha válida só no banco
efêmero. O banco dev fica intacto, mas o arquivo passa a não
corresponder a ele. É o mesmo padrão do incidente da T05.

**Correção aplicada:** `bash scripts/abs07-reset-owner-password.sh`
(senha nova no banco dev + arquivo 0600 regravado; senha nunca impressa)
— login voltou a 200 e a regressão visual passou 23/23.

**Pendente (fora desta onda, para ABS08):** o seed não deveria escrever
o arquivo quando o banco é efêmero/de teste (ex.: só escrever quando
`DATABASE_URL` é o banco dev, ou os testes definirem
`BGO_ADMIN_PASSWORD_FILE` para um caminho temporário). Documentado no
`README.md` e neste relatório; não alterei o seed aqui para não mudar o
comportamento de boot da API sem decisão.

## Arquivos desta tarefa

- `evidencias/ABSOLUTE/ABS07/ABS07-T07/RELATORIO.md` (este arquivo)
- `evidencias/ABSOLUTE/ABS07/ABS07-T07/pw-aurora-abs07.mjs`,
  `pw-aurora.log`, `*.png` (visual 23/23)
- `evidencias/ABSOLUTE/ABS07/ABS07-T07/e2e-run-abs07.log`,
  `e2e-real.log`, `e2e-real.json`, `api.log`, `worker.log` (E2E 33/33)
- `evidencias/ABSOLUTE/ABS07/ABS07-T07/aurora-contrast.log` (23/23
  proposta + 25/25 implementado)
- `scripts/abs07-e2e-real.mjs` (cópia de `abs06-e2e-real.mjs` com o
  desfecho do outreach-dispatch atualizado para a T06(c))
- `docs/gates.md`, `docs/onda-26/RELATORIO.md`, `README.md`
