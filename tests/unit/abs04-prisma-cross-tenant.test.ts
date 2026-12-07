import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { startTestPostgres, stopTestPostgres } from "../helpers/pglite-test-db";
import {
  PrismaCadenceStore,
  PrismaOpportunityMemoryStore,
  PrismaWorkspaceConfigStore,
  PrismaCompanyStore,
  PrismaOpportunityStore,
  prisma,
} from "@bgo/db";
import {
  defaultWorkspaceConfig,
  resolveSession,
  sha256,
  type StorePort,
} from "@bgo/commercial";

/**
 * ABS04-T03 — isolamento multi-workspace (Onda 22) no Prisma (PGlite).
 * Porta dedicada 5450. Prova que o workspace B nunca lê nem escreve dados
 * de A: cadência, memória comercial, histórico de oportunidade e config.
 * As correções de escopo desta onda são o que faz estes testes passarem —
 * antes, get/getByOpportunity/transition/setSchedule da cadência, get/append/
 * delete/exportJson da memória e opportunityHistory liam por id global.
 */
beforeAll(async () => {
  await startTestPostgres(5450);
}, 120000);

afterAll(async () => {
  await stopTestPostgres();
});

const WS_A = "ws-xt-a";
const WS_B = "ws-xt-b";

describe("ABS04 — cross-tenant: cadência (Prisma)", () => {
  it("B não lê nem escreve a cadência de A", async () => {
    const storeA = new PrismaCadenceStore(prisma(), WS_A);
    const storeB = new PrismaCadenceStore(prisma(), WS_B);
    const c = await storeA.enroll({ workspaceId: WS_A, opportunityId: "opp-xt-1", leadId: "lead-xt-1" });
    expect(await storeB.get(c.id)).toBeUndefined();
    expect(await storeB.getByOpportunity("opp-xt-1")).toBeUndefined();
    await expect(storeB.transition(c.id, "drafted")).rejects.toThrow("não encontrada");
    await expect(storeB.setSchedule(c.id, new Date().toISOString())).rejects.toThrow("não encontrada");
    await expect(
      storeB.enroll({ workspaceId: WS_B, opportunityId: "opp-xt-1", leadId: "lead-xt-1" }),
    ).rejects.toThrow("outro workspace");
    // A continua podendo operar a própria cadência.
    expect((await storeA.transition(c.id, "drafted")).state).toBe("drafted");
    expect((await storeA.getByOpportunity("opp-xt-1"))?.state).toBe("drafted");
  });
});

describe("ABS04 — cross-tenant: memória comercial (Prisma)", () => {
  it("B não lê, não anexa, não apaga nem exporta a memória de A", async () => {
    const memA = new PrismaOpportunityMemoryStore(prisma(), WS_A);
    const memB = new PrismaOpportunityMemoryStore(prisma(), WS_B);
    await memA.append("opp-xt-mem", { agentId: "aegis", kind: "note", text: "segredo do workspace A" });
    expect(await memB.get("opp-xt-mem")).toBeUndefined();
    await expect(
      memB.append("opp-xt-mem", { agentId: "aegis", kind: "note", text: "tentativa de B" }),
    ).rejects.toThrow("outro workspace");
    expect(await memB.delete("opp-xt-mem")).toBe(false);
    expect(await memB.exportJson()).not.toContain("segredo do workspace A");
    expect(await memA.exportJson()).toContain("segredo do workspace A");
    expect(await memA.delete("opp-xt-mem")).toBe(true);
  });
});

describe("ABS04 — cross-tenant: config por workspace (Prisma)", () => {
  it("config de A invisível e imutável para B", async () => {
    const db = prisma();
    for (const [id, slug] of [
      [WS_A, "ws-xt-a"],
      [WS_B, "ws-xt-b"],
    ] as const) {
      await db.workspace.upsert({
        where: { id },
        update: {},
        create: { id, slug, name: `Workspace ${slug}`, ownerId: "user_owner" },
      });
    }
    const cfgA = new PrismaWorkspaceConfigStore(db, WS_A);
    const cfgB = new PrismaWorkspaceConfigStore(db, WS_B);
    await cfgA.upsert({ ...defaultWorkspaceConfig(WS_A, "user:owner_a"), allowedProviders: ["groq"] });
    expect((await cfgB.get(WS_A))?.allowedProviders).toBeUndefined();
    expect(await cfgB.get(WS_B)).toBeUndefined();
    await expect(
      cfgB.upsert({ ...defaultWorkspaceConfig(WS_A, "user:owner_b"), allowedProviders: ["gemini"] }),
    ).rejects.toThrow("outro workspace");
    expect((await cfgA.get(WS_A))?.allowedProviders).toEqual(["groq"]);
  });
});

describe("ABS04 — cross-tenant: histórico de oportunidade (Prisma)", () => {
  it("B não lê o histórico da oportunidade de A", async () => {
    const db = prisma();
    const companiesA = new PrismaCompanyStore(db, WS_A);
    const oppsA = new PrismaOpportunityStore(db, WS_A);
    const oppsB = new PrismaOpportunityStore(db, WS_B);
    const batch = await companiesA.createImportBatch({
      fonte: "csv-upload",
      correlationId: "corr-xt",
      totalRows: 1,
      imported: 1,
      duplicates: 0,
      rejected: 0,
      importedBy: "user:op",
    });
    await companiesA.upsertCompanies(batch.id, [
      {
        company: {
          cnpj: "11222333000181",
          razaoSocial: "Empresa XT Alfa LTDA",
          fonte: "csv-upload",
          importadoEm: new Date().toISOString(),
        },
        score: 80,
        reasons: ["seed"],
        gaps: [],
        simulated: false,
      },
    ]);
    const company = (await companiesA.listCompanies({ pageSize: 10 })).items[0]!;
    await companiesA.reviewCompany(company.id, "approved", "user:approver_1");
    const { opportunity } = await oppsA.promoteCompany({
      companyId: company.id,
      approvedBy: "user:approver_1",
      justification: "seed XT",
      correlationId: "corr-xt-opp",
    });
    expect(await oppsB.getOpportunity(opportunity.id)).toBeUndefined();
    expect(await oppsB.opportunityHistory(opportunity.id)).toEqual([]);
    const histA = await oppsA.opportunityHistory(opportunity.id);
    expect(histA.length).toBeGreaterThanOrEqual(1);
    expect(histA[0]?.action).toBe("created");
  });
});

describe("ABS04 — cross-tenant: sessão só vale no workspace que a emitiu", () => {
  it("resolveSession recusa sessão de A no store de B", async () => {
    const tokenHash = sha256("token-sintetico-xt");
    const user = {
      id: "user_a",
      email: "a@exemplo.local",
      name: "Usuário A",
      role: "operator" as const,
      passwordHash: "x",
    };
    const session = {
      id: "sess-xt",
      tokenHash,
      userId: user.id,
      workspaceId: WS_A,
      role: "operator" as const,
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
      lastSeenAt: new Date().toISOString(),
    };
    const stub = (workspaceId: string) =>
      ({
        workspace: { id: workspaceId, slug: workspaceId, name: workspaceId, ownerId: "u", status: "active", createdAt: "" },
        getSessionByTokenHash: async () => session,
        getUser: async () => user,
        touchSession: async () => undefined,
      }) as unknown as StorePort;
    expect(await resolveSession(stub(WS_B), tokenHash)).toBeNull();
    const resolved = await resolveSession(stub(WS_A), tokenHash);
    expect(resolved?.user.id).toBe("user_a");
  });
});
