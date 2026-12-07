/**
 * NEXUS N09 — consolidação AURORA (rebase A01–A04) + observações O-02/O-03.
 *
 * O-02: após o fluxo demo o dashboard mostrava Beacon em "erro" porque o run
 * do Beacon falha quando o `channel.send` é negado pela política. A negação
 * É o comportamento correto (run.failed.v1 + audit.denied.v1 continuam
 * existindo) — o que muda é a apresentação: run falho por negação de
 * política vira estado visual "blocked" ("bloqueado pela política"), com o
 * motivo exposto em lastRunError/lastRunPolicyBlocked.
 */
import { describe, expect, it } from "vitest";
import { buildApp } from "../../apps/api/src/app";
import { Store, runDemoFlow } from "@bgo/commercial";
import { isPolicyDenialReason } from "@bgo/agents";
import { deriveVisualState, providerVisualStateForStatus, PROVIDER_VISUAL_STATE } from "@bgo/ui";

const owner = { "x-bgo-user": "user:owner_1", "x-bgo-role": "owner" };

describe("O-02 — negação de política não é erro do agente", () => {
  it("isPolicyDenialReason reconhece os motivos de negação de evaluatePolicy", () => {
    expect(isPolicyDenialReason("canal externo não autorizado (ChannelPermission.allowed=false na W00)")).toBe(true);
    expect(isPolicyDenialReason("envio externo indisponível na Onda 00 (modo simulação)")).toBe(true);
    expect(isPolicyDenialReason("pagamento proibido")).toBe(true);
    expect(isPolicyDenialReason("disparo em massa proibido")).toBe(true);
    expect(isPolicyDenialReason("agente desconhecido: zumbi")).toBe(true);
    expect(isPolicyDenialReason("agente beacon não está ativo na Onda 00")).toBe(true);
    expect(isPolicyDenialReason("sem regra para beacon/channel.send/send_email")).toBe(true);
    expect(isPolicyDenialReason("ação excede teto de autonomia L2 do agente")).toBe(true);
  });

  it("isPolicyDenialReason rejeita motivos que não são negação de política", () => {
    expect(isPolicyDenialReason(undefined)).toBe(false);
    expect(isPolicyDenialReason("")).toBe(false);
    expect(isPolicyDenialReason("orquestração interna auditável")).toBe(false);
    expect(isPolicyDenialReason("erro genérico de execução")).toBe(false);
    expect(isPolicyDenialReason("timeout de rede")).toBe(false);
  });

  it("deriveVisualState: failed + policyBlocked → blocked (não error)", () => {
    const v = deriveVisualState("failed", { policyBlocked: true, simulated: true });
    expect(v.state).toBe("blocked");
    expect(v.policyBlocked).toBe(true);
    expect(v.simulated).toBe(true);
  });

  it("deriveVisualState: failed sem policyBlocked segue error; completed segue success", () => {
    expect(deriveVisualState("failed", { simulated: true }).state).toBe("error");
    expect(deriveVisualState("completed", { simulated: true }).state).toBe("success");
    expect(deriveVisualState(undefined, {}).state).toBe("idle");
  });

  it("GET /api/agents após demo-flow: Beacon blocked (não erro), run segue failed", async () => {
    const store = new Store();
    const app = buildApp({ store, devAuth: true, persistence: "memory" });
    await runDemoFlow(store);
    // a evidência da guarda continua existindo (não apagamos a negação)
    const denied = await store.listAudit({ outcome: "denied" });
    expect(denied.some((a) => a.action.includes("channel.send"))).toBe(true);
    const res = await app.inject({ method: "GET", url: "/api/agents", headers: owner });
    expect(res.statusCode).toBe(200);
    const agents = res.json() as { agentId: string; visual: { state: string; policyBlocked?: boolean }; lastRunStatus: string | null; lastRunError: string | null; lastRunPolicyBlocked: boolean }[];
    const beacon = agents.find((a) => a.agentId === "beacon");
    expect(beacon).toBeDefined();
    expect(beacon!.lastRunStatus).toBe("failed");
    expect(beacon!.lastRunPolicyBlocked).toBe(true);
    expect(beacon!.lastRunError).toMatch(/canal externo não autorizado/);
    expect(beacon!.visual.state).toBe("blocked");
    expect(beacon!.visual.policyBlocked).toBe(true);
    // os demais agentes não são afetados
    const meridian = agents.find((a) => a.agentId === "meridian");
    expect(meridian!.visual.state).toBe("success");
    await app.close();
  });
});

describe("N09-T07 — estado visual honesto do provedor", () => {
  it("mock → assistido; ready/credentialed → configurado; sem credencial/serviço → desconectado", () => {
    expect(providerVisualStateForStatus("ready", "mock")).toBe("assistido");
    expect(providerVisualStateForStatus("ready", "ollama")).toBe("configurado");
    expect(providerVisualStateForStatus("credentialed", "groq")).toBe("configurado");
    expect(providerVisualStateForStatus("service_down", "ollama")).toBe("desconectado");
    expect(providerVisualStateForStatus("blocked_no_credential", "groq")).toBe("desconectado");
    expect(providerVisualStateForStatus("service_ready_no_models", "ollama")).toBe("desconectado");
  });

  it("xAI sem gasto autorizado → bloqueado (política R$ 0)", () => {
    expect(providerVisualStateForStatus("blocked_unauthorized_expense", "xai")).toBe("bloqueado");
    expect(PROVIDER_VISUAL_STATE.bloqueado.label).toBe("Bloqueado");
    expect(providerVisualStateForStatus("rate_limited", "groq")).toBe("bloqueado");
    expect(providerVisualStateForStatus("error", "gemini")).toBe("bloqueado");
  });

  it("GET /api/ai/providers reflete xAI bloqueado sem credencial/gasto autorizado", async () => {
    const store = new Store();
    const app = buildApp({ store, devAuth: true, persistence: "memory" });
    const res = await app.inject({ method: "GET", url: "/api/ai/providers", headers: owner });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { providers: { id: string; status: string }[] };
    const xai = body.providers.find((p) => p.id === "xai");
    expect(xai).toBeDefined();
    expect(xai!.status).toBe("blocked_unauthorized_expense");
    expect(providerVisualStateForStatus(xai!.status, "xai")).toBe("bloqueado");
    await app.close();
  });
});
