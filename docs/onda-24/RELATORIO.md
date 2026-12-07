# Onda 24 — Biblioteca de conteúdo e claims — RELATÓRIO (ABS05-T02)

Data: 2026-12-06. Estado: **VALIDADA**.

## Critérios de aceite

| Critério | Estado | Evidência |
|---|---|---|
| CRUD de `OfferClaim` com workflow draft → review → approved/rejected | ✅ | `packages/commercial/src/claims-library.ts` (`ClaimsLibrary`) + rotas `POST /api/claims`, `POST /api/claims/:key/transition`, `POST /api/claims/:key/update` |
| Templates de abordagem versionados por persona/oferta/canal | ✅ | `OutreachTemplate` + rotas `/api/templates*` |
| Beacon gera rascunho = template aprovado + dados do dossiê | ✅ | `buildBeaconDraft` + `POST /api/beacon/draft` |
| Claim não aprovada bloqueia a peça correspondente | ✅ | Gate na aprovação do template e na montagem do rascunho (erro 422 na API) |
| Diff de versões de template | ✅ | `diffTemplateVersions` + `GET /api/templates/:key/diff` |

## Regras implementadas

- **Zero claim `PENDENTE_DE_VALIDACAO` em rascunho**: o rascunho só é montado com template
  `approved` e claims `approved`; qualquer outra situação lança erro e a API responde 422.
- **Versionamento imutável**: editar claim/template cria nova versão; a anterior vai para
  `history` (preservada para auditoria). Claim/template `approved` não aceita edição direta.
- **Toda peça rastreia claims/templates usados**: `BeaconDraft` carrega `templateKey`,
  `templateVersion`, `claimKeys` e `claimVersions`.
- **Isolamento por workspace**: todas as operações filtram por `workspaceId` (testado).
- Transições inválidas (ex.: `draft → approved`) são rejeitadas; `rejected` registra motivo e
  permite voltar a `draft`.

## Testes

- `tests/unit/abs05-claims.test.ts` (10 testes) + `tests/api/abs05-api.test.ts` (fluxo completo
  via API, bloqueio 422, auditor 403 nas mutações novas, diff v1→v1).
