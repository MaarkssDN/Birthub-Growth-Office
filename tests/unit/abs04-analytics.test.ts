import { describe, expect, it } from "vitest";
import {
  buildCohorts,
  buildExecutiveCsv,
  buildFunnel,
  buildStageTimes,
  originBucket,
  reconcileFunnel,
  weekStartMonday,
  type FunnelCompanyInput,
  type FunnelOpportunityInput,
  type FunnelTimelineInput,
  type FunnelUsageInput,
} from "@bgo/commercial";

/**
 * ABS04-T01/T02 — analytics puro (Onda 21): funil, cohort, tempo por estágio,
 * exportação CSV e reconciliação com as fontes. Nenhum número é inventado:
 * cada contagem é refeita a partir das entradas.
 */

const companies: FunnelCompanyInput[] = [
  { id: "co1", fonte: "csv-upload", reviewStatus: "approved" },
  { id: "co2", fonte: "csv-upload", reviewStatus: "approved" },
  { id: "co3", fonte: "portal", reviewStatus: "rejected" },
  { id: "co4", fonte: "manual", reviewStatus: "pending" },
  { id: "co5", fonte: "receita-cnpj-aberto", reviewStatus: "approved" },
];

const opportunities: FunnelOpportunityInput[] = [
  { id: "opp1", companyId: "co1", createdAt: "2026-12-01T10:00:00.000Z", approvedAt: "2026-12-01T10:00:00.000Z", currentAgentId: "aegis" },
  { id: "opp2", companyId: "co2", createdAt: "2026-12-01T11:00:00.000Z", approvedAt: "2026-12-01T11:00:00.000Z", currentAgentId: "relay" },
  { id: "opp3", companyId: "co5", createdAt: "2026-12-08T10:00:00.000Z", approvedAt: "2026-12-08T10:00:00.000Z", currentAgentId: "aegis" },
];

const timeline: FunnelTimelineInput[] = [
  { opportunityId: "opp1", kind: "contacted", occurredAt: "2026-12-02T10:00:00.000Z" },
  { opportunityId: "opp1", kind: "contacted", occurredAt: "2026-12-02T11:00:00.000Z" },
  { opportunityId: "opp1", kind: "responded", occurredAt: "2026-12-03T10:00:00.000Z" },
  { opportunityId: "opp2", kind: "contacted", occurredAt: "2026-12-02T10:00:00.000Z" },
  // Evento só de lead (sem oportunidade): conta no funil, não tem origem.
  { leadId: "lead-solo", kind: "contacted", occurredAt: "2026-12-02T10:00:00.000Z" },
];

const usage: FunnelUsageInput[] = [
  { agentId: "aegis", provider: "mock", simulated: true, tokensIn: 100, tokensOut: 50, costUnits: 10, durationMs: 120, status: "success" },
  { agentId: "aegis", provider: "mock", simulated: true, tokensIn: 200, tokensOut: 80, costUnits: 20, durationMs: 180, status: "success" },
  { agentId: "relay", provider: "groq", simulated: false, tokensIn: 500, tokensOut: 100, costUnits: 42, durationMs: 900, status: "success" },
  { agentId: "relay", provider: "groq", simulated: false, tokensIn: 0, tokensOut: 0, costUnits: 0, durationMs: 50, status: "blocked" },
];

describe("ABS04 — funil (Onda 21)", () => {
  it("contagens reconciliam com as fontes; contato duplicado não duplica", () => {
    const f = buildFunnel("ws-a", companies, opportunities, timeline, usage);
    expect(f.stages).toEqual({
      imported: 5,
      reviewed: 4,
      approved: 3,
      promoted: 3,
      contacted: 3,
      responded: 1,
    });
    expect(f.conversions.importedToReviewed).toBe(0.8);
    expect(f.conversions.contactedToResponded).toBeCloseTo(1 / 3, 4);
    expect(reconcileFunnel(companies, opportunities, timeline, f).ok).toBe(true);
  });

  it("reconciliação detecta número adulterado", () => {
    const f = buildFunnel("ws-a", companies, opportunities, timeline, usage);
    const tampered = { ...f, stages: { ...f.stages, contacted: 99 } };
    const rec = reconcileFunnel(companies, opportunities, timeline, tampered);
    expect(rec.ok).toBe(false);
    expect(rec.mismatches.join(" ")).toContain("contacted");
  });

  it("por origem: csv/portal/manual/outra; receita vai para outra", () => {
    const f = buildFunnel("ws-a", companies, opportunities, timeline, usage);
    expect(f.byOrigin.csv).toMatchObject({ imported: 2, reviewed: 2, approved: 2, promoted: 2 });
    expect(f.byOrigin.portal).toMatchObject({ imported: 1, reviewed: 1, approved: 0, promoted: 0 });
    expect(f.byOrigin.manual).toMatchObject({ imported: 1, reviewed: 0, approved: 0 });
    expect(f.byOrigin.outra).toMatchObject({ imported: 1, approved: 1, promoted: 1 });
    expect(f.byFonte["csv-upload"].imported).toBe(2);
    expect(f.byFonte["receita-cnpj-aberto"].imported).toBe(1);
    expect(f.unattributed.contacted).toBe(1);
    expect(originBucket("csv-upload")).toBe("csv");
    expect(originBucket("portal-birthub")).toBe("portal");
    expect(originBucket("manual")).toBe("manual");
    expect(originBucket("receita-cnpj-aberto")).toBe("outra");
  });

  it("por agente/provider: simulado nunca soma com real", () => {
    const f = buildFunnel("ws-a", companies, opportunities, timeline, usage);
    expect(f.byAgent.aegis).toMatchObject({
      calls: 2, simulatedCalls: 2, realCalls: 0,
      costUnitsReal: 0, costUnitsSimulated: 30,
    });
    expect(f.byAgent.relay).toMatchObject({
      calls: 2, simulatedCalls: 0, realCalls: 2,
      costUnitsReal: 42, costUnitsSimulated: 0, blocked: 1,
    });
    expect(f.byProvider.mock?.simulatedCalls).toBe(2);
    expect(f.byProvider.groq?.realCalls).toBe(2);
    expect(f.usageTotals).toMatchObject({ calls: 4, simulatedCalls: 2, realCalls: 2, costUnitsReal: 42, costUnitsSimulated: 30 });
    // Não existe campo de custo/chamadas combinado no agregado.
    expect("costUnits" in (f.usageTotals as Record<string, unknown>)).toBe(false);
    expect("tokensIn" in (f.usageTotals as Record<string, unknown>)).toBe(false);
  });

  it("funil vazio: taxas null, reconciliação ok", () => {
    const f = buildFunnel("ws-a", [], [], [], []);
    expect(f.stages).toEqual({ imported: 0, reviewed: 0, approved: 0, promoted: 0, contacted: 0, responded: 0 });
    expect(f.conversions.importedToReviewed).toBeNull();
    expect(reconcileFunnel([], [], [], f).ok).toBe(true);
  });
});

describe("ABS04 — cohort semanal + tempo por estágio", () => {
  it("cohort agrupa por segunda-feira UTC da promoção", () => {
    expect(weekStartMonday(new Date("2026-12-02T10:00:00.000Z")).toISOString().slice(0, 10)).toBe("2026-11-30");
    const cohorts = buildCohorts(opportunities, timeline);
    expect(cohorts).toHaveLength(2);
    expect(cohorts[0]).toMatchObject({ weekStart: "2026-11-30", promoted: 2, contacted: 2, responded: 1 });
    expect(cohorts[0]?.conversionContacted).toBe(1);
    expect(cohorts[0]?.conversionResponded).toBe(0.5);
    expect(cohorts[1]).toMatchObject({ weekStart: "2026-12-07", promoted: 1, contacted: 0, responded: 0 });
  });

  it("tempo por estágio: média/mediana só de intervalos completos", () => {
    const times = buildStageTimes([
      [
        { opportunityId: "o1", toStage: "approved_target", occurredAt: "2026-12-01T00:00:00.000Z", action: "created" },
        { opportunityId: "o1", toStage: "researching", occurredAt: "2026-12-01T02:00:00.000Z", action: "stage_changed" },
        { opportunityId: "o1", toStage: "qualifying", occurredAt: "2026-12-01T05:00:00.000Z", action: "stage_changed" },
      ],
      [
        { opportunityId: "o2", toStage: "approved_target", occurredAt: "2026-12-01T00:00:00.000Z", action: "created" },
        { opportunityId: "o2", toStage: "researching", occurredAt: "2026-12-01T04:00:00.000Z", action: "stage_changed" },
      ],
    ]);
    const approved = times.find((t) => t.stage === "approved_target")!;
    expect(approved.n).toBe(2);
    expect(approved.avgMs).toBe(3 * 3600 * 1000);
    expect(approved.medianMs).toBe(3 * 3600 * 1000);
    expect(approved.minMs).toBe(2 * 3600 * 1000);
    expect(approved.maxMs).toBe(4 * 3600 * 1000);
    const researching = times.find((t) => t.stage === "researching")!;
    expect(researching.n).toBe(1);
    expect(researching.avgMs).toBe(3 * 3600 * 1000);
    expect(researching.openIntervals).toBe(1);
    const qualifying = times.find((t) => t.stage === "qualifying")!;
    expect(qualifying.n).toBe(0);
    expect(qualifying.avgMs).toBeNull();
    expect(qualifying.openIntervals).toBe(1);
  });
});

describe("ABS04 — exportação CSV executiva", () => {
  it("CSV contém todas as seções, marca SIMULADO e reconcilia com as fontes", () => {
    const funnel = buildFunnel("ws-a", companies, opportunities, timeline, usage);
    const csv = buildExecutiveCsv({
      funnel,
      cohorts: buildCohorts(opportunities, timeline),
      stageTimes: buildStageTimes([
        [
          { opportunityId: "opp1", toStage: "approved_target", occurredAt: "2026-12-01T00:00:00.000Z", action: "created" },
          { opportunityId: "opp1", toStage: "researching", occurredAt: "2026-12-01T01:00:00.000Z", action: "stage_changed" },
        ],
      ]),
    });
    expect(csv).toContain("# ATENCAO: valores com simulado=sim sao SIMULADOS");
    expect(csv).toContain("funil;importadas;5;");
    expect(csv).toContain("funil;respondidas;1;");
    expect(csv).toContain("origem;csv;2;2;2;2;2;1");
    expect(csv).toContain("agente;aegis;2;2;0;");
    expect(csv).toContain("provider;groq;2;0;2;");
    expect(csv).toContain("cohort;2026-11-30;2;2;1;");
    expect(csv).toContain("tempo_estagio;approved_target;1;3600000;3600000;3600000;3600000;0");
    // Números do CSV conferem com o funil (sem invenção na serialização).
    expect(csv).toContain(`funil;promovidas;${funnel.stages.promoted};`);
  });
});
