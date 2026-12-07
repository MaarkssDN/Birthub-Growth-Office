# ABS04-T05 — UI de cadência/LGPD/analytics — RELATÓRIO

Data: 2026-12-06. Estado: **VALIDADA**.

## O que foi implementado

- `apps/web/src/onda21-views.tsx` (novo):
  - `AnalyticsView` — funil com barras (largura proporcional a importadas,
    `data-testid="funnel-bar-<estágio>"`), aviso vermelho se a reconciliação
    falhar, tabelas por origem / por agente / por provider (com badge
    SIMULADO / misto / real), cohort semanal, tempo médio por estágio
    (média/mediana em horas, intervalos abertos), botão de exportação CSV
    (fetch com Bearer token + download de blob).
  - `CadenceLgpdView` — relatório semanal de cadência, lista de cadências
    por oportunidade (estado + próximo follow-up), visão de consentimento/
    LGPD (select de lead → consentimento por canal; retenção; purges
    auditados; config do workspace com providers permitidos e orçamentos).
  - Estados vazios mostram "sem dados" — nenhum número inventado; todos os
    dados vêm dos endpoints novos.
- `apps/web/src/api.ts` — `analyticsFunnel`, `analyticsCohort`,
  `analyticsStageTimes`, `cadenceReport`, `cadences`, `opportunityCadence`,
  `privacyRetention`, `privacyPurges`, `leadConsent`, `workspaceConfig`.
- `apps/web/src/App.tsx` — abas `Analytics` e `Cadência / LGPD`
  (`#/analytics`, `#/cadence_lgpd`, deep-link por hash herdado).
- Nova rota `GET /api/cadences` (lista única do workspace): a primeira versão
  da view fazia um GET por oportunidade e tomava 404 para cada oportunidade
  sem cadência, poluindo o console do navegador — corrigido aqui (a rota
  individual continua existindo para leitura pontual).

## Validação (evidência)

- `apps/web` typecheck exit 0; eslint 0 erros (warnings pré-existentes).
- Playwright `scripts/pw-abs04-journey.mjs`: 18/18 — ver `ABS04-T06/`.
  Screenshots: `ABS04-T06/pw-analytics.png`, `ABS04-T06/pw-cadence-lgpd.png`.
- Nenhum dado simulado na UI: com seed vazio, as tabelas mostram "sem dados".
