# ABS08-T07 — Relatório final de vulnerabilidades (dependências)

- Data da re-rodagem: 2026-12-07 07:04:37Z (ver `audit-data.txt`)
- Comando: `pnpm audit` (todas as dependências, sem `--prod`), na árvore de trabalho
- Log bruto: `pnpm-audit.log` (nesta pasta)

## Resultado — 0 vulnerabilidades

```
No known vulnerabilities found
```

Exit code: 0.

## Histórico

| momento | vulnerabilidades | evidência |
|---|---|---|
| ABS01-T05 (baseline, 2026-12-06) | **36** (3 critical, 25 high, 8 moderate, 0 low) | `evidencias/ABSOLUTE/ABS01/ABS01-T05/RELATORIO-VULNERABILIDADES-BASELINE.md` |
| ABS06-T06 (remediação, 2026-12-06) | **0** | `evidencias/ABSOLUTE/ABS06/ABS06-T06/RELATORIO.md` (gates 20261206T210503Z) |
| ABS07 (gates, 2026-12-06) | **0** | gates ABS07 |
| ABS08-T01 run 1 (2026-12-07 05:10Z) | **0** | `evidencias/ABSOLUTE/ABS08/ABS08-T01/gates/gates-20261207T051033Z.md` |
| ABS08-T01 run 2 (2026-12-07 06:03Z) | **0** | `evidencias/ABSOLUTE/ABS08/ABS08-T01/gates/gates-20261207T060302Z.md` |
| ABS08-T01 run 3 (2026-12-07 06:20Z) | **0** | `evidencias/ABSOLUTE/ABS08/ABS08-T01/gates/gates-20261207T062057Z.md` |
| ABS08-T07 re-rodagem (2026-12-07 07:04Z) | **0** | `pnpm-audit.log` (nesta pasta) |

## Escopo e limites

- `pnpm audit` cobre as dependências declaradas no `pnpm-lock.yaml`
  (inclui dev). Não cobre: código próprio, segredos, configuração de
  deploy, nem o conteúdo dos binários Prisma/Redis locais.
- A remediação ABS06 (36 → 0) foi por atualização de dependências; nenhum
  `pnpm audit --fix` foi aplicado nesta onda — o lockfile não mudou na ABS08
  salvo as alterações já presentes desde as ondas ABS02–ABS07.
- O gate `bgo-gates.sh` exige 0 vulnerabilidades em qualquer severidade
  (bloqueante); passou nos 3 runs da ABS08-T01 e na re-rodagem desta tarefa.

## Status

ABS08-T07 (auditoria de dependências): **VALIDADA — 0 vulnerabilidades**.
