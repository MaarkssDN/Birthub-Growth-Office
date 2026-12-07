# ABS05-T01 — Onda 23: spike de viabilidade de fonte CNPJ aberta — RELATÓRIO

Data: 2026-12-06. Estado: **VALIDADA** (spike concluído; conector em modo PLANEJADO).

## O que foi feito

- `packages/commercial/src/cnpj-source.ts`: registro de fonte (`CNPJ_SOURCE_REGISTRY`) com
  licença (Decreto nº 8.777/2016), data de corte (2026-11; última extração no portal: 16/11/2026),
  finalidade, URLs do catálogo e do diretório de arquivos, tamanho documentado e sonda de alcance.
- Filtros server-side (`cnpjRowMatchesFilter`, `filterAndDedupCnpjRows`): CNAE (prefixo), UF,
  município (sem acento), só ATIVA por padrão — aplicados antes de materializar empresas.
- Dedup (`dedupCnpjBatch`) contra CNPJs existentes, com dígitos verificadores validados.
- Parser de uma linha do layout de estabelecimentos (`;`) + proveniência por lote
  (`CnpjBatchProvenance`).
- Rota `GET /api/cnpj/source` e `POST /api/cnpj/filter` (amostra ≤ 1000 linhas, sem download).

## Spike — evidência real (nada baixado)

- Tamanho documentado (fontes públicas, out/2026): 37 ZIPs, ~8 GB compactados, ~27 GB de CSV,
  ~73 milhões de estabelecimentos; estabelecimentos em 10 partes de até 2,3 GB compactados.
- Sonda local (2026-12-06 19:14–19:15 UTC): `HEAD` no diretório base e na pasta `2026-11/` →
  **HTTP 404 via proxy de egresso**; `downloadedBytes: 0`.
- **Veredito: ingestão integral INVIÁVEL nesta missão** (sem motor colunar, sem download
  confiável daqui, re-download mensal de ~8 GB). Caminho viável: streaming por fatia filtrada
  (uma UF + CNAE por vez). Conector nasce **PLANEJADO** — sem inventar dados da base.

## Testes

- `tests/unit/abs05-cnpj.test.ts` (5 testes) + 2 testes de API (`tests/api/abs05-api.test.ts`).
- Detalhe em `docs/onda-23/RELATORIO.md`.

## Commit

- `7dd24f2` (T01) + `6ec71a5` (fiação API).
