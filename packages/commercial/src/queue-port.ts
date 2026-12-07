/**
 * NEXUS N10 — porta da fila de missões (contrato entre API e worker).
 *
 * A API (produtora) só conhece esta interface — nunca BullMQ/ioredis
 * diretamente. O worker (consumidor) adapta LocalQueue/PersistentQueue
 * para ela (ver apps/worker/src/mission-jobs.ts). Sem fila configurada a
 * API responde 503 honesto em /api/missions/enqueue e o caminho síncrono
 * (/api/demo/run, /api/opportunities/:id/mission) segue disponível.
 *
 * Tipos reais de missão (GAP CENTRAL B6): a API nunca mais é o único
 * executor — demo-flow, opportunity-mission, scout-import e agent-task
 * passam pela fila quando ela existe; noop segue como health-check.
 */

/** Tipos reais de missão processados pelo worker (N10). */
export const MISSION_JOB_TYPES = [
  "demo-flow",
  "opportunity-mission",
  "scout-import",
  "agent-task",
  "outreach-dispatch",
  "noop",
] as const;
export type MissionJobType = (typeof MISSION_JOB_TYPES)[number];

export function isMissionJobType(t: unknown): t is MissionJobType {
  return typeof t === "string" && (MISSION_JOB_TYPES as readonly string[]).includes(t);
}

export interface EnqueueResult {
  id: string;
  deduplicated: boolean;
}

export interface EnqueueOptions {
  idempotencyKey?: string;
  maxAttempts?: number;
  delayMs?: number;
  correlationId?: string;
}

export interface QueueCounts {
  main: Record<string, number | undefined>;
  dlq: Record<string, number | undefined>;
}

/** Contagens por fila dedicada (ABS06-T02) — chaves: mission|import|ia|outreach|cadence. */
export type QueueCountsByQueue = Record<string, QueueCounts>;

/** Heartbeat escrito pelo worker no Redis (N11) — null quando indisponível. */
export interface WorkerHeartbeat {
  at: string;
  backend: string;
  store: string;
  processed: number;
  failed: number;
  uptimeSec: number;
}

export interface MissionQueuePort {
  readonly backend: "local" | "bullmq";
  enqueue(type: MissionJobType, payload: unknown, opts?: EnqueueOptions): Promise<EnqueueResult>;
  counts(): Promise<QueueCounts>;
  /** null quando não há Redis/heartbeat (fila local ou worker parado). */
  readHeartbeat(): Promise<WorkerHeartbeat | null>;
  /** ABS06-T02 — contagens por fila dedicada; ausente em backends sem filas dedicadas. */
  countsByQueue?(): Promise<QueueCountsByQueue>;
}

/**
 * Validação leve do payload por tipo (antes de enfileirar). Erros aqui são
 * 400 na API — nunca um job morto por payload malformado.
 */
export function validateMissionPayload(
  type: MissionJobType,
  payload: unknown,
): { ok: true } | { ok: false; error: string } {
  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    return { ok: false, error: "payload deve ser um objeto" };
  }
  const p = payload as Record<string, unknown>;
  switch (type) {
    case "demo-flow":
    case "noop":
      return { ok: true };
    case "opportunity-mission":
      if (typeof p.opportunityId !== "string" || !p.opportunityId) {
        return { ok: false, error: "opportunity-mission exige opportunityId (string)" };
      }
      if (typeof p.requester !== "string" || !p.requester) {
        return { ok: false, error: "opportunity-mission exige requester (string)" };
      }
      return { ok: true };
    case "scout-import": {
      if (typeof p.csv !== "string" || !p.csv.trim()) {
        return { ok: false, error: "scout-import exige csv (string não vazia)" };
      }
      if (p.csv.length > 2_000_000) {
        return { ok: false, error: "CSV excede 2MB" };
      }
      return { ok: true };
    }
    case "agent-task": {
      const valid = ["scout", "beacon", "relay", "pledge", "aegis"];
      if (typeof p.agentId !== "string" || !valid.includes(p.agentId)) {
        return { ok: false, error: `agent-task exige agentId em: ${valid.join(", ")}` };
      }
      if (typeof p.input !== "object" || p.input === null || Array.isArray(p.input)) {
        return { ok: false, error: "agent-task exige input (objeto)" };
      }
      return { ok: true };
    }
    case "outreach-dispatch": {
      // ABS06-T02 — despacho supervisionado via fila dedicada `outreach`.
      // O worker executa SOMENTE dry-run (channels.ts): nunca há envio real.
      if (p.channel !== "email" && p.channel !== "whatsapp") {
        return { ok: false, error: "outreach-dispatch exige channel email|whatsapp" };
      }
      if (typeof p.approvalId !== "string" || !p.approvalId) {
        return { ok: false, error: "outreach-dispatch exige approvalId (aprovação humana approved)" };
      }
      if (typeof p.to !== "string" || !p.to) {
        return { ok: false, error: "outreach-dispatch exige to (destinatário)" };
      }
      if (p.channel === "email") {
        if (typeof p.from !== "string" || !p.from) return { ok: false, error: "outreach-dispatch email exige from" };
        if (typeof p.subject !== "string" || !p.subject) return { ok: false, error: "outreach-dispatch email exige subject" };
        if (typeof p.textBody !== "string" || !p.textBody) return { ok: false, error: "outreach-dispatch email exige textBody" };
      } else {
        if (typeof p.templateName !== "string" || !p.templateName) {
          return { ok: false, error: "outreach-dispatch whatsapp exige templateName" };
        }
        if (typeof p.parameters !== "object" || p.parameters === null || Array.isArray(p.parameters)) {
          return { ok: false, error: "outreach-dispatch whatsapp exige parameters (objeto)" };
        }
      }
      return { ok: true };
    }
  }
}
