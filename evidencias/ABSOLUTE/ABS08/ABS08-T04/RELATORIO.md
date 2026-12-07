# ABS08-T04 — Comparativo FINAL × ABSOLUTE (por arquivo)

- Data: 2026-12-07 02:24 (-03) / 05:24 UTC
- Base FINAL: `~/workspace/BIRTHUB-GROWTH-OFFICE-FINAL.zip`
  - SHA-256 verificado antes da extração: `9d9066929b17e6b4e3f892cbc1c9b63f3704f6d399a8352dbe6541d9d6939855` (confere com o sidecar `.sha256` e com o tamanho 37.285.647 bytes)
  - Extraído em pasta limpa `/tmp/bgo-final-base/Birthub-Growth-Office/` (pasta única no ZIP; 653 arquivos; 762 entradas contando diretórios)
  - Manifesto interno `evidencias/ascension/s16/manifesto-final-sha256.txt`: 652 arquivos (o próprio manifesto é a única exceção, como documentado na S16)
- Árvore ABSOLUTE: `~/workspace/Birthub-Growth-Office-ABSOLUTE-work/Birthub-Growth-Office/`
- Método: `sha256sum` arquivo a arquivo nas duas árvores, com as mesmas exclusões do empacotamento S16 (`node_modules/`, `dist/`, `var/`, `coverage/`, `.git/`, `.env` real). Logs de evidência (`.log`) INCLUÍDOS — o ZIP FINAL os contém (83 arquivos `.log`).
- Script: `/tmp/bgo-compare.sh` (fora da árvore); listas de hashes em `final-sha256.txt` e `absolute-sha256-preliminar.txt` (esta pasta).

## Resultado

| classe | contagem |
|---|---|
| Arquivos no FINAL | 653 |
| Arquivos no ABSOLUTE (mesma regra) | 976 |
| Idênticos (mesmo SHA-256) | 595 |
| Alterados | 58 |
| Adicionados | 323 |
| Removidos | 0 |

Detalhe completo por arquivo: `COMPARATIVO-FINAL-ABSOLUTE.csv` (381 linhas + cabeçalho).

## Adicionados (323) — por grupo

- `evidencias/ABSOLUTE/`: 222 — evidências das ondas ABS01–ABS08 (relatórios, logs de gates, matrizes).
- `tests/unit/`: 22; `tests/api/`: 4; `tests/e2e-mock/`: 3; `tests/worker/`: 2; `tests/queue/`: 1 — novos testes das ondas ABS02–ABS08 (inclui `tests/unit/abs08-seed-password-file.test.ts`).
- `packages/commercial/src/`: 15 novos módulos (analytics, cadence, central-rate-limit, channels, claims-library, cnpj-source, consent, enrichment, job-identity, lgpd, observability, opportunity-memory, rbac, timeline, workspace-config).
- `packages/db/src/`: 5 novos stores; `packages/ai/src/`: 4 (benchmark, embeddings, evaluation, prompts).
- `apps/web/src/`: 4 (a11y, event-visual, onda21/23-views); `apps/worker/src/`: 2 (cadence-jobs, dedicated-queues).
- `prisma/migrations/`: 4 novas migrations (ABS02 embeddings/memory, ABS03 cadence/LGPD, ABS04 workspace_config, ABS07 channels_store).
- `docs/onda-16` a `docs/onda-28`: relatórios das ondas + `docs/gates.md`.
- `scripts/`: bgo-gates.sh/.ps1, infra-bgo-pg17.sh, abs06-e2e-real, abs07-*, pw-abs02/04-journey.

## Alterados (58)

Código das ondas 16–30 e consolidação: `packages/commercial/src/*` (auth, orchestrator, store, icp, offer-catalog, queue-port, etc.), `packages/ai/src/*` (agents, router, providers/mock), `packages/db/src/store.ts` (correção I-ABS07-PW da ABS08-T01), `apps/api/src/*`, `apps/worker/src/*`, `apps/web/src/*` (views 12–14, styles, App, scout, characters), `prisma/schema.prisma`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `package.json`, `vitest.config.ts`, `scripts/bgo-start.sh/.ps1` (correção `--` da ABS08-T01), `scripts/bgo-setup.ps1`, `README.md`, `evidencias/ascension/s14/checklist-windows.md`, matrizes e testes de ondas 12–14.

## Removidos (0)

Nenhum arquivo do FINAL foi removido na árvore ABSOLUTE.

## Higiene do delta

- Varredura dos 381 arquivos adicionados/alterados: nenhum `.bak`, `.sqlite`, `.db`, `.env`, `.pem`, `.key`, segredo ou `password.txt`. Nenhum `.env` real, `.sqlite` ou `.bak` existe na árvore de trabalho (fora de `node_modules/`).
- Catálogo de personas e agentes não tocado por esta comparação (verificação de governança na T08).

## Adendo — re-rodagem no empacotamento (2026-12-07 07:09Z)

A base FINAL foi re-extraída em disco persistente
(`/home/hatch/.bgo-final-base/`, após o reset de VM que limpou `/tmp`) e o
comparativo foi re-rodado com o mesmo `compare.sh` (caminho da base atualizado)
sobre a árvore final, antes do empacotamento:

| classe | em 02:24 (-03) | no empacotamento |
|---|---|---|
| Arquivos no FINAL | 653 | 653 |
| Arquivos no ABSOLUTE | 976 | **1014** |
| Idênticos | 595 | **594** |
| Alterados | 58 | **59** |
| Adicionados | 323 | **361** |
| Removidos | 0 | **0** |

Diferença explicada: +38 arquivos (evidências da T01 runs 2–3, T05, T07,
scripts `compare.sh`/`validate-clean.sh`/`package.sh`, relatório final) e +1
alterado (`tests/unit/pglite-persistence.test.ts` e
`tests/queue/abs03-cadence-restart.test.ts` — as duas correções de robustez
de teste da ABS08-T01; **só a primeira existia no FINAL** — a segunda foi
adicionada na ABS03 e o CSV a classifica corretamente como `adicionado`).
Higiene re-verificada: nenhum `.bak`/`.sqlite`/`.db`/`.env`/segredo no delta.
O CSV e as listas de hashes nesta pasta são os da re-rodagem (os valores de
02:24 acima ficam como registro histórico).

> **Correção P2-02 (2026-12-07, re-empacotamento P0-01):** a frase original
> deste adendo dizia que "ambas existiam no FINAL" — falso para
> `tests/queue/abs03-cadence-restart.test.ts`, que **não existe no FINAL**
> (adicionado na ABS03; verificado pelo Silas no parecer G4). As contagens
> 361/59 não são afetadas; só a frase estava errada.

## Adendo — re-rodagem no re-empacotamento P0-01 (2026-12-07)

O comparativo foi re-rodado com o mesmo `compare.sh` sobre a árvore atual,
antes do re-empacotamento que corrige o P0-01 (matrizes/lock/checkpoint
desatualizados no ZIP `af6ec808…`):

| classe | no empacotamento (07:09Z) | no re-empacotamento |
|---|---|---|
| Arquivos no FINAL | 653 | 653 |
| Arquivos no ABSOLUTE (árvore) | 1014 | **1023** |
| Idênticos | 594 | **594** |
| Alterados | 59 | **59** |
| Adicionados | 361 | **370** |
| Removidos | 0 | **0** |

Diferença explicada (+9): `CHECKPOINT-ABS08.md`, `PARECER-SILAS-ABSOLUTE.md`,
`ABS08-T08/RELATORIO.md`, `ABS08-T06/RELATORIO.md`,
`ABS08-T06/manifesto-extras.txt` (5 arquivos criados após as 07:09Z) e os 4
logs de empacotamento da T06 (`package.log`, `package-tentativa1.log`,
`manifesto-check.txt`, `manifesto-check-tentativa1.txt`), gerados pelo driver
durante o T06. O CSV e as listas de hashes nesta pasta são os desta
re-rodagem (os valores anteriores ficam como registro histórico acima).

> Nota de contagem do pacote: o comparativo conta a **árvore** (1023). O
> pacote contém 1022 arquivos no manifesto (1023 em disco, incluindo o
> próprio manifesto): o parecer do Silas é sidecar por impossibilidade
> lógica e fica fora do ZIP, como o `package.sh` (pré-voo P0-01) garante.
