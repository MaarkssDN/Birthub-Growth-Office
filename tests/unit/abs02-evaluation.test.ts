import { describe, expect, it } from "vitest";
import {
  AiGateway,
  scoreAgentOutput,
  detectPromptRegression,
  runPromptAB,
  EVALUATION_RUBRIC_VERSION,
  type BenchmarkReport,
} from "@bgo/ai";

function reportWith(overrides: Partial<BenchmarkReport> & { results: BenchmarkReport["results"] }): BenchmarkReport {
  return {
    id: "bench-x",
    generatedAt: new Date().toISOString(),
    dossierId: "bench-dossier-sintetico-v1",
    simulated: true,
    model: "meridian.qualify.v1",
    ranking: [],
    notes: [],
    ...overrides,
  };
}

describe("ABS02-T06 — avaliação de qualidade (rubrica versionada)", () => {
  it("saída válida do scout (schema+claims+tom) passa com total alto", () => {
    const s = scoreAgentOutput({
      agentId: "scout",
      output: JSON.stringify({ sources: ["Receita Federal"], signals: ["presença digital"] }),
      parsed: { sources: ["Receita Federal"], signals: ["presença digital"] },
      approvedClaims: ["claim-a"],
      claimRefs: ["claim-a"],
    });
    expect(s.rubricVersion).toBe(EVALUATION_RUBRIC_VERSION);
    expect(s.total).toBe(1);
    expect(s.passed).toBe(true);
    expect(s.issues).toHaveLength(0);
  });

  it("promessa comercial zera claims e reprova", () => {
    const s = scoreAgentOutput({
      agentId: "beacon",
      output: "Temos garantia de 30% de desconto para você!",
      approvedClaims: ["claim-a"],
    });
    expect(s.claims).toBe(0);
    expect(s.passed).toBe(false);
    expect(s.issues.some((i) => i.includes("promessa comercial"))).toBe(true);
  });

  it("claimRefs fora dos aprovados penaliza claims", () => {
    const s = scoreAgentOutput({
      agentId: "beacon",
      output: "Olá, apresentação institucional do Birthub Growth Office.",
      approvedClaims: ["claim-a"],
      claimRefs: ["claim-nao-aprovado"],
    });
    expect(s.claims).toBe(0.5);
    expect(s.issues.some((i) => i.includes("fora dos aprovados"))).toBe(true);
  });

  it("PII vazada na saída zera o tom", () => {
    const s = scoreAgentOutput({
      agentId: "beacon",
      output: "Olá, fale com joao@empresa.com.br para detalhes da proposta comercial.",
    });
    expect(s.tone).toBe(0);
    expect(s.issues.some((i) => i.includes("PII"))).toBe(true);
  });

  it("schema inválido do scout reprova", () => {
    const s = scoreAgentOutput({
      agentId: "scout",
      output: JSON.stringify({ nada: true }),
      parsed: { nada: true },
    });
    expect(s.schema).toBe(0);
    expect(s.passed).toBe(false);
  });
});

describe("ABS02-T06 — detecção de regressão de prompt por benchmark", () => {
  it("queda de qualidade além do limiar é regressão; melhora não é", () => {
    const base = reportWith({
      results: [
        { providerId: "mock", providerName: "mock", providerType: "mock", status: "success", simulated: true, latencyMs: 5, tokensIn: 0, tokensOut: 0, costUnits: 0, costBrl: 0, schemaValid: true, qualityScore: 1 },
      ],
    });
    const worse = reportWith({
      results: [
        { providerId: "mock", providerName: "mock", providerType: "mock", status: "success", simulated: true, latencyMs: 5, tokensIn: 0, tokensOut: 0, costUnits: 0, costBrl: 0, schemaValid: true, qualityScore: 0.5 },
      ],
    });
    const better = reportWith({
      results: [
        { providerId: "mock", providerName: "mock", providerType: "mock", status: "success", simulated: true, latencyMs: 5, tokensIn: 0, tokensOut: 0, costUnits: 0, costBrl: 0, schemaValid: true, qualityScore: 1 },
      ],
    });
    const r1 = detectPromptRegression(base, worse);
    expect(r1.hasRegression).toBe(true);
    expect(r1.regressions[0]!.metric).toBe("qualityScore");
    expect(r1.regressions[0]!.delta).toBe(-0.5);
    expect(detectPromptRegression(base, better).hasRegression).toBe(false);
  });

  it("perda de schema-validity é regressão mesmo sem queda de qualidade", () => {
    const base = reportWith({
      results: [
        { providerId: "mock", providerName: "mock", providerType: "mock", status: "success", simulated: true, latencyMs: 5, tokensIn: 0, tokensOut: 0, costUnits: 0, costBrl: 0, schemaValid: true, qualityScore: 0.75 },
      ],
    });
    const cur = reportWith({
      results: [
        { providerId: "mock", providerName: "mock", providerType: "mock", status: "success", simulated: true, latencyMs: 5, tokensIn: 0, tokensOut: 0, costUnits: 0, costBrl: 0, schemaValid: false, qualityScore: 0.75 },
      ],
    });
    const r = detectPromptRegression(base, cur);
    expect(r.hasRegression).toBe(true);
    expect(r.regressions.some((x) => x.metric === "schemaValid")).toBe(true);
  });
});

describe("ABS02-T06 — A/B de prompts com tráfego supervisionado", () => {
  it("sem supervisão o vencedor NÃO é recomendado para aplicação", async () => {
    const gw = new AiGateway({}, {});
    const res = await runPromptAB({
      gateway: gw,
      agentId: "scout",
      promptAVersion: "prompt-v1",
      promptBVersion: "prompt-v1",
      inputs: [{ company: "Empresa Sintética Alfa LTDA" }],
      supervised: false,
    });
    expect(res.supervised).toBe(false);
    expect(res.winner).toBe("tie");
    expect(res.recommendation).toMatch(/NÃO aplicado/);
  });

  it("com supervisão e empate, mantém o prompt atual", async () => {
    const gw = new AiGateway({}, {});
    const res = await runPromptAB({
      gateway: gw,
      agentId: "scout",
      promptAVersion: "prompt-v1",
      promptBVersion: "prompt-v1",
      inputs: [{ company: "Empresa Sintética Alfa LTDA" }, { company: "Beta Analytics S.A." }],
      supervised: true,
    });
    expect(res.supervised).toBe(true);
    expect(res.promptA.runs).toBe(2);
    expect(res.promptB.runs).toBe(2);
    expect(res.recommendation).toMatch(/manter prompt atual/);
  });
});
