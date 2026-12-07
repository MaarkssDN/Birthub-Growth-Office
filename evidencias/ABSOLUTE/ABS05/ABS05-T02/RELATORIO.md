# ABS05-T02 — Onda 24: biblioteca de conteúdo e claims — RELATÓRIO

Data: 2026-12-06. Estado: **VALIDADA**.

## O que foi feito

- `packages/commercial/src/claims-library.ts` (`ClaimsLibrary` + `MemoryClaimsLibraryStore`):
  - CRUD de claims com workflow `draft → review → approved | rejected` (transições inválidas
    rejeitadas; `rejected` registra motivo e volta a `draft`).
  - Templates versionados por persona/oferta/canal (`OutreachTemplate`).
  - **Versionamento imutável**: edição cria nova versão; a anterior vai para `history`.
    Claim/template `approved` não aceita edição direta.
  - `buildBeaconDraft`: rascunho = template **aprovado** + dados do dossiê; bloqueia quando o
    template não está aprovado, quando qualquer claim referenciada não está aprovada, ou quando
    falta campo do dossiê. A peça rastreia `templateKey`, `templateVersion`, `claimKeys` e
    `claimVersions`.
  - `diffTemplateVersions` (added/removed/unchanged, linha a linha).
- Rotas: `GET/POST /api/claims`, `POST /api/claims/:key/transition`, `POST /api/claims/:key/update`,
  `GET/POST /api/templates`, `POST /api/templates/:key/transition`, `GET /api/templates/:key/diff`,
  `POST /api/beacon/draft` (422 quando bloqueada).

## Gates provados

- Zero claim `PENDENTE_DE_VALIDACAO` em rascunho (teste de bloqueio com template em draft e
  com claim pendente na aprovação do template).
- Auditor 403 em todas as mutações novas (guarda global, testado na API).

## Testes

- `tests/unit/abs05-claims.test.ts` (10 testes) + API (fluxo completo, bloqueio 422, diff).
- Detalhe em `docs/onda-24/RELATORIO.md`.

## Commit

- `6905cff` (T02) + `6ec71a5` (fiação API).
