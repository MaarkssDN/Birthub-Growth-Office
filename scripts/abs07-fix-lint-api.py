#!/usr/bin/env python3
"""ABS07-T05 (parte 2) — tipa as respostas da API no web (apps/web/src/api.ts).

Os tipos canônicos vêm de @bgo/contracts (dependência que o web já tem);
os 4 shapes sem equivalente em contracts são definidos aqui com comentário
de origem. Nenhum `any` restante neste arquivo após a aplicação.
"""
def apply(path, pairs):
    src = open(path, encoding="utf-8").read()
    for old, new in pairs:
        n = src.count(old)
        assert n == 1, f"{path}: {n}x (esperado 1): {old[:90]!r}"
        src = src.replace(old, new)
    open(path, "w", encoding="utf-8").write(src)
    print(f"{path}: {len(pairs)} correções")

apply("apps/web/src/api.ts", [
    # 1. Imports de tipos canônicos + interfaces locais.
    ("""const API = "/api";""",
     """import type {
  AiInferenceLog,
  AiProviderRegistry,
  CommercialDraft,
  CommercialIcpHistory,
  CommercialIcpProfile,
  CommercialOfferItem,
  CommercialReadinessReport,
  CommunicationDispatch,
  ConsolidatedCommercialDossier,
  PilotMetricsReport,
} from "@bgo/contracts";

/**
 * ABS07-T05: shapes de resposta sem equivalente em @bgo/contracts
 * (vivem em @bgo/commercial, do qual o web NÃO depende). Espelham o
 * contrato do servidor; se o servidor mudar, o typecheck aponta aqui.
 */
/** Espelha IcpComparisonResult (@bgo/commercial, icp-engine.ts). */
export interface IcpComparison {
  company: { cnpj: string; razaoSocial: string };
  profileA: { id: string; name: string; version: number; score: number; excluded: boolean };
  profileB: { id: string; name: string; version: number; score: number; excluded: boolean };
  scoreDifference: number;
  reasonsAdded: string[];
  reasonsRemoved: string[];
  gapsAdded: string[];
  gapsRemoved: string[];
}
/** Espelha SandboxDispatchResult (@bgo/commercial, communication-sandbox.ts). */
export interface SandboxDispatchResult {
  dispatch: CommunicationDispatch;
  duplicated: boolean;
  simulatedPayload: {
    channel: string;
    recipientMasked: string;
    subject?: string;
    bodyLength: number;
    headers: Record<string, string>;
  };
}
/** Retorno de POST /api/ai/providers/:id/test (router.testProvider). */
export interface AiProviderTestResult {
  ok: boolean;
  provider?: string;
  model?: string;
  status?: string;
  latencyMs?: number;
  error?: string;
}
/** Retorno de POST /api/ai/meridian-diagnose (campos renderizados na view). */
export interface MeridianDiagnosisResult {
  provider: string;
  model: string;
  latencyMs?: number;
  simulated: boolean;
  isLocal?: boolean;
  diagnosis?: string;
  output?: string;
  justification?: string;
  nextAction?: string;
  confidence?: number;
  rejectedReason?: string;
  correlationId?: string;
}
/** Retorno de POST /api/ai/agent-task (mesmo inline que já existia aqui). */
export interface AgentTaskResult {
  ok: boolean;
  simulated: boolean;
  agentId: string;
  provider: string;
  model: string;
  promptKey: string;
  promptVersion: string;
  missionType?: string;
  fallbackUsed?: boolean;
  output?: string;
  parsed?: Record<string, unknown>;
  rejectedReason?: string;
  latencyMs?: number;
  correlationId?: string;
}

const API = "/api";"""),

    # 2. Onda 12 — ICP.
    ("  listIcpProfiles: (status?: string) =>\n    req<{ profiles: any[]; total: number }>(`/icp/profiles${status ? `?status=${status}` : \"\"}`),",
     "  listIcpProfiles: (status?: string) =>\n    req<{ profiles: CommercialIcpProfile[]; total: number }>(`/icp/profiles${status ? `?status=${status}` : \"\"}`),"),
    ('  getActiveIcp: () => req<any>("/icp/active"),',
     '  getActiveIcp: () => req<CommercialIcpProfile>("/icp/active"),'),
    ('  getIcpProfile: (id: string) => req<{ profile: any; history: any[] }>(`/icp/profiles/${id}`),',
     '  getIcpProfile: (id: string) => req<{ profile: CommercialIcpProfile; history: CommercialIcpHistory[] }>(`/icp/profiles/${id}`),'),
    ("""  createIcpProfile: (body: any) =>
    req<any>("/icp/profiles", { method: "POST", body: JSON.stringify(body) }),
  versionIcpProfile: (id: string, body: any) =>
    req<any>(`/icp/profiles/${id}/version`, { method: "POST", body: JSON.stringify(body) }),
  submitIcpApproval: (id: string) =>
    req<{ profile: any; approval: any }>(`/icp/profiles/${id}/submit-approval`, { method: "POST" }),
  compareIcp: (body: { profileAId: string; profileBId: string; companyId?: string; companyData?: any }) =>
    req<any>("/icp/compare", { method: "POST", body: JSON.stringify(body) }),""",
     """  createIcpProfile: (body: Partial<CommercialIcpProfile>) =>
    req<CommercialIcpProfile>("/icp/profiles", { method: "POST", body: JSON.stringify(body) }),
  versionIcpProfile: (id: string, body: Partial<CommercialIcpProfile>) =>
    req<CommercialIcpProfile>(`/icp/profiles/${id}/version`, { method: "POST", body: JSON.stringify(body) }),
  submitIcpApproval: (id: string) =>
    req<{ profile: CommercialIcpProfile; approval: Approval }>(`/icp/profiles/${id}/submit-approval`, { method: "POST" }),
  compareIcp: (body: { profileAId: string; profileBId: string; companyId?: string; companyData?: Record<string, unknown> }) =>
    req<IcpComparison>("/icp/compare", { method: "POST", body: JSON.stringify(body) }),"""),

    # 3. Onda 12 — Comunicação.
    ("    return req<{ drafts: any[]; total: number }>(`/communication/drafts${qs.toString() ? `?${qs}` : \"\"}`);",
     "    return req<{ drafts: CommercialDraft[]; total: number }>(`/communication/drafts${qs.toString() ? `?${qs}` : \"\"}`);"),
    ('  getCommunicationDraft: (id: string) => req<any>(`/communication/drafts/${id}`),',
     '  getCommunicationDraft: (id: string) => req<CommercialDraft>(`/communication/drafts/${id}`),'),
    ("""    req<{
      dispatch: any;
      duplicated: boolean;
      simulatedPayload: { channel: string; recipientMasked: string; subject?: string; bodyLength: number; headers: Record<string, string> };
    }>("/communication/sandbox/dispatch", { method: "POST", body: JSON.stringify(body) }),""",
     """    req<SandboxDispatchResult>("/communication/sandbox/dispatch", { method: "POST", body: JSON.stringify(body) }),"""),
    ("    return req<{ dispatches: any[]; total: number }>(`/communication/dispatches${qs.toString() ? `?${qs}` : \"\"}`);",
     "    return req<{ dispatches: CommunicationDispatch[]; total: number }>(`/communication/dispatches${qs.toString() ? `?${qs}` : \"\"}`);"),

    # 4. Onda 12 — Oferta.
    ("    return req<{ items: any[]; total: number }>(`/offer-catalog${qs.toString() ? `?${qs}` : \"\"}`);",
     "    return req<{ items: CommercialOfferItem[]; total: number }>(`/offer-catalog${qs.toString() ? `?${qs}` : \"\"}`);"),
    ("""  createOfferItem: (body: { category: string; title: string; content: string; evidenceUrl?: string }) =>
    req<any>("/offer-catalog", { method: "POST", body: JSON.stringify(body) }),
  reviewOfferItem: (id: string, decision: "approved" | "rejected", reason?: string) =>
    req<any>(`/offer-catalog/${id}/review`, { method: "POST", body: JSON.stringify({ decision, ...(reason ? { reason } : {}) }) }),
  validateOfferClaims: (claimRefs: string[]) =>
    req<{ valid: boolean; approvedClaims: any[]; unapprovedClaims: string[]; pendingClaims: string[]; errorMessage?: string }>(""",
     """  createOfferItem: (body: { category: string; title: string; content: string; evidenceUrl?: string }) =>
    req<CommercialOfferItem>("/offer-catalog", { method: "POST", body: JSON.stringify(body) }),
  reviewOfferItem: (id: string, decision: "approved" | "rejected", reason?: string) =>
    req<CommercialOfferItem>(`/offer-catalog/${id}/review`, { method: "POST", body: JSON.stringify({ decision, ...(reason ? { reason } : {}) }) }),
  validateOfferClaims: (claimRefs: string[]) =>
    req<{ valid: boolean; approvedClaims: CommercialOfferItem[]; unapprovedClaims: string[]; pendingClaims: string[]; errorMessage?: string }>("""),

    # 5. Onda 13.
    ('  getCommercialReadiness: () => req<any>("/commercial/readiness"),',
     '  getCommercialReadiness: () => req<CommercialReadinessReport>("/commercial/readiness"),'),
    ('  getConsolidatedDossier: (oppId: string) => req<any>(`/commercial/dossier/${oppId}`),',
     '  getConsolidatedDossier: (oppId: string) => req<ConsolidatedCommercialDossier>(`/commercial/dossier/${oppId}`),'),
    ("""  onboardLeadOpportunity: (leadId: string, body?: { runMissionNow?: boolean; icpProfileId?: string }) =>
    req<any>(`/leads/${leadId}/onboard-opportunity`, { method: "POST", body: JSON.stringify(body ?? {}) }),
  getPilotMetrics: () => req<any>("/metrics/pilot"),
  reviewConsolidatedDossier: (oppId: string, decision: "approved" | "rejected", reason?: string) =>
    req<any>(`/opportunities/${oppId}/dossier/review`, {
      method: "POST",
      body: JSON.stringify({ decision, ...(reason ? { reason } : {}) }),
    }),""",
     """  onboardLeadOpportunity: (leadId: string, body?: { runMissionNow?: boolean; icpProfileId?: string }) =>
    req<{ lead: Lead; opportunity: OpportunityRecord; company?: ScoutCompany; missionResult?: Record<string, unknown> }>(
      `/leads/${leadId}/onboard-opportunity`,
      { method: "POST", body: JSON.stringify(body ?? {}) },
    ),
  getPilotMetrics: () => req<PilotMetricsReport>("/metrics/pilot"),
  reviewConsolidatedDossier: (oppId: string, decision: "approved" | "rejected", reason?: string) =>
    req<{
      success: boolean;
      decision: "approved" | "rejected";
      approval: Approval;
      opportunity: OpportunityRecord;
      externalSendBlocked: true;
      note: string;
    }>(`/opportunities/${oppId}/dossier/review`, {
      method: "POST",
      body: JSON.stringify({ decision, ...(reason ? { reason } : {}) }),
    }),"""),

    # 6. Onda 14.
    ('  getAiProviders: () => req<any>("/ai/providers"),',
     '  getAiProviders: () => req<AiProviderRegistry>("/ai/providers"),'),
    ('  testAiProvider: (id: string) => req<any>(`/ai/providers/${id}/test`, { method: "POST" }),',
     '  testAiProvider: (id: string) => req<AiProviderTestResult>(`/ai/providers/${id}/test`, { method: "POST" }),'),
    ('  updateAiPriority: (priority: string[]) =>\n    req<any>("/ai/providers/priority", { method: "POST", body: JSON.stringify({ priority }) }),',
     '  updateAiPriority: (priority: string[]) =>\n    req<AiProviderRegistry>("/ai/providers/priority", { method: "POST", body: JSON.stringify({ priority }) }),'),
    ('  getAiHistory: () => req<any>("/ai/history"),',
     '  getAiHistory: () => req<{ history: AiInferenceLog[]; total: number }>("/ai/history"),'),
    ('  diagnoseWithAi: (body: any) =>\n    req<any>("/ai/meridian-diagnose", { method: "POST", body: JSON.stringify(body) }),',
     '  diagnoseWithAi: (body: Record<string, unknown>) =>\n    req<MeridianDiagnosisResult>("/ai/meridian-diagnose", { method: "POST", body: JSON.stringify(body) }),'),
    ("""  agentTask: (body: { agentId: string; input: Record<string, unknown>; missionId?: string; missionType?: string; preferredProvider?: string }) =>
    req<{
      ok: boolean; simulated: boolean; agentId: string; provider: string; model: string;
      promptKey: string; promptVersion: string; missionType?: string; fallbackUsed?: boolean; output?: string;
      parsed?: Record<string, unknown>; rejectedReason?: string;
      latencyMs?: number; correlationId?: string;
    }>("/ai/agent-task", { method: "POST", body: JSON.stringify(body) }),""",
     """  agentTask: (body: { agentId: string; input: Record<string, unknown>; missionId?: string; missionType?: string; preferredProvider?: string }) =>
    req<AgentTaskResult>("/ai/agent-task", { method: "POST", body: JSON.stringify(body) }),"""),
])

print("OK — api.ts tipado.")
