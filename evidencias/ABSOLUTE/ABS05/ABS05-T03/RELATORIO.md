# ABS05-T03 — Onda 25: enriquecimento e verificação de dados — RELATÓRIO

Data: 2026-12-06. Estado: **VALIDADA**.

## O que foi feito

- `packages/commercial/src/enrichment.ts`:
  - `verifyDomain`: HTTP GET com timeout 5 s; `robots.txt` respeitado (`Disallow` bloqueia).
    **Modo seguro por padrão**: só domínios sintéticos/locais (`.example`, `.test`, `.localhost`,
    `127.0.0.1`) geram fetch real; qualquer outro retorna `skipped_unsafe` sem requisição.
    A API recusa `allowUnsafe: true` (403). Nenhum bypass de CAPTCHA.
  - `extractPublicSignals`: site ativo, e-mails genéricos (`mailto:`), redes sociais linkadas.
  - `dossierCompleteness`: 10 campos, pesos somam 100, faltantes explícitos.
  - `buildConfidenceMap` / `exportDossierWithConfidence`: confiança `verified | inferred |
    missing` por campo, carregada na exportação (`_confidence`).
- API: `POST /api/enrichment/verify-domain`, `POST /api/enrichment/dossier`;
  `GET /api/commercial/dossier/:id` agora inclui `_confidence` e `_completeness`.
- UI: `apps/web/src/onda23-views.tsx` (aba "Enriquecimento"): verificação de domínio, avaliação
  de dossiê com lista de confiança colorida (verified = verde, inferred = dourado,
  missing = vermelho), fonte CNPJ e dry-runs.

## Testes

- `tests/unit/abs05-enrichment.test.ts` (8 testes: skipped_unsafe sem fetch, robots, site ativo
  + sinais, timeout, completude, confiança, exportação) + 2 testes de API.
- Detalhe em `docs/onda-25/RELATORIO.md`.

## Commit

- `bb122b9` (T03) + `6ec71a5` (fiação API/UI).
