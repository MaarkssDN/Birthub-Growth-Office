/**
 * ABS05-T05 — Identidade em tarefas enfileiradas.
 *
 * ANTES: jobs enfileirados pela API não carregavam identidade verificável —
 * o worker executava qualquer payload que chegasse na fila, sem saber quem
 * pediu nem de qual workspace. Um job forjado (ou de outro workspace)
 * rodaria com os privilégios do worker.
 *
 * DEPOIS: todo job carrega um envelope `__identity` com userId + workspaceId
 * validados NA ORIGEM (API, a partir da sessão do ator — nunca do corpo da
 * requisição). O worker rejeita, ANTES de executar o handler:
 * - job sem identidade (`missing_identity`);
 * - identidade com workspaceId diferente do workspace do worker
 *   (`forged_identity` — falsificação de identidade / cross-tenant);
 * - identidade sem userId ou com campos malformados (`invalid_identity`).
 * O job rejeitado falha explicitamente e NADA é executado (o handler nunca
 * é chamado). A rejeição é auditável (motivo + jobId + correlationId).
 */

export interface JobIdentity {
  userId: string;
  workspaceId: string;
  enqueuedAt: string;
  correlationId?: string;
}

export const JOB_IDENTITY_KEY = "__identity" as const;

export type IdentityRejectionReason = "missing_identity" | "invalid_identity" | "forged_identity" | "stale_identity";

/** Identidade máxima de idade aceita (24h); job mais velho é rejeitado como stale. */
export const JOB_IDENTITY_MAX_AGE_MS = 24 * 60 * 60 * 1000;

/** Origem (API): carimba o envelope a partir da sessão — nunca do body. */
export function envelopeJobIdentity<T extends Record<string, unknown>>(
  payload: T,
  identity: { userId: string; workspaceId: string; correlationId?: string },
): T & { [JOB_IDENTITY_KEY]: JobIdentity } {
  if (!identity.userId || typeof identity.userId !== "string") {
    throw new Error("identidade do job exige userId (da sessão)");
  }
  if (!identity.workspaceId || typeof identity.workspaceId !== "string") {
    throw new Error("identidade do job exige workspaceId (da sessão)");
  }
  return {
    ...payload,
    [JOB_IDENTITY_KEY]: {
      userId: identity.userId,
      workspaceId: identity.workspaceId,
      enqueuedAt: new Date().toISOString(),
      ...(identity.correlationId ? { correlationId: identity.correlationId } : {}),
    },
  };
}

export function extractJobIdentity(payload: unknown): JobIdentity | null {
  if (typeof payload !== "object" || payload === null) return null;
  const id = (payload as Record<string, unknown>)[JOB_IDENTITY_KEY];
  if (typeof id !== "object" || id === null) return null;
  return id as JobIdentity;
}

/**
 * Worker: valida o envelope ANTES de executar. Retorna ok ou o motivo da
 * rejeição — o chamador deve falhar o job sem chamar o handler.
 */
export function validateJobIdentity(
  payload: unknown,
  expectedWorkspaceId: string,
  nowMs = Date.now(),
): { ok: true; identity: JobIdentity } | { ok: false; reason: IdentityRejectionReason; detail: string } {
  const identity = extractJobIdentity(payload);
  if (!identity) {
    return { ok: false, reason: "missing_identity", detail: "job sem envelope __identity — origem não autenticada" };
  }
  if (
    typeof identity.userId !== "string" ||
    !identity.userId ||
    typeof identity.workspaceId !== "string" ||
    !identity.workspaceId ||
    typeof identity.enqueuedAt !== "string" ||
    Number.isNaN(Date.parse(identity.enqueuedAt))
  ) {
    return { ok: false, reason: "invalid_identity", detail: "envelope __identity malformado (userId/workspaceId/enqueuedAt)" };
  }
  if (identity.workspaceId !== expectedWorkspaceId) {
    return {
      ok: false,
      reason: "forged_identity",
      detail: `workspace do job (${identity.workspaceId}) ≠ workspace do worker (${expectedWorkspaceId})`,
    };
  }
  if (nowMs - Date.parse(identity.enqueuedAt) > JOB_IDENTITY_MAX_AGE_MS) {
    return { ok: false, reason: "stale_identity", detail: "job com identidade mais velha que 24h" };
  }
  return { ok: true, identity };
}

/** Remove o envelope antes de entregar o payload ao handler (higiene). */
export function stripJobIdentity<T extends Record<string, unknown>>(payload: T): Omit<T, typeof JOB_IDENTITY_KEY> {
  const { [JOB_IDENTITY_KEY]: _dropped, ...rest } = payload;
  return rest;
}
