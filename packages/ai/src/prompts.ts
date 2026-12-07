/**
 * Registro versionado de prompts — Ondas 16 e 28 (ABSOLUTE ABS02).
 *
 * Cada prompt é identificado por (agentId, missionType, version) e é
 * IMUTÁVEL depois de publicado: uma mudança cria uma nova versão.
 * - `key` é o identificador estável usado em logs/auditoria (`agent.tarefa.vN`).
 * - `fewShot` são exemplos APROVADOS (sintéticos) por tipo de tarefa; entram
 *   no prompt versionado (Onda 28) e nunca contêm PII real.
 * - O provedor mock (`providers/mock.ts`) responde a partir destes templates;
 *   nenhum prompt novo assume sem benchmark não-pior (Onda 28, evaluation.ts).
 */

export type AgentTaskId = "scout" | "beacon" | "relay" | "pledge" | "aegis" | "meridian";

export type MissionType =
  | "opportunity-prospecting"
  | "lead-qualification"
  | "demo-flow"
  | "cadence-followup";

export interface FewShotExample {
  /** Identificador estável do exemplo aprovado. */
  id: string;
  /** Entrada sintética do exemplo (sem PII real). */
  input: string;
  /** Saída aprovada correspondente. */
  output: string;
  approvedBy: string;
  approvedAt: string;
}

export interface PromptDefinition {
  key: string;
  version: string;
  agentId: AgentTaskId;
  missionType: MissionType;
  template: string;
  expectsJson: boolean;
  fewShot: FewShotExample[];
  status: "active" | "deprecated";
}

const FEW_SHOT_APPROVED_BY = "approver:abs02-seed";
const FEW_SHOT_APPROVED_AT = "2026-12-06";

function def(
  key: string,
  version: string,
  agentId: AgentTaskId,
  missionType: MissionType,
  template: string,
  expectsJson: boolean,
  fewShot: FewShotExample[] = [],
): PromptDefinition {
  return { key, version, agentId, missionType, template, expectsJson, fewShot, status: "active" };
}

/**
 * Catálogo canônico. Os templates v1 reproduzem ao pé da letra os prompts
 * já homologados nas Ondas 03/15 (providers/mock.ts) — nenhuma reescrita
 * silenciosa: a v1 é a linha de base auditada.
 */
export const PROMPT_REGISTRY: PromptDefinition[] = [
  def(
    "scout.research.v1",
    "prompt-v1",
    "scout",
    "opportunity-prospecting",
    "Você é Scout, pesquisador de contas. Para a conta {{company}}, liste fontes públicas verificáveis e sinais de fit. Responda JSON: {sources[], signals[]}.",
    true,
    [
      {
        id: "scout-ex-01",
        input: '{"company": "Empresa Sintética Alfa LTDA (CNPJ sintético, segmento Logística, ativa)"}',
        output: '{"sources": ["Receita Federal / CNPJ Público", "Site institucional"], "signals": ["[SIMULADO] presença digital ativa"]}',
        approvedBy: FEW_SHOT_APPROVED_BY,
        approvedAt: FEW_SHOT_APPROVED_AT,
      },
    ],
  ),
  def(
    "beacon.draft.v1",
    "prompt-v1",
    "beacon",
    "opportunity-prospecting",
    "Você é Beacon, preparador de abordagens. Escreva rascunho de primeira abordagem para {{lead}} usando SOMENTE claims aprovados: {{claims}}. Nunca prometa preço/SLA/features pendentes. Retorne texto do rascunho.",
    false,
    [
      {
        id: "beacon-ex-01",
        input: '{"lead": "Empresa Sintética Alfa LTDA", "claims": ["claim-institucional-birthub"]}',
        output: "[SIMULADO] Olá, identificamos alinhamento com a infraestrutura do Birthub Growth Office. Gostaríamos de apresentar como estruturamos a operação com governança completa.",
        approvedBy: FEW_SHOT_APPROVED_BY,
        approvedAt: FEW_SHOT_APPROVED_AT,
      },
    ],
  ),
  def(
    "relay.plan.v1",
    "prompt-v1",
    "relay",
    "opportunity-prospecting",
    "Você é Relay, coordenador comercial. Dada a missão {{mission}}, proponha a sequência de tarefas e responsáveis. Retorne JSON: {steps[]}.",
    true,
  ),
  def(
    "pledge.followup.v1",
    "prompt-v1",
    "pledge",
    "opportunity-prospecting",
    "Você é Pledge, compromissos e follow-up. Para o lead {{lead}} e estágio {{stage}}, proponha o próximo compromisso e lembrete. Retorne JSON: {commitment, remindAt}.",
    true,
    [
      {
        id: "pledge-ex-01",
        input: '{"lead": "Empresa Sintética Alfa LTDA", "stage": "outreach_drafted"}',
        output: '{"commitment": "[SIMULADO] Revisar rascunho aprovado com o operador em até 24h", "remindAt": "[SIMULADO] +24h"}',
        approvedBy: FEW_SHOT_APPROVED_BY,
        approvedAt: FEW_SHOT_APPROVED_AT,
      },
    ],
  ),
  def(
    "aegis.supervise.v1",
    "prompt-v1",
    "aegis",
    "opportunity-prospecting",
    "Você é Aegis, supervisor central. Revise a missão {{mission}} quanto a riscos, aprovações pendentes e conformidade de claims. Retorne JSON: {risks[], approvalsNeeded[]}.",
    true,
  ),
  def(
    "meridian.qualify.v1",
    "prompt-v1",
    "meridian",
    "lead-qualification",
    "Você é Meridian, qualificador SDR do Birthub Growth Office. Avalie o lead {{lead}} contra o ICP {{icp}} usando a rubrica {{rubric}}. Responda APENAS JSON: {score, gaps[], recommendation}.",
    true,
  ),
  def(
    "meridian.diagnose.v1",
    "prompt-v2",
    "meridian",
    "lead-qualification",
    "Você é Meridian, qualificador SDR do Birthub Growth Office. Produza um diagnóstico comercial ESTRUTURADO do lead {{lead}} contra o ICP {{icp}} e rubrica {{rubric}}. Responda APENAS JSON válido: {diagnosis:string, justification:string, confidence:number(0-1), nextAction:string, claimRefs:string[]}. REGRAS DURAS: nunca invente preços, funcionalidades, prazos, SLA ou cases; use somente claimRefs aprovados em {{approvedClaims}}; se faltar informação, declare em justification e reduza confidence.",
    true,
  ),
  // Demo-flow reutiliza os mesmos prompts v1 da prospecção (mesma semântica).
  def(
    "scout.research.v1",
    "prompt-v1",
    "scout",
    "demo-flow",
    "Você é Scout, pesquisador de contas. Para a conta {{company}}, liste fontes públicas verificáveis e sinais de fit. Responda JSON: {sources[], signals[]}.",
    true,
  ),
  def(
    "beacon.draft.v1",
    "prompt-v1",
    "beacon",
    "demo-flow",
    "Você é Beacon, preparador de abordagens. Escreva rascunho de primeira abordagem para {{lead}} usando SOMENTE claims aprovados: {{claims}}. Nunca prometa preço/SLA/features pendentes. Retorne texto do rascunho.",
    false,
  ),
  def(
    "pledge.followup.v1",
    "prompt-v1",
    "pledge",
    "demo-flow",
    "Você é Pledge, compromissos e follow-up. Para o lead {{lead}} e estágio {{stage}}, proponha o próximo compromisso e lembrete. Retorne JSON: {commitment, remindAt}.",
    true,
  ),
];

/** Chave padrão por agente quando nenhum missionType é informado. */
export const DEFAULT_MISSION_TYPE: Record<AgentTaskId, MissionType> = {
  scout: "opportunity-prospecting",
  beacon: "opportunity-prospecting",
  relay: "opportunity-prospecting",
  pledge: "opportunity-prospecting",
  aegis: "opportunity-prospecting",
  meridian: "lead-qualification",
};

/**
 * Resolve o prompt ativo para (agente, tipo de missão, versão).
 * Sem correspondência exata: cai para o prompt v1 do agente no tipo
 * padrão; se nem isso existir, retorna null (chamador falha fechado).
 */
export function resolvePrompt(
  agentId: AgentTaskId,
  missionType?: MissionType,
  version?: string,
): PromptDefinition | null {
  const type = missionType ?? DEFAULT_MISSION_TYPE[agentId];
  const exact = PROMPT_REGISTRY.find(
    (p) =>
      p.agentId === agentId &&
      p.missionType === type &&
      p.status === "active" &&
      (version === undefined || p.version === version),
  );
  if (exact) return exact;
  if (version !== undefined) return null; // versão pedida não existe: falhar fechado
  return (
    PROMPT_REGISTRY.find(
      (p) => p.agentId === agentId && p.missionType === DEFAULT_MISSION_TYPE[agentId] && p.status === "active",
    ) ?? null
  );
}

export function listPrompts(): PromptDefinition[] {
  return [...PROMPT_REGISTRY];
}

/** Renderiza o template com os exemplos few-shot aprovados (Onda 28). */
export function renderPrompt(definition: PromptDefinition, input: Record<string, unknown>): string {
  let text = definition.template;
  for (const [k, v] of Object.entries(input)) {
    text = text.replaceAll(`{{${k}}}`, typeof v === "string" ? v : JSON.stringify(v));
  }
  if (definition.fewShot.length > 0) {
    const examples = definition.fewShot
      .map((e) => `Exemplo aprovado (${e.id}):\nEntrada: ${e.input}\nSaída: ${e.output}`)
      .join("\n---\n");
    text += `\n\nExemplos aprovados para este tipo de tarefa (siga o mesmo formato):\n${examples}`;
  }
  return text;
}
