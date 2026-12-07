# ABS04-T06 — E2E jornadas Ondas 21+22 — RELATÓRIO

Data: 2026-12-06. Estado: **VALIDADA**.

## Vitest — `tests/e2e-mock/abs04-journey.test.ts` (1 teste)

Dois workspaces (duas instâncias de `buildApp`, cada uma com seu `Store` e
seus memory stores; o segundo com `workspaceId: ws_segundo`):

1. Funil por workspace sem vazamento: A `2/1/1/1/1`, B `1/1/1/1/1`,
   ambos `reconciliation.ok=true`.
2. Cohort de A: 1 semana, 1 promovida.
3. Auditor bloqueado em mutação (`POST /api/leads` → 403) nos dois workspaces;
   leitura (`GET /api/analytics/funnel`) → 200.
4. Exportação de A reconciliada: CSV contém `funil;importadas;2;` e NÃO
   contém `funil;importadas;3;` (não soma com B).
5. Config por workspace independente: A com `["groq"]`, B com default `[]`.
6. Auditoria por usuário: `http.put /api/workspace/config` de A está no audit
   log de A com ator `user:owner_1` e NÃO está no de B.

Resultado: 1/1 PASS.

## Playwright — `scripts/pw-abs04-journey.mjs` (18/18 PASS)

Pré-requisitos: API `127.0.0.1:4181` + Web `127.0.0.1:4180` em modo memória
(`BGO_PERSISTENCE=memory`, `BGO_SEED_OWNER_PASSWORD` sintética local),
Chrome for Testing 156 (`~/.cache/ms-playwright/chromium-1248`).
Seed via API: import CSV (2 empresas) → aprova Alfa → promove oportunidade.

```
PASS | login owner via API — HTTP 200
PASS | import CSV (2 empresas) — HTTP 200 imported=2
PASS | aprova empresa Alfa — HTTP 200
PASS | promove oportunidade — HTTP 201
PASS | analytics: funil visível
PASS | analytics: barra importadas em 100% — width=100%
PASS | analytics: tabela por origem
PASS | analytics: tabela cohort
PASS | analytics: tempo por estágio
PASS | analytics: números do seed no funil
PASS | analytics: export CSV baixa e marca SIMULADO — download ok
PASS | cadence_lgpd: lista de cadências
PASS | cadence_lgpd: retenção visível
PASS | cadence_lgpd: config do workspace visível
PASS | cadence_lgpd: oportunidade sem cadência é contada (sem 404 por item)
PASS | auditor: lê o funil no navegador
PASS | sem pageerrors
PASS | sem console errors exceto 401 pré-login (pré-existente) — 4x GET /api/auth/me → 401
```

Artefatos: `pw-abs04-journey.json`, `pw-abs04-journey.log`,
`pw-analytics.png`, `pw-cadence-lgpd.png`, `pw-export.csv` (nesta pasta).

Nota sobre os 401: checagem de sessão pré-login (`GET /api/auth/me` sem
token), duplicada pelo React StrictMode em dev (2 cargas × 2 = 4).
Comportamento pré-existente (`App.tsx` + `main.tsx`, intocados na ABS04);
o script atribui cada resposta >= 400 pelo método+path e só aceita esse
padrão — qualquer outro erro reprovaria. Os 404 da primeira execução
(um GET por oportunidade sem cadência) foram ELIMINADOS com a rota
`GET /api/cadences` — a segunda execução tem 0 respostas 404.
