# ABS02-T04 — Benchmark de providers + router por scores (Onda 17) — RELATÓRIO

Data: 2026-12-06. Executor-coordenador ABS02.

## Implementado

- `packages/ai/src/benchmark.ts`: `runProviderBenchmark(router)` — mesmo
  dossiê sintético fixo (`bench-dossier-sintetico-v1`) em todos os providers
  do registry; mede latência, custo (sempre R$ 0,00), schema-validity (JSON
  com score/gaps/recommendation) e qualidade (heurística: schema + ausência
  de promessa + honestidade `[SIMULADO]`). Relatório com ranking por score
  composto (qualidade 50% + schema 30% + latência 20%).
- Todos os providers **SIMULADOS** aqui (sem credencial — G172 BLOQUEADO);
  o relatório rotula `simulated: true`. Providers sem credencial/serviço
  fora registram **falha honesta**, não sucesso fingido.
- Router (`packages/ai/src/router.ts`): `applyBenchmark(report)` reordena
  por score (mock sempre por último, rede de segurança);
  `setPriority()` manual continua acima (benchmark não sobrescreve);
  `clearManualPriority()` restaura o benchmark; `getBenchmarkScores()` expõe
  os scores; `getEffectivePriority()` = manual > benchmark > padrão.

## Evidência (execução real do benchmark, via teste)

- `tests/unit/abs02-benchmark-router.test.ts`: 5 testes PASS.
  - Relatório: 7 providers; mock `success` (schema válido, qualidade > 0,5);
    groq/gemini/openrouter/cloudflare `failure` com erro (sem credencial);
    ranking determinístico entre re-execuções; `ranking[0] = mock`.
  - Router: relatório sintético com groq (qualidade 1,0) > ollama (0,5)
    reordena a frente para groq; manual vence; clear restaura.

## Estado

**VALIDADA.**
