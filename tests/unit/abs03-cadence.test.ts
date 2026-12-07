import { describe, expect, it } from "vitest";
import {
  MemoryCadenceStore,
  assertCadenceTransition,
  isWithinQuietHours,
  nextAllowedTime,
  buildWeeklyCadenceReport,
  DEFAULT_CADENCE_POLICY,
  type Cadence,
} from "@bgo/commercial";

describe("ABS03-T01 — agendador de follow-ups: máquina de estados", () => {
  it("pending → drafted → approved → scheduled é o caminho feliz", async () => {
    const store = new MemoryCadenceStore();
    const c = await store.enroll({ workspaceId: "ws-1", opportunityId: "opp-1", leadId: "lead-1" });
    expect(c.state).toBe("pending");
    expect((await store.transition(c.id, "drafted")).state).toBe("drafted");
    expect((await store.transition(c.id, "approved")).state).toBe("approved");
    const scheduled = await store.transition(c.id, "scheduled", {
      nextFollowUpAt: new Date("2026-12-07T14:00:00-03:00").toISOString(),
      jobId: "job-1",
    });
    expect(scheduled.state).toBe("scheduled");
    expect(scheduled.nextFollowUpAt).toBeDefined();
    expect(scheduled.jobId).toBe("job-1");
  });

  it("transição inválida é recusada (ex.: pending → scheduled direto)", async () => {
    const store = new MemoryCadenceStore();
    const c = await store.enroll({ workspaceId: "ws-1", opportunityId: "opp-2" });
    await expect(store.transition(c.id, "scheduled")).rejects.toThrow("transição de cadência inválida");
    await expect(store.transition(c.id, "approved")).rejects.toThrow("transição de cadência inválida");
    expect(() => assertCadenceTransition("suppressed", "pending")).toThrow();
    expect(() => assertCadenceTransition("completed", "pending")).not.toThrow();
  });

  it("enroll é idempotente por oportunidade", async () => {
    const store = new MemoryCadenceStore();
    const a = await store.enroll({ workspaceId: "ws-1", opportunityId: "opp-3" });
    const b = await store.enroll({ workspaceId: "ws-1", opportunityId: "opp-3" });
    expect(a.id).toBe(b.id);
    expect((await store.list("ws-1")).length).toBe(1);
  });

  it("scheduled → completed → pending permite novo ciclo", async () => {
    const store = new MemoryCadenceStore();
    const c = await store.enroll({ workspaceId: "ws-1", opportunityId: "opp-4" });
    await store.transition(c.id, "drafted");
    await store.transition(c.id, "approved");
    await store.transition(c.id, "scheduled");
    expect((await store.transition(c.id, "completed")).state).toBe("completed");
    expect((await store.transition(c.id, "pending")).state).toBe("pending");
  });
});

describe("ABS03-T01 — política de janela / quiet hours", () => {
  const policy = { ...DEFAULT_CADENCE_POLICY, businessDaysOnly: false };

  it("20h–08h é silêncio; 14h não é", () => {
    // 2026-12-07 é segunda-feira; horas em America/Sao_Paulo (-03).
    expect(isWithinQuietHours(new Date("2026-12-07T22:00:00-03:00"), policy)).toBe(true);
    expect(isWithinQuietHours(new Date("2026-12-07T03:00:00-03:00"), policy)).toBe(true);
    expect(isWithinQuietHours(new Date("2026-12-07T14:00:00-03:00"), policy)).toBe(false);
    expect(isWithinQuietHours(new Date("2026-12-07T08:00:00-03:00"), policy)).toBe(false);
    expect(isWithinQuietHours(new Date("2026-12-07T19:59:00-03:00"), policy)).toBe(false);
  });

  it("businessDaysOnly bloqueia sábado e domingo", () => {
    // 2026-12-05 é sábado, 2026-12-06 é domingo, 2026-12-07 é segunda.
    expect(isWithinQuietHours(new Date("2026-12-05T14:00:00-03:00"), DEFAULT_CADENCE_POLICY)).toBe(true);
    expect(isWithinQuietHours(new Date("2026-12-06T14:00:00-03:00"), DEFAULT_CADENCE_POLICY)).toBe(true);
    expect(isWithinQuietHours(new Date("2026-12-07T14:00:00-03:00"), DEFAULT_CADENCE_POLICY)).toBe(false);
  });

  it("nextAllowedTime empurra 22h para as 08h do dia seguinte", () => {
    const next = nextAllowedTime(new Date("2026-12-07T22:00:00-03:00"), policy);
    expect(next.toISOString()).toBe(new Date("2026-12-08T08:00:00-03:00").toISOString());
    expect(isWithinQuietHours(next, policy)).toBe(false);
  });

  it("nextAllowedTime mantém 14h no mesmo dia (próximo passo de 5 min)", () => {
    const next = nextAllowedTime(new Date("2026-12-07T14:00:00-03:00"), policy);
    expect(next.toISOString()).toBe(new Date("2026-12-07T14:05:00-03:00").toISOString());
  });

  it("nextAllowedTime pula o fim de semana quando businessDaysOnly", () => {
    const next = nextAllowedTime(new Date("2026-12-05T14:00:00-03:00"), DEFAULT_CADENCE_POLICY);
    expect(next.toISOString()).toBe(new Date("2026-12-07T08:00:00-03:00").toISOString());
  });
});

describe("ABS03-T02 — relatório semanal de cadência (consistência)", () => {
  it("números do relatório batem com a contagem direta das fontes", async () => {
    const store = new MemoryCadenceStore();
    const mk = async (opp: string, to: "drafted" | "approved" | "scheduled" | "suppressed") => {
      const c = await store.enroll({ workspaceId: "ws-1", opportunityId: opp });
      if (to === "drafted" || to === "approved" || to === "scheduled") await store.transition(c.id, "drafted");
      if (to === "approved" || to === "scheduled") await store.transition(c.id, "approved");
      if (to === "scheduled") {
        await store.transition(c.id, "scheduled", { nextFollowUpAt: new Date("2026-12-09T14:00:00-03:00").toISOString() });
      }
      if (to === "suppressed") await store.transition(c.id, "suppressed");
      return c;
    };
    await mk("opp-a", "scheduled");
    await mk("opp-b", "scheduled");
    await mk("opp-c", "approved");
    await mk("opp-d", "suppressed");
    await store.enroll({ workspaceId: "ws-1", opportunityId: "opp-e" }); // pending

    const cadences = await store.list("ws-1");
    const weekStart = new Date("2026-12-07T00:00:00-03:00");
    const report = buildWeeklyCadenceReport(cadences, [], weekStart);
    expect(report.enrolled).toBe(5);
    expect(report.byState.scheduled).toBe(2);
    expect(report.byState.approved).toBe(1);
    expect(report.byState.suppressed).toBe(1);
    expect(report.byState.pending).toBe(1);
    expect(report.scheduledThisWeek).toBe(2);
    expect(report.dueThisWeek).toBe(2);
    expect(report.suppressed).toBe(1);
    // consistência: soma dos estados = total de cadências
    const sum = (Object.values(report.byState) as number[]).reduce((a, b) => a + b, 0);
    expect(sum).toBe(report.enrolled);
  });

  it("draftsBlockedByOptOut conta eventos followup_blocked da semana", () => {
    const cadences: Cadence[] = [];
    const kinds = [
      { kind: "followup_blocked", occurredAt: new Date("2026-12-08T10:00:00-03:00").toISOString() },
      { kind: "followup_blocked", occurredAt: new Date("2026-12-01T10:00:00-03:00").toISOString() },
      { kind: "followup_due", occurredAt: new Date("2026-12-08T10:00:00-03:00").toISOString() },
    ];
    const report = buildWeeklyCadenceReport(cadences, kinds, new Date("2026-12-07T00:00:00-03:00"));
    expect(report.draftsBlockedByOptOut).toBe(1);
  });
});
