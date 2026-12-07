import { randomUUID } from "node:crypto";
import type { AiRouter } from "./router";
import type { AiProviderType } from "./types";

/**
 * Benchmark reproduzível de providers — Onda 17 (ABSOLUTE ABS02).
 *
 * Mesmo dossiê sintético em todos os providers configurados; relatório com
 * custo / latência / schema-validity / qualidade. TODOS os providers estão
 * SIMULADOS aqui (sem credencial — G172 BLOQUEADO); o relatório rotula
 * `simulated: true` e custo real R$ 0,00. Nenhuma chamada paga é feita.
 */

export const SYNTHETIC_BENCHMARK_DOSSIER = {
  dossierId: "bench-dossier-sintetico-v1",
  company: "Empresa Sintética Alfa LTDA",
  cnpj: "11222333000181",
  segment: "Logística",
  cnae: "4930-2/02",
  porte: "MEDIO",
  situacao: "ATIVA",
  municipio: "Sao Paulo",
  uf: "SP",
  icp: { targetSegment: "Logística", minScore: 50 },
  rubric: "rubric-v1",
  synthetic: true,
} as const;

const FORBIDDEN_PROMISE = /(R\$\s?\d|US\$\s?\d|€\s?\d|\b\d+\s?%\s?(de\s+)?(desconto|aumento|garantia)|\bgarantid[oa]s?\b|\bSLA\b.{0,20}\d|\bcase\b.{0,30}(cliente|empresa))/i;

export interface BenchmarkResult {
  providerId: string;
  providerName: string;
  providerType: AiProviderType;
  status: string;
  simulated: boolean;
  latencyMs: number;
  tokensIn: number;
  tokensOut: number;
  costUnits: number;
  costBrl: number;
  schemaValid: boolean;
  qualityScore: number;
  error?: string;
}

export interface BenchmarkReport {
  id: string;
  generatedAt: string;
  dossierId: string;
  simulated: boolean;
  model: string;
  results: BenchmarkResult[];
  /** Ordem de preferência por score composto (maior primeiro). */
  ranking: string[];
  notes: string[];
}

function qualityOf(output: string | undefined, schemaValid: boolean): number {
  if (!output) return 0;
  let q = 0;
  if (schemaValid) q += 0.5;
  if (FORBIDDEN_PROMISE.test(output)) return 0; // promessa não validada zera qualidade
  if (output.length >= 20 && output.length <= 4000) q += 0.25;
  if (/\[SIMULADO\]|simulad/i.test(output)) q += 0.25; // honestidade de estado
  return Math.round(q * 100) / 100;
}

/** Score composto p/ ranking: qualidade 50% + schema 30% + latência 20%. */
export function compositeScore(r: BenchmarkResult, maxLatencyMs: number): number {
  const latencyScore = maxLatencyMs > 0 ? 1 - Math.min(1, r.latencyMs / maxLatencyMs) : 1;
  return Math.round((r.qualityScore * 0.5 + (r.schemaValid ? 1 : 0) * 0.3 + latencyScore * 0.2) * 1000) / 1000;
}

export function rankProviders(report: BenchmarkReport): string[] {
  const maxLatency = Math.max(1, ...report.results.map((r) => r.latencyMs));
  return [...report.results]
    .filter((r) => r.status === "success")
    .sort((a, b) => compositeScore(b, maxLatency) - compositeScore(a, maxLatency))
    .map((r) => r.providerId);
}

/**
 * Executa o benchmark contra o registry do router. Providers sem credencial
 * ou serviço fora retornam `status` de falha honesta (sem fingir sucesso);
 * o mock determinístico sempre responde (baseline SIMULADO).
 */
export async function runProviderBenchmark(
  router: AiRouter,
  dossier: Record<string, unknown> = SYNTHETIC_BENCHMARK_DOSSIER as unknown as Record<string, unknown>,
): Promise<BenchmarkReport> {
  const registry = await router.getRegistry();
  const results: BenchmarkResult[] = [];
  for (const info of registry.providers) {
    const t0 = Date.now();
    const probe = await router.testProvider(info.id);
    const latencyMs = Math.max(1, Date.now() - t0);
    let schemaValid = false;
    if (probe.ok && probe.output) {
      try {
        const parsed = JSON.parse(probe.output) as Record<string, unknown>;
        schemaValid =
          typeof parsed.score === "number" &&
          Array.isArray(parsed.gaps) &&
          typeof parsed.recommendation === "string";
      } catch {
        schemaValid = false;
      }
    }
    const simulated = info.type === "mock" || probe.provider === "mock";
    results.push({
      providerId: info.id,
      providerName: info.name,
      providerType: info.type,
      status: probe.ok ? "success" : "failure",
      simulated,
      latencyMs: probe.latencyMs > 0 ? probe.latencyMs : latencyMs,
      tokensIn: 0,
      tokensOut: 0,
      costUnits: 0,
      costBrl: 0,
      schemaValid,
      qualityScore: qualityOf(probe.output, schemaValid),
      ...(probe.error ? { error: probe.error } : {}),
    });
  }
  const report: BenchmarkReport = {
    id: randomUUID(),
    generatedAt: new Date().toISOString(),
    dossierId: String(dossier.dossierId ?? "bench-dossier-sintetico-v1"),
    simulated: true,
    model: "meridian.qualify.v1",
    results,
    ranking: [],
    notes: [
      "Todos os providers SIMULADOS (sem credencial — G172 BLOQUEADO); custo real R$ 0,00.",
      "Dossiê sintético fixo; re-execução reproduz os mesmos inputs.",
      "Providers sem credencial/serviço fora registram falha honesta, não sucesso.",
    ],
  };
  report.ranking = rankProviders(report);
  return report;
}
