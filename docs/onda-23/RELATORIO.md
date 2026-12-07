# Onda 23 — Fontes empresariais oficiais — RELATÓRIO (ABS05-T01)

Data: 2026-12-06. Estado: **conector PLANEJADO** (spike concluído, ingestão não executada).

## Critérios de aceite

| Critério | Estado | Evidência |
|---|---|---|
| Avaliar tamanho/viabilidade da base CNPJ aberta SEM baixar a base inteira | ✅ | Spike com metadados documentados + HEAD remoto (ver abaixo) |
| Registro de fonte com licença, data de corte e finalidade | ✅ | `packages/commercial/src/cnpj-source.ts` (`CNPJ_SOURCE_REGISTRY`) + `GET /api/cnpj/source` |
| Filtros server-side por CNAE/UF/município antes de materializar empresas | ✅ | `cnpjRowMatchesFilter` / `filterAndDedupCnpjRows` + `POST /api/cnpj/filter` |
| Dedup contra CSV existente | ✅ | `dedupCnpjBatch` (por CNPJ normalizado, dígitos verificadores) |
| Proveniência por lote preservada | ✅ | `CnpjBatchProvenance` (sourceId, cutoffMonth, filtro, zipFile, contagens) |

## Spike de viabilidade (números documentados, não medidos localmente)

- Fonte: Portal de Dados Abertos (dados.gov.br), conjunto "Cadastro Nacional da Pessoa Jurídica — CNPJ";
  arquivos em `arquivos.receitafederal.gov.br/dados/cnpj/dados_abertos_cnpj/` (pastas `AAAA-MM`, mensal).
  Última extração registrada no portal: **16/11/2026**. Base legal: Decreto nº 8.777/2016.
- Tamanho documentado (relatos técnicos públicos, out/2026): **37 arquivos ZIP, ~8 GB compactados,
  ~27 GB de CSV descompactado, ~73 milhões de estabelecimentos**; o arquivo de estabelecimentos é o
  mais pesado (10 partes, até 2,3 GB compactados cada). Re-download integral a cada mês.
- Verificação local nesta VM (2026-12-06 19:14–19:15 UTC): `HEAD` no diretório base e na pasta
  `2026-11/` retornou **HTTP 404 através do proxy de egresso** — a listagem remota não é alcançável
  daqui. **0 bytes baixados.**

## Veredito

Ingestão integral **INVIÁVEL nesta missão** (sem motor colunar, sem download confiável daqui,
re-download mensal de ~8 GB). Caminho viável documentado: streaming por fatia filtrada (uma UF +
CNAE por vez, parse linha a linha com o layout oficial `;`, sem materializar a base). O conector
nasce **PLANEJADO**: registro, filtros, dedup e proveniência implementados e testados
(`tests/unit/abs05-cnpj.test.ts`, 5 testes); a ingestão real só acontece quando uma fatia for
autorizada e o download verificado. Nenhum dado de empresa real foi inventado — os testes usam
apenas CNPJs sintéticos já presentes no seed do projeto.

## Pendências

- Ingestão real de uma fatia filtrada (fora desta onda; exige download verificado + decisão do Marcelo).
- Parser completo do layout oficial (o atual extrai só os campos que o conector usa).
