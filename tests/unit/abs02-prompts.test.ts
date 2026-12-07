import { describe, expect, it } from "vitest";
import {
  agentTask,
  AiGateway,
  resolvePrompt,
  listPrompts,
  renderPrompt,
  PROMPT_REGISTRY,
} from "@bgo/ai";

const gw = () => new AiGateway({}, {});

describe("ABS02-T01 — prompts versionados por agente e tipo de missão", () => {
  it("registro cobre scout/beacon/relay/pledge/aegis/meridian com versão", () => {
    for (const agentId of ["scout", "beacon", "relay", "pledge", "aegis", "meridian"] as const) {
      const p = resolvePrompt(agentId);
      expect(p).not.toBeNull();
      expect(p!.version).toMatch(/^prompt-v\d+$/);
      expect(p!.template.length).toBeGreaterThan(20);
    }
  });

  it("mesmo promptKey tem entradas por missionType (opportunity-prospecting ≠ demo-flow)", () => {
    const scoutOpp = resolvePrompt("scout", "opportunity-prospecting");
    const scoutDemo = resolvePrompt("scout", "demo-flow");
    expect(scoutOpp?.key).toBe("scout.research.v1");
    expect(scoutDemo?.key).toBe("scout.research.v1");
    expect(listPrompts().filter((p) => p.agentId === "scout")).toHaveLength(2);
  });

  it("versão inexistente pedida explicitamente falha fechado (null)", () => {
    expect(resolvePrompt("scout", "opportunity-prospecting", "prompt-v99")).toBeNull();
  });

  it("renderPrompt inclui few-shot aprovados (Onda 28)", () => {
    const beacon = resolvePrompt("beacon", "opportunity-prospecting")!;
    expect(beacon.fewShot.length).toBeGreaterThan(0);
    const rendered = renderPrompt(beacon, { lead: "X", claims: ["c1"] });
    expect(rendered).toContain("Exemplo aprovado");
    expect(rendered).toContain("beacon-ex-01");
  });

  it("registro não tem prompts duplicados (mesma chave+versão+tipo)", () => {
    const keys = PROMPT_REGISTRY.map((p) => `${p.agentId}|${p.missionType}|${p.version}`);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe("ABS02-T01 — agentTask com missionType e fallback", () => {
  it("scout/beacon/pledge com missionType opportunity-prospecting usam prompt v1 e simulated=true", async () => {
    for (const agentId of ["scout", "beacon", "pledge"] as const) {
      const res = await agentTask(gw(), {
        agentId,
        input: { company: "Empresa Sintética Alfa LTDA", lead: "Alfa", stage: "outreach_drafted" },
        missionType: "opportunity-prospecting",
        missionId: "mission_test",
        correlationId: "corr-t01",
      });
      expect(res.ok).toBe(true);
      expect(res.simulated).toBe(true);
      expect(res.provider).toBe("mock");
      expect(res.missionType).toBe("opportunity-prospecting");
      expect(res.promptVersion).toBe("prompt-v1");
      expect(res.fallbackUsed).toBe(false);
    }
  });

  it("preferredProvider sem credencial → fallback determinístico/SIMULADO marcado", async () => {
    const res = await agentTask(gw(), {
      agentId: "scout",
      input: { company: "Empresa Sintética Alfa LTDA" },
      missionType: "opportunity-prospecting",
      preferredProvider: "groq",
    });
    expect(res.ok).toBe(true);
    expect(res.simulated).toBe(true);
    expect(res.provider).toBe("mock");
    expect(res.fallbackUsed).toBe(true);
  });

  it("promptVersion inexistente → rejeição fechada sem fingir execução", async () => {
    const res = await agentTask(gw(), {
      agentId: "scout",
      input: { company: "X" },
      promptVersion: "prompt-v99",
    });
    expect(res.ok).toBe(false);
    expect(res.rejectedReason).toMatch(/prompt versionado não encontrado/);
  });

  it("memoryVersion é registrada quando há contexto de memória (Onda 28)", async () => {
    const res = await agentTask(gw(), {
      agentId: "beacon",
      input: { lead: "Alfa", claims: ["c1"] },
      memoryContext: { text: "Memória v3", version: 3 },
    });
    expect(res.memoryVersion).toBe(3);
  });
});
