import type { VisualState } from "@bgo/contracts";

/**
 * Mapeamento evento real → estado visual do agente (escritório 3D).
 * Módulo puro (sem React) para ser testável em vitest node.
 * Nenhum estado é inventado: só eventos reais emitidos pela API.
 */

export interface OfficeEventLike {
  eventType: string;
  agentId?: string | null;
  payload?: Record<string, unknown> | null;
  occurredAt: string;
  correlationId?: string;
}

/** Mapeia evento real → estado visual do agente dono do evento. */
export function eventToVisualState(e: OfficeEventLike): { agentId: string; state: VisualState } | null {
  const agentId = e.agentId;
  if (!agentId) return null;
  // Onda 16 (ABS02): mission.agent_task_completed.v1 → sucesso visível.
  switch (e.eventType) {
    case "run.started.v1":
    case "run.step.completed.v1":
    case "opportunity.mission_started.v1":
      return { agentId, state: "processing" };
    case "mission.assigned.v1":
    case "opportunity.stage_changed.v1":
    case "opportunity.priority_changed.v1":
      return { agentId, state: "listening" };
    case "draft.created.v1":
    case "approval.requested.v1":
      return { agentId, state: "speaking" };
    case "lead.qualified.v1":
    case "run.completed.v1":
    case "approval.decided.v1":
    case "draft.decided.v1":
    case "scout.import.completed.v1":
    case "scout.company.reviewed.v1":
    case "opportunity.created.v1":
    case "mission.agent_task_completed.v1":
      return { agentId, state: "success" };
    case "run.failed.v1":
    case "audit.denied.v1":
      return { agentId, state: "error" };
    case "mission.status_changed.v1": {
      const to = String(e.payload?.to ?? "");
      if (to === "awaiting_approval") return { agentId, state: "listening" };
      if (to === "completed") return { agentId, state: "success" };
      if (to === "cancelled" || to === "failed") return { agentId, state: "error" };
      return null;
    }
    default:
      return null;
  }
}
