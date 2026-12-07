import type {
  ProviderAdapter,
  CompletionRequest,
  CompletionResult,
  AiProviderStatus,
} from "../types";
import { PROMPT_REGISTRY } from "../prompts";

/**
 * Templates canônicos do provedor mock — derivados do registro versionado
 * (prompts.ts, Ondas 16/28). O mock NÃO tem templates próprios: ele responde
 * de forma determinística aos promptKeys do registro.
 */
export const PROMPTS: Record<string, { version: string; template: string }> = Object.fromEntries(
  PROMPT_REGISTRY.filter((p) => p.status === "active").map((p) => [
    p.key,
    { version: p.version, template: p.template },
  ]),
);

export class MockDeterministicProvider implements ProviderAdapter {
  readonly id = "mock";
  readonly name = "mock";
  readonly displayName = "Simulação Determinística";
  readonly type = "mock" as const;
  readonly isLocal = true;
  readonly costTier = "free" as const;
  readonly defaultModel = "mock-deterministic-v1";

  async getStatus(): Promise<AiProviderStatus> {
    return "ready";
  }

  async getAvailableModels(): Promise<string[]> {
    return ["mock-deterministic-v1"];
  }

  async complete(
    req: CompletionRequest,
  ): Promise<
    Omit<CompletionResult, "promptKey" | "promptVersion" | "simulated">
  > {
    const prompt = PROMPTS[req.promptKey];
    let output: string;

    if (req.promptKey === "meridian.diagnose.v1") {
      output = JSON.stringify({
        diagnosis:
          "[SIMULADO] lead dentro do ICP hipótese; fit comercial a confirmar",
        justification:
          "[SIMULADO] rubrica aplicada sobre dados sintéticos; nenhuma fonte externa consultada",
        confidence: 0.4,
        nextAction:
          "[SIMULADO] aguardar revisão humana antes de qualquer abordagem",
        claimRefs: [],
      });
    } else if (req.promptKey === "meridian.qualify.v1") {
      output = JSON.stringify({
        score: 75,
        gaps: ["[SIMULADO] validar CNAE oficial", "[SIMULADO] confirmar decisor comercial"],
        recommendation: "[SIMULADO] avançar para qualificação aprofundada",
      });
    } else if (req.promptKey === "scout.research.v1") {
      output = JSON.stringify({
        sources: ["Receita Federal / CNPJ Público", "Portal da Transparência", "Site institucional"],
        signals: ["[SIMULADO] crescimento de quadro funcional", "[SIMULADO] presença digital ativa"],
      });
    } else if (req.promptKey === "beacon.draft.v1") {
      output =
        "[SIMULADO] Olá, identificamos alinhamento com a infraestrutura do Birthub Growth Office. Gostaríamos de apresentar como estruturamos a operação com governança completa.";
    } else if (req.promptKey === "relay.plan.v1") {
      output = JSON.stringify({
        steps: [
          "[SIMULADO] 1. Validar elegibilidade cadastral",
          "[SIMULADO] 2. Homologar claims de proposta",
          "[SIMULADO] 3. Submeter para aprovação do operador",
        ],
      });
    } else if (req.promptKey === "pledge.followup.v1") {
      output = JSON.stringify({
        commitment: "[SIMULADO] Contato de acompanhamento agendado",
        remindAt: new Date(Date.now() + 86400000 * 2).toISOString(),
      });
    } else if (req.promptKey === "aegis.supervise.v1") {
      output = JSON.stringify({
        risks: ["[SIMULADO] monitoramento de canal externo bloqueado"],
        approvalsNeeded: ["aprovação humana para transição de estágio"],
      });
    } else {
      output = JSON.stringify({
        simulated: true,
        promptKey: req.promptKey,
        promptVersion: req.promptVersion ?? prompt?.version ?? "prompt-v1",
        note: "resposta simulada — nenhum modelo real foi consultado",
        inputKeys: Object.keys(req.input),
      });
    }

    return {
      ok: true,
      provider: this.name,
      providerType: this.type,
      model: this.defaultModel,
      output,
      tokensIn: 0,
      tokensOut: 0,
      costUnits: 0,
      latencyMs: 5,
      isLocal: true,
    };
  }
}
