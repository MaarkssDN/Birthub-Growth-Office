# Onda 25 — Enriquecimento e verificação de dados — RELATÓRIO (ABS05-T03)

Data: 2026-12-06. Estado: **VALIDADA**.

## Critérios de aceite

| Critério | Estado | Evidência |
|---|---|---|
| Verificação de domínio/site (HTTP HEAD/GET com timeout, robots respeitado) | ✅ | `packages/commercial/src/enrichment.ts` (`verifyDomain`: timeout 5 s, `robots.txt` com `Disallow` bloqueia) + `POST /api/enrichment/verify-domain` |
| Detecção de sinais públicos | ✅ | `extractPublicSignals`: site ativo, e-mails genéricos (`mailto:`), redes sociais linkadas |
| Score de completude do dossiê (campos faltantes explícitos) | ✅ | `dossierCompleteness` (10 campos, pesos somam 100) |
| Confiança por campo `verified \| inferred \| missing` visível na UI e na exportação | ✅ | `buildConfidenceMap` + `exportDossierWithConfidence` (`_confidence` no dossiê); UI em `apps/web/src/onda23-views.tsx` (aba "Enriquecimento": verified = verde, inferred = dourado, missing = vermelho); `GET /api/commercial/dossier/:id` inclui `_confidence` + `_completeness` |

## Modo seguro (decisão de segurança)

Por padrão, **só domínios sintéticos/locais** (`.example`, `.test`, `.localhost`, `127.0.0.1`)
são verificados com fetch real. Qualquer outro domínio retorna `skipped_unsafe` **sem nenhuma
requisição**. `allowUnsafe: true` é recusado pela API (403) — exige autorização explícita fora
desta missão. Nenhum bypass de CAPTCHA existe no código.

## Testes

- `tests/unit/abs05-enrichment.test.ts` (8 testes: skipped_unsafe sem fetch, robots bloqueando,
  site ativo + sinais, timeout, completude, confiança, exportação) + API (2 testes).
