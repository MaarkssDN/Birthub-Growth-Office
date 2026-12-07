# CHECKPOINT ABS01 — Fechamento da onda

Data: 2026-12-06. Executor-coordenador ABS01 (única frente de edição).
Árvore: `~/workspace/Birthub-Growth-Office-ABSOLUTE-work/Birthub-Growth-Office/`
Commit git local: ver `git log --oneline -1` na árvore.

## Estados das 8 tarefas

| Tarefa | Estado | Evidência |
|---|---|---|
| ABS01-T01 Preflight e verificação da base | **VALIDADA** | `evidencias/ABSOLUTE/PREFLIGHT-GERAL.md` |
| ABS01-T02 Re-verificação das 128 tarefas | **VALIDADA** | `evidencias/ABSOLUTE/ABS01/MATRIZ-128-REVERIFICADA.csv` + `ABS01-T02/RELATORIO.md` |
| ABS01-T03 Reconciliação feat/onda-16 | **IMPLEMENTADA_NAO_VALIDADA** | `docs/onda-16/RECONCILIACAO-FEAT-ONDA-16.md` + `ABS01-T03/` |
| ABS01-T04 Baseline de gates | **VALIDADA_COM_RESSALVA** | `ABS01-T04/RELATORIO.md` + logs brutos |
| ABS01-T05 Auditoria de dependências | **VALIDADA** | `ABS01-T05/RELATORIO-VULNERABILIDADES-BASELINE.md` + `pnpm-audit-full.log` |
| ABS01-T06 Infra local PG/Redis | **VALIDADA** | `ABS01-T06/RELATORIO.md` + `infra-bgo.sh` |
| ABS01-T07 Coordenação (LOCK/MATRIZ-64/HANDOFF) | **CONCLUIDA** | `evidencias/ABSOLUTE/LOCK.json`, `MATRIZ-64.csv`, `HANDOFF.md` |
| ABS01-T08 Checkpoint ABS01 | **CONCLUIDA** | Este arquivo |

## Números reais (nada declarado sem execução)

- Zip base: SHA `9d906692…d6939855` confere; `unzip -t` exit 0.
- Contagem: 653 arquivos + 109 diretórios = 762 entradas (`unzip -l`) — reconciliado.
- Manifesto final: **652/652 OK**. Original: **434/434 OK**.
- Matriz 128: **115 VALIDADA, 10 PARCIAL, 3 REABERTA**.
- Gates: install/generate/typecheck/build/lint exit 0; lint **0 erros / 100 warnings**;
  testes **215/215, 43 arquivos** (2ª rodada completa; 1ª rodada 214/215 com flake
  de timeout no teste N10 demo-flow, re-provado 7/7 isolado e 215/215 na re-execução).
- Cobertura: **BLOQUEADA** — `@vitest/coverage-v8` não é dependência declarada.
- Audit: **36 vulnerabilidades (3 critical, 25 high, 8 moderate)** — 11 pacotes.
- Infra: Postgres 16.15 cluster `bgo` online em 127.0.0.1:5437 (bancos `bgo`,
  `bgo_abs01`; role `bgo`); Redis 7.4.0 em 127.0.0.1:6387 (PONG + SET/GET/DEL).

## Backlog de tarefas reabertas (para ABS02–ABS07)

- N11-T01 (G172, integração real) — depende de credencial autorizada (Marcelo).
- S13-T05 (pnpm audit) — **concluída nesta onda**; a remediação das 36 vulns é ABS06-T06.
- S14-T02 (homologação Windows) — depende do Windows do Marcelo.
- PARCIAIS (10): G01-T05 (logs perdidos), G03-T04 (migrate deploy P1001),
  G04-T02/T07 (Windows), A06-T01/T08 (rig GLB, preload), A07-T04/T07/T08
  (foco, 49 controles, menu mobile), N09-T06 (tema claro, decisão Marcelo).
  Detalhe na MATRIZ-128 e no RELATORIO da T02.

## Bloqueios reais

| # | Bloqueio | Evidência |
|---|---|---|
| B-ABS01-01 | `feat/onda-16` não reconciliável: 0 ocorrências nos artefatos; sem `.git` | ABS01-T03 |
| B-ABS01-02 | Cobertura não mensurável sem adicionar `@vitest/coverage-v8` | ABS01-T04 |
| B-ABS01-03 | `pnpm audit --prod` (120 s) sem saída; `npm audit` ENOLOCK (sem package-lock) — contornado com `pnpm audit` (300 s) | ABS01-T05 |
| B-ABS01-04 | `sudo -u postgres psql -h 127.0.0.1` trava pedindo senha (host scram-sha-256) — usar socket local ou role `bgo` + PGPASSWORD | ABS01-T06 |
| Herdados | B1 (P1001), B2 (Windows), B3/G172, B4 (sem Docker/auditor/credenciais), B5 (sem CI) — sem alteração | RELATORIO-TECNICO-FINAL §5 |

## Handoff para a ABS02

- Próxima onda: ABS02 (ondas 16–17: agentTask em steps + embeddings/memória/
  avaliações). Plano completo em `ABS01-T07/RELATORIO.md` e `MATRIZ-64.csv`.
- A ABS02 parte do roadmap (`docs/roadmap-onda-16-30.md`) e da base final —
  **não** de commits presumidos da `feat/onda-16` (ver T03).
- Infra pronta para a ABS06: cluster PG `bgo:5437` + Redis `6387`
  (`ABS01-T06/infra-bgo.sh`); instância Redis de prova em `/tmp/abs01-redis`.
- Antes de editar, a ABS02 deve atualizar `evidencias/ABSOLUTE/LOCK.json`
  (dono da onda) e preencher `HANDOFF.md`.
- **Nada nesta onda é GO.** G4 (auditor independente) e G7 (Marcelo) seguem
  pendentes; Windows real não homologado.
