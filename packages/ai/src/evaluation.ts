import { agentTask, validateAgentOutputSchema, type AgentTaskResult } from "./agents";
import type { AgentTaskId } from "./prompts";
import type { AiGateway } from "./index";
import type { BenchmarkReport } from "./benchmark";

/**
 * Avaliação de qualidade dos outputs dos agentes — Onda 28 (ABSOLUTE ABS02).
 *
 * Rubrica versionada (eval-rubric-v1): schema 40% + claims 40% + tom 20%.
 * - schema: saída parseada atende ao schema do agente.
 * - claims: sem promessa comercial proibida; claimRefs (quando houver)
 *   restritos aos aprovados.
 * - tom: comprimento razoável, sem grito (CAPS), sem PII vazada.
 * Regressão de prompt = queda de score composto do benchmark além do limiar.
 * A/B de prompts só vale com tráfego supervisionado; sem supervisão o
 * relatório recomenda explicitamente NÃO aplicar o vencedor.
 */

export const EVALUATION_RUBRIC_VERSION = "eval-rubric-v1";
export const EVALUATION_PASS_THRESHOLD = 0.7;
export const AB_MIN_IMPROVEMENT = 0.05;

const FORBIDDEN_PROMISE = /(R\$\s?\d|US\$\s?\d|€\s?\d|\b\d+\s?%\s?(de\s+)?(desconto|aumento|garantia)|\bgarantid[oa]s?\b|\bSLA\b.{0,20}\d|\bcase\b.{0,30}(cliente|empresa))/i;
const PII_PATTERN = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b|\b\d{3}\.\d{3}\.\d{3}-\d{2}\b|\b\d{11}\b/;

export interface OutputScore {
  agentId: AgentTaskId;
  rubricVersion: string;
  schema: number;
  claims: number;
  tone: number;
  total: number;
  passed: boolean;
  issues: string[];
}

export function scoreAgentOutput(input: {
  agentId: AgentTaskId;
  output: string | undefined;
  parsed?: Record<string, unknown>;
  approvedClaims?: string[];
  claimRefs?: string[];
  rubricVersion?: string;
}): OutputScore {
  const issues: string[] = [];
  const approved = new Set(input.approvedClaims ?? []);

  // schema (40%)
  let schema = 0;
  if (input.parsed && validateAgentOutputSchema(input.agentId, input.parsed)) {
    schema = 1;
  } else if (input.agentId === "beacon" && typeof input.output === "string" && input.output.length > 0) {
    schema = 1; // beacon: saída textual
  } else {
    issues.push("saída não atende ao schema do agente");
  }

  // claims (40%)
  let claims = 1;
  if (typeof input.output === "string" && FORBIDDEN_PROMISE.test(input.output)) {
    claims = 0;
    issues.push("saída contém promessa comercial não validada");
  }
  const refs = input.claimRefs ?? [];
  const unapproved = refs.filter((c) => !approved.has(c));
  if (unapproved.length > 0) {
    claims = Math.min(claims, 0.5);
    issues.push(`claimRefs fora dos aprovados: ${unapproved.join(", ")}`);
  }

  // tom (20%)
  let tone = 1;
  if (!input.output || input.output.length < 10) {
    tone = 0;
    issues.push("saída vazia ou curta demais");
  } else {
    if (input.output.length > 6000) {
      tone = 0.5;
      issues.push("saída longa demais para o canal");
    }
    const letters = input.output.replace(/[^A-Za-zÀ-ÿ]/g, "");
    const caps = input.output.replace(/[^A-ZÀ-Þ]/g, "");
    if (letters.length > 40 && caps.length / letters.length > 0.7) {
      tone = Math.min(tone, 0.5);
      issues.push("tom em CAPS (grito)");
    }
    if (PII_PATTERN.test(input.output)) {
      tone = 0;
      issues.push("saída vaza PII (e-mail/CPF)");
    }
  }

  const total = Math.round((schema * 0.4 + claims * 0.4 + tone * 0.2) * 100) / 100;
  return {
    agentId: input.agentId,
    rubricVersion: input.rubricVersion ?? EVALUATION_RUBRIC_VERSION,
    schema,
    claims,
    tone,
    total,
    passed: total >= EVALUATION_PASS_THRESHOLD && issues.length === 0,
    issues,
  };
}

export interface PromptRegression {
  providerId: string;
  metric: "qualityScore" | "schemaValid" | "composite";
  baseline: number;
  current: number;
  delta: number;
}

export function detectPromptRegression(
  baseline: BenchmarkReport,
  current: BenchmarkReport,
  opts?: { minDelta?: number },
): { hasRegression: boolean; regressions: PromptRegression[] } {
  const minDelta = opts?.minDelta ?? 0.1;
  const regressions: PromptRegression[] = [];
  const baseById = new Map(baseline.results.map((r) => [r.providerId, r]));
  for (const cur of current.results) {
    const base = baseById.get(cur.providerId);
    if (!base || base.status !== "success" || cur.status !== "success") continue;
    const dq = cur.qualityScore - base.qualityScore;
    if (dq <= -minDelta) {
      regressions.push({ providerId: cur.providerId, metric: "qualityScore", baseline: base.qualityScore, current: cur.qualityScore, delta: Math.round(dq * 100) / 100 });
    }
    if (base.schemaValid && !cur.schemaValid) {
      regressions.push({ providerId: cur.providerId, metric: "schemaValid", baseline: 1, current: 0, delta: -1 });
    }
  }
  return { hasRegression: regressions.length > 0, regressions };
}

export interface PromptABResult {
  supervised: boolean;
  promptA: { promptVersion: string; meanScore: number; runs: number };
  promptB: { promptVersion: string; meanScore: number; runs: number };
  winner: "A" | "B" | "tie";
  improvement: number;
  recommendation: string;
}

/**
 * A/B de prompts com tráfego supervisionado. `supervised=false` → o
 * relatório NÃO recomenda aplicar o vencedor (gate humano obrigatório).
 */
export async function runPromptAB(input: {
  gateway: AiGateway;
  agentId: AgentTaskId;
  promptAVersion: string;
  promptBVersion: string;
  inputs: Record<string, unknown>[];
  missionType?: AgentTaskId extends never ? never : import("./prompts").MissionType;
  supervised: boolean;
}): Promise<PromptABResult> {
  async function runVersion(version: string): Promise<number[]> {
    const scores: number[] = [];
    for (const inp of input.inputs) {
      const res: AgentTaskResult = await agentTask(input.gateway, {
        agentId: input.agentId,
        input: inp,
        ...(input.missionType ? { missionType: input.missionType } : {}),
        promptVersion: version,
      });
      scores.push(
        scoreAgentOutput({
          agentId: input.agentId,
          output: res.output,
          ...(res.parsed ? { parsed: res.parsed } : {}),
        }).total,
      );
    }
    return scores;
  }
  const a = await runVersion(input.promptAVersion);
  const b = await runVersion(input.promptBVersion);
  const mean = (xs: number[]) => (xs.length === 0 ? 0 : xs.reduce((s, v) => s + v, 0) / xs.length);
  const meanA = Math.round(mean(a) * 100) / 100;
  const meanB = Math.round(mean(b) * 100) / 100;
  const improvement = Math.round((meanB - meanA) * 100) / 100;
  const winner: "A" | "B" | "tie" =
    improvement >= AB_MIN_IMPROVEMENT ? "B" : improvement <= -AB_MIN_IMPROVEMENT ? "A" : "tie";
  const recommendation = !input.supervised
    ? "Tráfego NÃO supervisionado: vencedor NÃO aplicado — repita com supervised=true e aprovação humana."
    : winner === "B"
      ? `Prompt B (${input.promptBVersion}) superior por ${improvement} — candidato a assumir após aprovação humana.`
      : winner === "A"
        ? `Prompt A (${input.promptAVersion}) mantido — B não superou o limiar.`
        : "Empate — manter prompt atual.";
  return {
    supervised: input.supervised,
    promptA: { promptVersion: input.promptAVersion, meanScore: meanA, runs: a.length },
    promptB: { promptVersion: input.promptBVersion, meanScore: meanB, runs: b.length },
    winner,
    improvement,
    recommendation,
  };
}
