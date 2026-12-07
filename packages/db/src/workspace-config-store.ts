import type { PrismaClient } from "@prisma/client";
import { prisma as defaultPrisma } from "./client";
import {
  defaultWorkspaceConfig,
  type WorkspaceConfig,
  type WorkspaceConfigStorePort,
} from "@bgo/commercial";

/**
 * Config por workspace sobre PostgreSQL — Onda 22 (ABS04).
 * Um registro por workspace; o store é construído com o workspaceId e TODAS
 * as operações são escopadas por ele (upsert recusa config de outro workspace).
 */
export class PrismaWorkspaceConfigStore implements WorkspaceConfigStorePort {
  constructor(
    private client: PrismaClient = defaultPrisma(),
    private workspaceId: string = "birthub-growth",
  ) {}

  async get(workspaceId: string): Promise<WorkspaceConfig | undefined> {
    if (workspaceId !== this.workspaceId) return undefined;
    const row = await this.client.workspaceConfig.findUnique({ where: { workspaceId } });
    return row ? toConfig(row) : undefined;
  }

  async upsert(config: WorkspaceConfig): Promise<WorkspaceConfig> {
    if (config.workspaceId !== this.workspaceId) {
      throw new Error(
        `config pertence a outro workspace (esperado ${this.workspaceId}, recebido ${config.workspaceId})`,
      );
    }
    const row = await this.client.workspaceConfig.upsert({
      where: { workspaceId: config.workspaceId },
      update: {
        ...(config.icpProfileId !== undefined ? { icpProfileId: config.icpProfileId } : {}),
        ...(config.tariffsVersion !== undefined ? { tariffsVersion: config.tariffsVersion } : {}),
        allowedProviders: config.allowedProviders as unknown as object,
        budgets: config.budgets as unknown as object,
        updatedBy: config.updatedBy,
      },
      create: {
        workspaceId: config.workspaceId,
        ...(config.icpProfileId !== undefined ? { icpProfileId: config.icpProfileId } : {}),
        ...(config.tariffsVersion !== undefined ? { tariffsVersion: config.tariffsVersion } : {}),
        allowedProviders: config.allowedProviders as unknown as object,
        budgets: config.budgets as unknown as object,
        updatedBy: config.updatedBy,
      },
    });
    return toConfig(row);
  }
}

function toConfig(row: {
  workspaceId: string;
  icpProfileId: string | null;
  tariffsVersion: string | null;
  allowedProviders: unknown;
  budgets: unknown;
  updatedBy: string;
  updatedAt: Date;
}): WorkspaceConfig {
  const base = defaultWorkspaceConfig(row.workspaceId, row.updatedBy);
  return {
    ...base,
    ...(row.icpProfileId ? { icpProfileId: row.icpProfileId } : {}),
    ...(row.tariffsVersion ? { tariffsVersion: row.tariffsVersion } : {}),
    allowedProviders: Array.isArray(row.allowedProviders) ? (row.allowedProviders as string[]) : [],
    budgets: (row.budgets as WorkspaceConfig["budgets"]) ?? {},
    updatedBy: row.updatedBy,
    updatedAt: row.updatedAt.toISOString(),
  };
}
