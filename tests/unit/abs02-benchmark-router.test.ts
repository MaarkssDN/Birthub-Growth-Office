import { describe, expect, it } from "vitest";
import { AiRouter, runProviderBenchmark, compositeScore, rankProviders } from "@bgo/ai";

describe("ABS02-T04 — benchmark reproduzível de providers", () => {
  it("mesmo dossiê sintético em todos os providers; relatório rotula SIMULADO e custo R$ 0", async () => {
    const router = new AiRouter();
    const report = await runProviderBenchmark(router);
    expect(report.simulated).toBe(true);
    expect(report.dossierId).toBe("bench-dossier-sintetico-v1");
    expect(report.results.length).toBeGreaterThanOrEqual(7);
    for (const r of report.results) {
      expect(r.costBrl).toBe(0);
      expect(r.costUnits).toBe(0);
      expect(r.latencyMs).toBeGreaterThan(0);
    }
    const mock = report.results.find((r) => r.providerId === "mock")!;
    expect(mock.status).toBe("success");
    expect(mock.simulated).toBe(true);
    expect(mock.schemaValid).toBe(true);
    expect(mock.qualityScore).toBeGreaterThan(0.5);
    // providers sem credencial registram falha honesta, não sucesso fingido
    for (const id of ["groq", "gemini", "openrouter", "cloudflare"]) {
      const r = report.results.find((x) => x.providerId === id)!;
      expect(r.status).toBe("failure");
      expect(r.error).toBeTruthy();
    }
    expect(report.ranking[0]).toBe("mock");
    expect(report.notes.join(" ")).toMatch(/SIMULADOS/);
  });

  it("ranking é determinístico: mock primeiro (único sucesso)", async () => {
    const router = new AiRouter();
    const a = await runProviderBenchmark(router);
    const b = await runProviderBenchmark(router);
    expect(a.ranking).toEqual(b.ranking);
    expect(rankProviders(a)).toEqual(a.ranking);
  });

  it("compositeScore: schema válido + qualidade alta > latência alta", () => {
    const base = {
      providerId: "x", providerName: "x", providerType: "mock" as const, status: "success",
      simulated: true, tokensIn: 0, tokensOut: 0, costUnits: 0, costBrl: 0,
    };
    const good = { ...base, latencyMs: 50, schemaValid: true, qualityScore: 1 };
    const slow = { ...base, latencyMs: 900, schemaValid: true, qualityScore: 1 };
    const bad = { ...base, latencyMs: 5, schemaValid: false, qualityScore: 0 };
    expect(compositeScore(good, 900)).toBeGreaterThan(compositeScore(slow, 900));
    expect(compositeScore(good, 900)).toBeGreaterThan(compositeScore(bad, 900));
  });
});

describe("ABS02-T04 — router usa scores do benchmark; manual continua acima", () => {
  function syntheticReport() {
    const base = {
      providerName: "x", status: "success", simulated: true, tokensIn: 0, tokensOut: 0,
      costUnits: 0, costBrl: 0,
    } as const;
    return {
      id: "bench-sintetico",
      generatedAt: new Date().toISOString(),
      dossierId: "bench-dossier-sintetico-v1",
      simulated: true,
      model: "meridian.qualify.v1",
      results: [
        { ...base, providerId: "ollama", providerType: "ollama" as const, latencyMs: 400, schemaValid: true, qualityScore: 0.5 },
        { ...base, providerId: "groq", providerType: "groq" as const, latencyMs: 50, schemaValid: true, qualityScore: 1 },
        { ...base, providerId: "mock", providerType: "mock" as const, latencyMs: 5, schemaValid: true, qualityScore: 1 },
      ],
      ranking: ["groq", "mock", "ollama"],
      notes: [],
    };
  }

  it("applyBenchmark reordena por score e expõe getBenchmarkScores; mock segue por último", async () => {
    const router = new AiRouter();
    const report = await runProviderBenchmark(router);
    router.applyBenchmark(report);
    expect(router.getBenchmarkScores().mock).toBeGreaterThan(0);
    expect(router.getPriorityList().at(-1)).toBe("mock"); // rede de segurança sempre por último

    router.applyBenchmark(syntheticReport());
    expect(router.getBenchmarkScores().groq).toBeGreaterThan(router.getBenchmarkScores().ollama);
    expect(router.getPriorityList()[0]).toBe("groq"); // melhor score composto assume a frente
    expect(router.getPriorityList().at(-1)).toBe("mock");
  });

  it("setPriority (manual) vence o benchmark; clearManualPriority restaura o benchmark", async () => {
    const router = new AiRouter();
    router.applyBenchmark(syntheticReport());
    expect(router.getPriorityList()[0]).toBe("groq");
    router.setPriority(["ollama", "groq", "mock"]);
    expect(router.getPriorityList()[0]).toBe("ollama");
    router.applyBenchmark(syntheticReport()); // benchmark não sobrescreve o manual
    expect(router.getPriorityList()[0]).toBe("ollama");
    router.clearManualPriority();
    expect(router.getPriorityList()[0]).toBe("groq");
  });
});
