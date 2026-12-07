# ABS04-T07 — Docs e gates das ondas 21/22 — RELATÓRIO

Data: 2026-12-06. Estado: **VALIDADA**.

## Docs

- `docs/onda-21/RELATORIO.md` — critérios de aceite da Onda 21 com evidências,
  definições do funil/cohort/tempo, pendências (PDF, séries temporais).
- `docs/onda-22/RELATORIO.md` — critérios da Onda 22, gaps corrigidos,
  exceções intencionais e limitações registradas.
- `evidencias/ABSOLUTE/MATRIZ-64.csv` — 8 linhas ABS04-T01..T08:
  `a-definir/PENDENTE` → `ABS04-coordenador/VALIDADA` (diff de 8 linhas,
  CRLF preservado).
- Relatórios por tarefa: `evidencias/ABSOLUTE/ABS04/ABS04-T01/` a `ABS04-T06/`
  (`RELATORIO.md` em cada).

## Gates (números reais, logs brutos nesta pasta)

| Gate | Resultado | Log |
|---|---|---|
| typecheck | exit 0 | `typecheck.log` |
| lint | exit 0 — **0 erros / 95 warnings** (idêntico ao baseline ABS03; nenhum warning nos arquivos novos) | `lint.log` |
| testes | **384/384, 64 arquivos** (baseline 308 + **76 novos**) | `test.log` |
| build | exit 0 | `build.log` |
| Playwright | **18/18** (jornada T06, navegador real) | `ABS04-T06/pw-abs04-journey.json` |

Novos testes: analytics 8, RBAC 5, workspace-config 4, cross-tenant Prisma 5,
API ABS04 53 (52 + 1 `GET /api/cadences`), E2E jornada 1 = **76**.

## Regressões encontradas e corrigidas NESTA onda (P0, resolvidas aqui)

1. `POST /api/opportunities/:id/cadence` devolve 201, não 200 — o teste novo
   da T06 assertava 200. Corrigido o teste (201 é o correto).
2. `apps/web/src/onda21-views.tsx` usava `var(--red)` e `var(--surface-muted)`,
   inexistentes no `:root` — o teste `aurora-design-system` reprovou.
   Corrigido para `var(--danger)` e `var(--surface-alt)`.
3. Primeira execução completa: 382/384 (os 2 itens acima). Re-execução após
   as correções: **384/384**.

## Observações de infra

- `pnpm` 12.18.0 presente no PATH nesta onda (B-ABS03-01 não se repetiu).
- Flake conhecido do ioredis ("Connection is closed" no teardown): **0
  ocorrências** nesta execução.
- Flake conhecido da porta 5446 (`EADDRINUSE` entre arquivos PGlite em
  paralelo, visto no baseline desta onda): o novo teste Prisma usa a porta
  dedicada **5450**; a suíte completa passou sem colisão.
