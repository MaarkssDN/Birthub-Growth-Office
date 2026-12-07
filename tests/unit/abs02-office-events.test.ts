import { describe, expect, it } from "vitest";
import { eventToVisualState } from "../../apps/web/src/office/event-visual";

describe("ABS02-T01 — escritório 3D: agentTask concluído aparece como sucesso", () => {
  it("mission.agent_task_completed.v1 → success no agente dono do evento", () => {
    const mapped = eventToVisualState({
      eventType: "mission.agent_task_completed.v1",
      agentId: "scout",
      payload: { simulated: true, provider: "mock", ok: true },
      occurredAt: new Date().toISOString(),
      correlationId: "corr-x",
    });
    expect(mapped).toEqual({ agentId: "scout", state: "success" });
  });

  it("beacon/pledge com o mesmo evento também mapeiam para success", () => {
    for (const agentId of ["beacon", "pledge"]) {
      expect(
        eventToVisualState({
          eventType: "mission.agent_task_completed.v1",
          agentId,
          occurredAt: new Date().toISOString(),
        }),
      ).toEqual({ agentId, state: "success" });
    }
  });

  it("eventos sem agentId não mapeiam (nada inventado)", () => {
    expect(
      eventToVisualState({
        eventType: "mission.agent_task_completed.v1",
        occurredAt: new Date().toISOString(),
      }),
    ).toBeNull();
  });

  it("regressão: eventos antigos mantêm o mapeamento", () => {
    expect(
      eventToVisualState({ eventType: "run.started.v1", agentId: "scout", occurredAt: new Date().toISOString() }),
    ).toEqual({ agentId: "scout", state: "processing" });
    expect(
      eventToVisualState({ eventType: "draft.created.v1", agentId: "beacon", occurredAt: new Date().toISOString() }),
    ).toEqual({ agentId: "beacon", state: "speaking" });
  });
});
