# CHECKPOINT — ABS07 (Birthub Growth Office, missão ABSOLUTE)

- **Data:** 2026-12-06 (noite, -03)
- **Coordenador:** ABS07-coordenador (única frente de edição na árvore)
- **Árvore:** `~/workspace/Birthub-Growth-Office-ABSOLUTE-work/Birthub-Growth-Office/`
- **Commits desta onda:** `771bfd9` (T01), `20f1cb9` (T02), `27b602a`
  (T02/T03), `c7b42bf` (T01–T04), `0e53d64` (T05), `be2c75f` (T06),
  `9e34b20` (T07) + checkpoint (T08)
- **Veredito da onda:** 8 de 8 tarefas VALIDADA/CONCLUIDA; 0 BLOQUEADA.
  **Nada é GO:** G4 pendente (sem auditor independente), G7 pendente do
  Marcelo, Windows não homologado, inferência real BLOQUEADA (G172),
  nenhum envio externo real.

## Estado das tarefas

| Tarefa (despacho) | Estado | Evidência |
|---|---|---|
| ABS07-T01 49 controles sem nome acessível (P-A07-03) | **VALIDADA** | `evidencias/ABSOLUTE/ABS07/ABS07-T01/` + `ABS07-RUNTIME/` |
| ABS07-T02 Trap de foco + foco na rota (P-A07-02) | **VALIDADA** | `evidencias/ABSOLUTE/ABS07/ABS07-T02/` + `ABS07-RUNTIME/` |
| ABS07-T03 Menu mobile + `.input` (P-A07-04, P-A07-01) | **VALIDADA** | `evidencias/ABSOLUTE/ABS07/ABS07-T03/` + `ABS07-RUNTIME/` |
| ABS07-T04 Personagens 3D (rig GLB + preload + entrada) | **VALIDADA** | `evidencias/ABSOLUTE/ABS07/ABS07-T04/` |
| ABS07-T05 Lint zero (95 → 0 warnings) | **VALIDADA** | `evidencias/ABSOLUTE/ABS07/ABS07-T05/` |
| ABS07-T06 Pendências herdadas (baseline, bgo-start.sh, PrismaChannelsStore) | **VALIDADA** | `evidencias/ABSOLUTE/ABS07/ABS07-T06/` |
| ABS07-T07 Docs e gates (visual 23/23, E2E 33/33) | **VALIDADA** | `evidencias/ABSOLUTE/ABS07/ABS07-T07/` |
| ABS07-T08 Checkpoint ABS07 | **CONCLUIDA** | este arquivo |

## Números reais (nada inventado)

- **Testes: 456 passed / 0 failed, 74 arquivos** (gate run
  `20261206T224100Z`, OVERALL PASS). Baseline ABS06: 451 passed / 72
  arquivos. Os 5 testes novos são da T06(c) (4 store de canais + 1
  wiring do worker). Regressão: nenhuma.
- **Lint: 0 erros / 0 warnings** (baseline ABS06: 0/95; `MAX_WARNINGS`
  agora 0 no gate — qualquer warning novo falha o gate).
- **Typecheck: exit 0. Build: exit 0.**
- **Audit: 0 vulnerabilidades** (mantido).
- **Cobertura: linhas 80,15% / branches 61,37%** (pisos 80%/61%
  mantidos). Meta 90%/80% **não atingida**: linhas −9,85 p.p.,
  branches −18,63 p.p.
- **T01:** scanner de controles sem nome acessível: **49 → 0** (scout 25,
  onda12 16, onda13 2, onda14 6; honeypot anti-spam excluído por desenho);
  runtime: 30 controles visíveis no DOM, 0 sem nome (37/37 PASS).
- **T02:** trap de foco nos 4 modais (Tab preso, Shift+Tab wrap, Escape,
  retorno de foco ao opener); foco em `<main>` na troca de aba; 5/5 +
  9/9 + 1/1 em Playwright.
- **T03:** menu hambúrguer ≤768px (abre/fecha, Escape fecha,
  `aria-expanded`); sem overflow horizontal em 390px e 320px
  (`scrollWidth == innerWidth`); `.input` / `.input-field` /
  `.select-input` definidos no CSS (não existiam).
- **T04:** 0/6 GLBs têm rig esquelético (0 skins/joints — rig INVIÁVEL
  sem refazer os modelos; registrado, não feito); `useGLTF.preload` dos
  6 GLBs + animação de entrada (700ms, easeOutCubic; reduced-motion
  respeitado); canvas 964×480 intacto; **FPS/carga sem mudança
  mensurável** (antes 5.898ms / 1,7 FPS; depois 9.993ms / 1,1 FPS e
  8.179ms / 1,3 FPS — variação entre runs maior que qualquer efeito;
  gargalo é SwiftShader + transform do Vite em dev, não o fetch dos
  GLBs). Canvas 3D continua 480px de altura (visual 23/23 confirma).
- **T05:** 96 warnings (95 baseline + 1 da T02) → **0**: 32
  `no-unused-vars` + 64 `no-explicit-any`; a tipagem expôs 4 erros reais
  de `tsc`, corrigidos (narrowing, `exactOptionalPropertyTypes`,
  `ProviderItem`/`RegistryResponse` locais divergentes do contrato).
- **T06(a):** baseline G01-T05 re-gerada (gates 224100Z, OVERALL PASS —
  ver T07).
- **T06(b):** `bgo-start.sh` repassa `--port $WEB_PORT --host 127.0.0.1`
  ao vite (SEM `--`: com `--` o vite ignora os flags — verificado);
  provado com `BGO_WEB_PORT=4182` (web 200 na 4182, nada na 4180).
- **T06(c):** `PrismaChannelsStore` implementado (migração 008; tabelas
  `ChannelDryRun`, `ChannelMessageApproval`, `ChannelSuppression`;
  `migrate deploy` 8/8; tabelas 38 → 42); API e worker compartilham o
  estado; E2E de canais ao vivo: API lista o dry-run do worker.
- **T07:** visual Playwright **23/23 PASS**; E2E real **33/33 PASS**
  (apiExit=0, workerExit=0); tema claro: proposta **23/23 pares AA
  PASS** verificada, NÃO implementada (decisão do Marcelo).

## Divergência matriz × despacho (registrada, não escondida)

A MATRIZ-64 planejava a ABS07 com outra numeração (T05="Responsivo/
mobile e foco: revisão completa", T06="Tema claro: decisão do Marcelo
(P-01)", T07="Lint: zerar os 95 warnings"); o despacho recebido
executou T05=lint zero, T06=pendências herdadas (baseline + bgo-start.sh
+ PrismaChannelsStore), T07=docs e gates. Seguindo o precedente da
ABS06, a matriz foi atualizada pelo **título/conteúdo executado**
(T05/T06/T07 com os títulos do despacho) e todas as 8 linhas estão
VALIDADA/CONCLUIDA, com dono ABS07-coordenador. A divergência em si
fica registrada aqui (não apagada): os títulos planejados eram
"Responsivo/mobile e foco", "Tema claro" e "Lint" para T05/T06/T07.

A ABS06-T05 da matriz ("Re-gerar baseline G01-T05"), PENDENTE desde a
ABS06, foi executada nesta onda como T06(a) — não há mais pendência
desse item.

## Incidentes desta onda

- **I-ABS07-VM (2026-12-06 ~22:00 UTC): 5ª troca de VM do projeto** no
  meio da T05. `/home/bgo` sumiu (binários PG 17.5, data dir, usuário
  `bgo`); API/Web/Redis parados; `/tmp` esvaziado — os logs
  `/tmp/abs07-lint-antes.log`, `/tmp/abs07-lint-parte1.log` e
  `/tmp/abs07-lint-full.log` foram perdidos (as contagens 95/96/63 são
  as registradas na sessão; só o log final existe). Recuperação (mesmo
  procedimento da ABS06-T01): tarball em `~/workspace/bgo-infra/`,
  usuário `bgo` recriado, `initdb -A trust`, `migrate deploy` 7/7 →
  8/8, 38 → 42 tabelas; `prisma generate` offline (o fetch do Node
  aborta o TLS pelo proxy — o CLI do Prisma 6.19.3 trava com
  `ECONNRESET` sem as variáveis de engine local). Árvore de trabalho
  intacta.
- **I-ABS07-PW (2026-12-06 ~22:46–22:50): senha do owner invalidada
  pelos testes.** O login passou a dar 401 na regressão visual. Causa
  raiz verificada: o seed (`packages/db/src/store.ts`) grava a senha
  gerada em `var/bgo-admin-initial-password.txt` sempre que o owner não
  existe **no banco que o store aponta** — testes com PGlite efêmero
  reescrevem o arquivo com senhas válidas só no banco efêmero
  (`[bgo-db] senha inicial gerada` várias vezes no log do gates;
  arquivo reescrito às 22:46 durante o gates; `verifyPassword` false;
  `auth.login` allowed 22:20 → denied 22:50; `User` nunca atualizado).
  Correção: `scripts/abs07-reset-owner-password.sh` (login voltou a
  200). Pendente para ABS08: o seed não deveria escrever o arquivo em
  bancos efêmeros/de teste. Documentado no `README.md` e na T07.
- **Senha do owner (T05, antes da troca de VM):** mesmo padrão — o
  arquivo ficou obsoleto após a recriação do DB; resolvido com o mesmo
  script de reset (senha nunca impressa, só o fato do reset).
- **`/tmp` cheio (herdado):** tmpfs 512M chegou a 100% com dirs
  `bgo-test-pg-*` obsoletos; limpo por outro processo; nenhuma ação
  necessária.

## Defeitos reais corrigidos nesta onda (além do escopo nominal)

- **Colisão de porta 5446 (culpa minha):** meu teste novo usava PGlite
  na 5446, já usada por `pglite-persistence.test.ts` e
  `abs03-prisma-cadence-lgpd.test.ts` — o gates falhou (EADDRINUSE).
  Corrigido: meu teste foi para 5447, o do worker para 5448.
- **Race 6392 pré-existente:** `abs03-api.test.ts` e `nexus-n10.test.ts`
  instanciavam `RedisMemoryServer` na mesma porta fixa 6392; em
  paralelo, um falhava (`Port 6392 already in use`). Corrigido:
  `nexus-n10` foi para 6394.
- **Drift pré-existente schema × migrations:** `prisma migrate diff`
  retorna 8 `AlterTable` (`DROP DEFAULT` em `@updatedAt`/`claimRefs`/
  `interactions` de tabelas antigas) — nenhum menciona Channel; a
  migração nova casa exatamente com o schema. Não corrigido aqui
  (fora do escopo; registrado na T06).
- **`bgo-start.ps1` provavelmente com o mesmo problema do `--`:** o
  `.ps1` usa `-- --port` (ABS06-T07); no Linux o `--` chega ao vite,
  que ignora os flags. Não alterado sem Windows para verificar —
  verificar na homologação Windows (B-WIN, ABS08).
- **Armadilha de ambiente:** `npx vitest run` direto, sem
  `REDISMS_SYSTEM_BINARY`, faz o `RedisMemoryServer` tentar baixar o
  binário e o `beforeAll` estoura 60 s (`Hook timed out`). O gates
  exporta a variável; o gates é o corredor canônico da suíte.

## Limitações conhecidas (não são falhas escondidas)

- Rig esquelético nos GLBs é inviável sem refazer os modelos
  (re-skinning no Blender) — registrado no comentário de
  `characters.tsx`, não feito.
- Cobertura abaixo da meta 90%/80% (80,15%/61,37%); maiores pesos:
  `apps/web/src` (sem testes de UI), entrypoints `index.ts` em 0%,
  `packages/db/src` parcial.
- `CommercialOfferItem` não tem campos `rejectedBy`/`rejectedReason` —
  a rejeição não registra quem/motivo (gap de contrato+schema; corrigir
  exige mudança de contrato e migração Prisma, fora desta onda).
- Flake pré-existente: `tests/queue/abs03-cadence-restart.test.ts`
  (timing de delayed jobs).
- `pnpm audit` NÃO cobre o que não está no lockfile (ressalva herdada);
  nesta onda audit PASS (0 vulnerabilidades).
- O E2E real mudou de comportamento por desenho da T06(c): o worker
  agora VERIFICA a aprovação da API (`dry_run_recorded`) em vez de
  bloquear (`blocked_unapproved`) — `scripts/abs07-e2e-real.mjs`
  atualizado; o script antigo (`abs06-e2e-real.mjs`) falharia no passo
  24 contra o código atual (espera o desfecho antigo).

## Bloqueios reais (com evidência; nada simulado)

| # | Bloqueio | Evidência | Próximo passo |
|---|---|---|---|
| B-WIN | Sem Windows real aqui; PowerShell ausente; `.ps1` e `bgo-gates.ps1` nunca executados | ABS06-T07, ABS07-T06(b) | Homologação no Windows do Marcelo (ABS08-T04) |
| B-ABS07-01 | Cobertura abaixo da meta 90%/80% (80,15%/61,37%) | ABS07-T06/T07 | Testes novos em ondas futuras |
| B-ABS07-02 | Seed reescreve `var/bgo-admin-initial-password.txt` a partir de testes PGlite | ABS07-T07 (I-ABS07-PW) | ABS08: não escrever o arquivo em bancos efêmeros |
| B-ABS07-03 | Drift schema × migrations (8 `DROP DEFAULT` pré-existentes) | ABS07-T06 (`migrate-diff.sql`) | Avaliar migração de alinhamento |
| Herdados | B-ABS02-01/02/03/04, B1/B2/B3-G172/B4/B5, B-ABS05-01 (CNPJ PLANEJADO, 404), B-ABS06-02 (flake cadence-restart) | CHECKPOINT-ABS02/ABS05/ABS06 | Aguardam Marcelo/auditor |
| G172 | Inferência real BLOQUEADA (sem credenciais externas); modo SIMULADO | T03/T07 (missões com `simulated: true`) | Decisão do Marcelo |

## Decisões pendentes do Marcelo

- P-01 tema claro (app dark-only) — proposta com 23 pares AA verificada
  (23/23 PASS, `scripts/aurora-contrast.mjs`), pronta-para-decisão; NÃO
  implementada nesta onda por decisão pendente.
- G4 (auditoria independente — Silas reservado; dossiê em ABS08-T01/T02)
  e G7 (aprovação humana; checklist em ABS08-T03).
- Ingestão de fatia CNPJ (B-ABS05-01).
- Homologação Windows (B-WIN → ABS08-T04).
- D1–D6 de UX e S01 (pendentes desde o Conductor X, fora desta onda).

## Handoff para ABS08

Ver `evidencias/ABSOLUTE/HANDOFF.md` (seção ABS07→ABS08). Resumo:
auditoria independente do Silas (G4) + empacotamento final
(`BIRTHUB-GROWTH-OFFICE-ABSOLUTE.zip`, SHA obrigatoriamente diferente
do FINAL). Base desta onda: commits acima; gates verdes
(`./scripts/bgo-gates.sh` OVERALL PASS, 456 testes); infra PG 17.5
(5437) + Redis 7.4.0 (6387) em loopback — **recriar após troca de VM**
com `~/workspace/bgo-infra/setup-pg17-bgo.mjs` +
`scripts/infra-bgo-pg17.sh` (+ `prisma generate` offline com as
variáveis de engine local; o fetch do Node aborta o TLS pelo proxy).
Atenção: após rodar a suíte, `var/bgo-admin-initial-password.txt` pode
estar obsoleto (I-ABS07-PW) — usar
`scripts/abs07-reset-owner-password.sh` se o login falhar. O
`bgo-start.ps1` precisa de verificação no Windows (problema do `--`).
