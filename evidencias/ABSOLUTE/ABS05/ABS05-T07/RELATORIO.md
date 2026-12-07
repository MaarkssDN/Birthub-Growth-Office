# ABS05-T07 — Docs e gates das ondas 23–26 (+27 parcial) — RELATÓRIO

Data: 2026-12-06. Estado: **VALIDADA**.

## Docs

- `docs/onda-23/RELATORIO.md` — spike CNPJ (viabilidade, registro de fonte, filtros, veredito PLANEJADO).
- `docs/onda-24/RELATORIO.md` — claims/templates, gates do Beacon, versionamento imutável.
- `docs/onda-25/RELATORIO.md` — verificação de domínio em modo seguro, sinais, completude, confiança.
- `docs/onda-26/RELATORIO.md` — canais dry-run, gates de envio, supressão, rate-limit.
- `docs/onda-27/RELATORIO.md` + `docs/onda-27/RUNBOOK.md` — escala/observabilidade parcial + runbook.
- `evidencias/ABSOLUTE/MATRIZ-64.csv` — 8 linhas ABS05-T01..T08: `a-definir/PENDENTE` →
  `ABS05-coordenador/VALIDADA` (CRLF preservado).
- Relatórios por tarefa: `evidencias/ABSOLUTE/ABS05/ABS05-T01/` a `ABS05-T06/` (`RELATORIO.md` em cada).

## Gates (números reais, logs brutos nesta pasta)

| Gate | Resultado | Log |
|---|---|---|
| typecheck | exit 0 | `typecheck.log` |
| lint | exit 0 — **0 erros / 95 warnings** (idêntico ao baseline ABS04; zero warnings novos — 2 warnings meus foram removidos: import não usado em `app.ts`, `beforeEach` não usado no teste de API) | `lint.log` |
| testes | **435 passed / 0 failed / 9 skipped (444), 70 arquivos** em execução completa + **9/9 isolado** no arquivo flake (ver abaixo) | `test.log`, `test-abs03-isolated.log` |
| build | exit 0 | `build.log` |
| baseline (pré-onda, árvore intacta) | 383/384 — 1 falha = flake conhecido `EADDRINUSE 127.0.0.1:5446` (pglite-persistence), documentado na ABS04 | `test-baseline.log` |

Novos testes: CNPJ 5, claims 10, enriquecimento 8, canais 7, observabilidade 9,
rate-limit/identidade 9, API ABS05 12 = **60** (384 + 60 = 444).

## Regressões / flakes (nenhuma regressão P0)

1. **Flake de porta no run completo**: `tests/api/abs03-api.test.ts` falhou na coleta com
   `Port 6392 already in use` (redis-memory-server, colisão entre arquivos em paralelo) —
   9 testes ficaram `skipped` no run completo. **Re-execução isolada: 9/9 passed**
   (`test-abs03-isolated.log`). Não é regressão: nenhum arquivo da ABS03 foi tocado; o
   flake é da mesma família do `EADDRINUSE 5446` já documentado na ABS04.
2. **Baseline 383/384**: o flake `EADDRINUSE 5446` (pglite-persistence) apareceu no baseline
   pré-onda e **não** apareceu no run final — passou no run completo.
3. **Correções durante a onda** (antes dos gates finais, sem P0 em produção):
   - `recordAudit` no gate de identidade publicava `audit.denied.v1` sem `reason` no payload
     do evento → `publishEvent: false` (o registro append-only permanece).
   - Regex de placeholders do Beacon não casava `:` (`{{claim:...}}`) → incluído `:` e `-`.
   - `exactOptionalPropertyTypes`: `approvedBy: undefined` explícito → omitido por desestruturação.
   - Web: narrowing de `dashboard.data` no callback do map → linhas materializadas antes do return.
   - Lint: 2 warnings novos removidos (import e `beforeEach` não usados).

## Observações de infra

- PG **17.5** em 127.0.0.1:5437 + Redis **7.4.0** em 127.0.0.1:6387 (PONG), verificados pelo
  novo `scripts/infra-bgo-pg17.sh status`. Incidente B-ABS04-01 registrado (16.15 → 17.5).
- `pnpm` 12.18.0 presente no PATH (B-ABS03-01 não se repetiu).
- Flake ioredis "Connection is closed" no teardown: **0 ocorrências** nesta onda.
