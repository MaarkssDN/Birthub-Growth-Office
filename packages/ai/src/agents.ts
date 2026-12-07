import type { AiGateway, CompletionResult } from "./index";
import {
  resolvePrompt,
  renderPrompt,
  type AgentTaskId,
  type MissionType,
} from "./prompts";

// AgentTaskId/MissionType são exportados pelo registro (prompts.ts) via index.ts.

/**
 * Casos de uso supervisionados dos 5 agentes restantes (Onda 15) +
 * execução dentro de steps de missão (Onda 16, ABS02).
 * Mesmo contrato do Meridian: entrada sanitizada, saída validada por schema,
 * guarda anti-promoções, provider/model/promptVersion auditáveis.
 * Nada aqui dispara ação externa — resultados são registros para revisão humana.
 *
 * Onda 16: `missionType` seleciona o prompt versionado por agente e por tipo
 * de missão; `memoryContext` (Onda 28) injeta resumo rolante + versão da
 * memória usada; `fallbackUsed` marca quando o provedor preferido falhou e
 * o router caiu para o mock determinístico/SIMULADO — nunca fingir real.
 */

export interface AgentTaskResult {
  ok: boolean;
  simulated: boolean;
  agentId: AgentTaskId;
  provider: string;
  model: string;
  promptKey: string;
  promptVersion: string;
  missionType: MissionType;
  /** True quando o provedor preferido falhou e houve fallback p/ SIMULADO. */
  fallbackUsed: boolean;
  /** Versão da memória comercial usada nesta inferência (Onda 28). */
  memoryVersion?: number;
  output?: string;
  parsed?: Record<string, unknown>;
  rejectedReason?: string;
  latencyMs?: number;
  tokensIn?: number;
  tokensOut?: number;
}

const FORBIDDEN_PROMISE = /(R\$\s?\d|US\$\s?\d|€\s?\d|\b\d+\s?%\s?(de\s+)?(desconto|aumento|garantia)|\bgarantid[oa]s?\b|\bSLA\b.{0,20}\d|\bcase\b.{0,30}(cliente|empresa))/i;

/** Remove PII desnecessária antes de enviar ao modelo. */
export function sanitizeForAi(input: Record<string, unknown>): Record<string, unknown> {
  const { email: _e, phone: _p, whatsapp: _w, document: _d, cpf: _c, ...rest } = input;
  return rest;
}

function extractJson(raw: string): Record<string, unknown> | null {
  try {
    const start = raw.indexOf("{");
    const end = raw.lastIndexOf("}");
    if (start < 0 || end <= start) return null;
    const obj = JSON.parse(raw.slice(start, end + 1)) as unknown;
    return typeof obj === "object" && obj !== null ? (obj as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Valida campos mínimos esperados por agente (exportado p/ evaluation.ts). */
export function validateAgentOutputSchema(agent: AgentTaskId, obj: Record<string, unknown>): boolean {
  switch (agent) {
    case "scout":
      return Array.isArray(obj.sources) || Array.isArray(obj.signals);
    case "relay":
      return Array.isArray(obj.steps);
    case "pledge":
      return typeof obj.commitment === "string" || typeof obj.remindAt === "string";
    case "aegis":
      return Array.isArray(obj.risks) || Array.isArray(obj.approvalsNeeded);
    case "meridian":
      return typeof obj.diagnosis === "string" || typeof obj.score === "number";
    case "beacon":
      return true; // saída textual
  }
}

export async function agentTask(
  gateway: AiGateway,
  opts: {
    agentId: AgentTaskId;
    input: Record<string, unknown>;
    missionId?: string;
    correlationId?: string;
    approvedClaims?: string[];
    maxTokens?: number;
    /** Tipo de missão: seleciona o prompt versionado (default por agente). */
    missionType?: MissionType;
    /** Versão de prompt pedida explicitamente (A/B, Onda 28). */
    promptVersion?: string;
    /** Provedor preferido; falha dele → fallback determinístico/SIMULADO. */
    preferredProvider?: string;
    /** Contexto de memória comercial rolante (Onda 28). */
    memoryContext?: { text: string; version: number };
  },
): Promise<AgentTaskResult> {
  const missionType = opts.missionType ?? (opts.agentId === "meridian" ? "lead-qualification" : "opportunity-prospecting");
  const task = resolvePrompt(opts.agentId, missionType, opts.promptVersion);
  if (!task) {
    return {
      ok: false,
      simulated: true,
      agentId: opts.agentId,
      provider: "none",
      model: "none",
      promptKey: `${opts.agentId}.unknown`,
      promptVersion: opts.promptVersion ?? "unversioned",
      missionType,
      fallbackUsed: false,
      rejectedReason: `prompt versionado não encontrado: agente=${opts.agentId} missionType=${missionType} version=${opts.promptVersion ?? "default"}`,
    };
  }
  const input = sanitizeForAi(opts.input);
  // O prompt renderizado (com few-shot) é o que o provedor vê; o gateway
  // recebe o input estruturado e o template fica registrado em auditoria
  // via promptKey/promptVersion. O texto renderizado é anexado como
  // `_promptRendered` apenas para o mock determinístico inspecionar.
  const rendered = renderPrompt(task, {
    ...input,
    ...(opts.memoryContext ? { memory: opts.memoryContext.text } : {}),
  });
  const res: CompletionResult = await gateway.complete({
    agentId: opts.agentId,
    promptKey: task.key,
    promptVersion: task.version,
    input: {
      ...input,
      _promptRendered: rendered,
      ...(opts.memoryContext ? { _memoryVersion: opts.memoryContext.version } : {}),
    },
    ...(opts.maxTokens !== undefined ? { maxTokens: opts.maxTokens } : { maxTokens: 800 }),
    ...(opts.missionId !== undefined ? { missionId: opts.missionId } : {}),
    ...(opts.correlationId !== undefined ? { correlationId: opts.correlationId } : {}),
    ...(opts.preferredProvider !== undefined ? { preferredProvider: opts.preferredProvider } : {}),
  });

  const fallbackUsed =
    opts.preferredProvider !== undefined &&
    opts.preferredProvider !== "mock" &&
    res.provider === "mock";

  const base: AgentTaskResult = {
    ok: res.ok,
    simulated: res.simulated,
    agentId: opts.agentId,
    provider: res.provider,
    model: res.model,
    promptKey: res.promptKey,
    promptVersion: res.promptVersion,
    missionType,
    fallbackUsed,
    ...(opts.memoryContext ? { memoryVersion: opts.memoryContext.version } : {}),
    ...(res.latencyMs !== undefined ? { latencyMs: res.latencyMs } : {}),
    ...(res.tokensIn !== undefined ? { tokensIn: res.tokensIn } : {}),
    ...(res.tokensOut !== undefined ? { tokensOut: res.tokensOut } : {}),
  };
  if (!res.ok || !res.output) {
    return { ...base, rejectedReason: res.error ?? "sem saída do provedor" };
  }

  const text = res.output;
  // Guarda anti-promoções em qualquer saída voltada a cliente (Beacon) ou estruturada.
  if (FORBIDDEN_PROMISE.test(text)) {
    return { ...base, output: text, rejectedReason: "saída contém promessa comercial potencialmente não validada — rejeitada pela guarda de claims" };
  }

  if (!task.expectsJson) {
    return { ...base, output: text };
  }

  const parsed = extractJson(text);
  if (!parsed || !validateAgentOutputSchema(opts.agentId, parsed)) {
    return {
      ...base,
      output: text,
      rejectedReason: res.simulated
        ? "saída simulada não atende ao schema do agente — esperado em modo SIMULADO"
        : "saída do modelo não é JSON válido para o schema do agente",
    };
  }
  return { ...base, output: text, parsed };
}
