/**
 * Config por workspace — Onda 22 (ABSOLUTE ABS04).
 *
 * Um registro por workspace (workspaceId é a chave). Campos:
 * - icpProfileId: perfil de ICP ativo de referência (opcional).
 * - tariffsVersion: versão de tarifas de IA de referência (ex.: "tariff-v1").
 * - allowedProviders: ids de providers de IA permitidos neste workspace;
 *   lista VAZIA = sem restrição (padrão; documentado). Valores fora da
 *   lista conhecida de providers são recusados na validação.
 * - budgets: tetos de costUnits por dia/mês (undefined = sem teto); o
 *   enforcement continua sendo o do CostLedger/gateway — a config é a
 *   FONTE desses tetos quando presente.
 *
 * A config NÃO altera comportamento de inferência sozinha nesta onda: ela é
 * modelo + persistência + API (GET/PUT) + testes, e o GET alimenta a UI de
 * analytics (exibe providers permitidos e orçamentos). Enforcement de
 * allowedProviders no gateway é trabalho da Onda 29 (segurança) — registrado
 * como pendência, não simulado.
 */

export interface WorkspaceBudgets {
  dailyUnits?: number;
  monthlyUnits?: number;
}

export interface WorkspaceConfig {
  workspaceId: string;
  icpProfileId?: string;
  tariffsVersion?: string;
  allowedProviders: string[];
  budgets: WorkspaceBudgets;
  updatedBy: string;
  updatedAt: string;
}

export interface WorkspaceConfigInput {
  icpProfileId?: string;
  tariffsVersion?: string;
  allowedProviders?: string[];
  budgets?: WorkspaceBudgets;
}

/** Providers conhecidos do gateway (ver packages/ai/src/providers/*). */
export const KNOWN_PROVIDERS = ["mock", "ollama", "groq", "gemini", "openrouter", "cloudflare", "xai"] as const;

export function defaultWorkspaceConfig(workspaceId: string, updatedBy = "system"): WorkspaceConfig {
  return {
    workspaceId,
    allowedProviders: [],
    budgets: {},
    updatedBy,
    updatedAt: new Date().toISOString(),
  };
}

/** Validação pura — devolve a lista de erros (vazia = válido). */
export function validateWorkspaceConfig(input: WorkspaceConfigInput): string[] {
  const errors: string[] = [];
  if (input.icpProfileId !== undefined && input.icpProfileId.trim() === "") {
    errors.push("icpProfileId não pode ser vazio");
  }
  if (input.tariffsVersion !== undefined && input.tariffsVersion.trim() === "") {
    errors.push("tariffsVersion não pode ser vazio");
  }
  if (input.allowedProviders !== undefined) {
    if (!Array.isArray(input.allowedProviders)) {
      errors.push("allowedProviders deve ser uma lista");
    } else {
      const seen = new Set<string>();
      for (const p of input.allowedProviders) {
        if (typeof p !== "string" || p.trim() === "") {
          errors.push("allowedProviders contém valor vazio");
        } else if (!(KNOWN_PROVIDERS as readonly string[]).includes(p)) {
          errors.push(`provider desconhecido em allowedProviders: ${p}`);
        } else if (seen.has(p)) {
          errors.push(`provider duplicado em allowedProviders: ${p}`);
        }
        seen.add(p);
      }
    }
  }
  if (input.budgets !== undefined) {
    const { dailyUnits, monthlyUnits } = input.budgets;
    if (dailyUnits !== undefined && (!Number.isFinite(dailyUnits) || dailyUnits < 0)) {
      errors.push("budgets.dailyUnits deve ser >= 0");
    }
    if (monthlyUnits !== undefined && (!Number.isFinite(monthlyUnits) || monthlyUnits < 0)) {
      errors.push("budgets.monthlyUnits deve ser >= 0");
    }
    if (
      dailyUnits !== undefined &&
      monthlyUnits !== undefined &&
      monthlyUnits < dailyUnits
    ) {
      errors.push("budgets.monthlyUnits não pode ser menor que budgets.dailyUnits");
    }
  }
  return errors;
}

export function applyWorkspaceConfigUpdate(
  current: WorkspaceConfig,
  input: WorkspaceConfigInput,
  updatedBy: string,
): WorkspaceConfig {
  const next: WorkspaceConfig = {
    workspaceId: current.workspaceId,
    allowedProviders: input.allowedProviders !== undefined ? [...input.allowedProviders] : current.allowedProviders,
    budgets: input.budgets !== undefined ? { ...input.budgets } : { ...current.budgets },
    updatedBy,
    updatedAt: new Date().toISOString(),
  };
  const icpProfileId = input.icpProfileId !== undefined ? input.icpProfileId : current.icpProfileId;
  if (icpProfileId !== undefined) next.icpProfileId = icpProfileId;
  const tariffsVersion = input.tariffsVersion !== undefined ? input.tariffsVersion : current.tariffsVersion;
  if (tariffsVersion !== undefined) next.tariffsVersion = tariffsVersion;
  return next;
}

export interface WorkspaceConfigStorePort {
  get(workspaceId: string): Promise<WorkspaceConfig | undefined>;
  upsert(config: WorkspaceConfig): Promise<WorkspaceConfig>;
}

/** Implementação em memória (testes + API sem Postgres; ver PrismaWorkspaceConfigStore em @bgo/db). */
export class MemoryWorkspaceConfigStore implements WorkspaceConfigStorePort {
  private map = new Map<string, WorkspaceConfig>();

  async get(workspaceId: string): Promise<WorkspaceConfig | undefined> {
    return this.map.get(workspaceId);
  }

  async upsert(config: WorkspaceConfig): Promise<WorkspaceConfig> {
    this.map.set(config.workspaceId, { ...config, allowedProviders: [...config.allowedProviders], budgets: { ...config.budgets } });
    return this.map.get(config.workspaceId)!;
  }
}
