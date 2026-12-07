import { randomUUID } from "node:crypto";
import {
  hasConsentForChannel,
  type CadenceQueuePort,
  type CadenceStorePort,
  type ConsentStorePort,
  type TimelineStorePort,
} from "@bgo/commercial";
import type { PersistentQueue } from "./persistent-queue";

/**
 * Fila de cadência — Onda 19 (ABSOLUTE ABS03).
 *
 * BullMQ persistente (`bgo-cadence`): o follow-up é um delayed job cujo
 * vencimento respeita a política de janela/quiet hours (o delay é calculado
 * na API com `nextAllowedTime`). O job SOBREVIVE a restart do worker —
 * provado em teste (fecha-se produtor+consumidor antes do vencimento e um
 * novo consumidor no mesmo Redis dispara o job).
 *
 * O handler NÃO envia nada: envio externo real segue bloqueado pelo policy
 * engine (AGENTS.md regra 2). Ao vencer, o job revalida os gates
 * (cadência ainda `scheduled`, titular não suprimido, consentimento
 * vigente) e registra `followup_due` na timeline, devolvendo a cadência
 * para `pending` (novo ciclo, aguardando novo rascunho humano). Se algum
 * gate falhar, registra `followup_blocked` e a cadência vai para
 * `suppressed` — nunca há disparo silencioso.
 */

export const CADENCE_QUEUE_NAME = "bgo-cadence";
export const CADENCE_FOLLOWUP_JOB = "cadence-followup";

export interface CadenceFollowUpPayload {
  cadenceId: string;
  opportunityId: string;
  leadId?: string;
  correlationId: string;
}

export interface CadenceWorkerDeps {
  cadenceStore: CadenceStorePort;
  timelineStore: TimelineStorePort;
  consentStore: ConsentStorePort;
  /** true quando o lead está suprimido (opt-out). A API passa a checagem do StorePort. */
  isLeadSuppressed: (leadId: string) => Promise<boolean>;
  workspaceId: string;
}

/** Adapta um PersistentQueue `bgo-cadence` ao contrato consumido pela API. */
export function toCadenceQueuePort(queue: PersistentQueue): CadenceQueuePort {
  return {
    async scheduleFollowUp(
      input: { cadenceId: string; opportunityId: string; leadId?: string; correlationId: string; nextFollowUpAt: string },
      delayMs: number,
    ) {
      const res = await queue.enqueue(
        CADENCE_FOLLOWUP_JOB,
        {
          cadenceId: input.cadenceId,
          opportunityId: input.opportunityId,
          ...(input.leadId !== undefined ? { leadId: input.leadId } : {}),
          correlationId: input.correlationId,
        } satisfies CadenceFollowUpPayload,
        {
          idempotencyKey: `cadence-followup:${input.cadenceId}:${input.nextFollowUpAt}`,
          delayMs: Math.max(0, delayMs),
          correlationId: input.correlationId,
        },
      );
      return { jobId: res.id };
    },
    async cancelScheduled(jobId: string): Promise<boolean> {
      return queue.cancel(jobId);
    },
  };
}

export function registerCadenceHandlers(queue: PersistentQueue, deps: CadenceWorkerDeps): void {
  queue.register(CADENCE_FOLLOWUP_JOB, async (data) => {
    const payload = data.payload as CadenceFollowUpPayload;
    const cadence = await deps.cadenceStore.get(payload.cadenceId);
    const correlationId = payload.correlationId || randomUUID();
    const actor = "worker:cadence";
    if (!cadence) {
      console.warn(`[bgo-cadence] follow-up sem cadência cadenceId=${payload.cadenceId} — descartado`);
      return;
    }
    const blocked = async (reason: string): Promise<void> => {
      await deps.timelineStore.append({
        workspaceId: deps.workspaceId,
        opportunityId: payload.opportunityId,
        ...(payload.leadId !== undefined ? { leadId: payload.leadId } : {}),
        kind: "followup_blocked",
        actor,
        details: { reason, cadenceId: payload.cadenceId },
        correlationId,
      });
      if (cadence.state === "scheduled") {
        await deps.cadenceStore.transition(cadence.id, "suppressed").catch(() => undefined);
      }
      console.log(`[bgo-cadence] follow-up BLOQUEADO cadence=${cadence.id} motivo=${reason}`);
    };

    if (cadence.state !== "scheduled") {
      // Job órfão (cadência mudou de estado depois do agendamento): não faz nada.
      console.log(`[bgo-cadence] follow-up ignorado cadence=${cadence.id} estado=${cadence.state}`);
      return;
    }
    if (payload.leadId !== undefined && (await deps.isLeadSuppressed(payload.leadId))) {
      await blocked("titular suprimido (opt-out)");
      return;
    }
    if (payload.leadId !== undefined) {
      const consent = await hasConsentForChannel(deps.consentStore, deps.workspaceId, payload.leadId, "email");
      if (!consent) {
        await blocked("sem consentimento vigente para o canal email");
        return;
      }
    }
    await deps.timelineStore.append({
      workspaceId: deps.workspaceId,
      opportunityId: payload.opportunityId,
      ...(payload.leadId !== undefined ? { leadId: payload.leadId } : {}),
      kind: "followup_due",
      actor,
      details: { cadenceId: payload.cadenceId, note: "follow-up vencido — aguarda rascunho humano; nenhum envio realizado" },
      correlationId,
    });
    await deps.cadenceStore.transition(cadence.id, "pending");
    console.log(`[bgo-cadence] follow-up vencido cadence=${cadence.id} → pending (novo ciclo)`);
  });
}
