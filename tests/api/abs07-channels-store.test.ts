import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { SupervisedChannels, buildEmailPayload } from "@bgo/commercial";
import { PrismaChannelsStore } from "@bgo/db";
import { startTestPostgres, stopTestPostgres } from "../helpers/pglite-test-db";
import type { DryRunRecord } from "@bgo/commercial";

const WS = "ws-abs07-channels";

/**
 * ABS07-T06(c) — PrismaChannelsStore.
 *
 * Antes desta onda, API e worker tinham cada um seu MemoryChannelsStore: os
 * dry-runs do worker nunca eram visíveis pela API e nada sobrevivia a um
 * restart. Estes testes provam, contra Postgres real (PGlite), que o store
 * Prisma persiste dry-runs, aprovações e supressões e que uma SEGUNDA
 * instância do store (outro processo/cliente) enxerga o que a primeira
 * escreveu — o comportamento que o MemoryChannelsStore não tinha.
 * Porta dedicada 5447 (vitest roda arquivos em paralelo — 5446 já é usada
 * por tests/unit/pglite-persistence.test.ts e
 * tests/unit/abs03-prisma-cadence-lgpd.test.ts).
 */
describe("ABS07-T06(c) — PrismaChannelsStore (canais supervisionados persistidos)", () => {
  beforeAll(async () => {
    await startTestPostgres(5447);
  }, 60000);
  afterAll(async () => {
    await stopTestPostgres();
  });

  it("persiste dry-run e o torna visível por outra instância do store", async () => {
    const storeA = new PrismaChannelsStore();
    const storeB = new PrismaChannelsStore();
    const record: DryRunRecord = {
      id: `dry_${randomUUID()}`,
      workspaceId: WS,
      channel: "email",
      recipient: "contato@sintetico.local",
      payload: buildEmailPayload({
        from: "bgo@sintetico.local",
        to: "contato@sintetico.local",
        subject: "Proposta — teste",
        textBody: "Olá, proposta sintética.",
        correlationId: randomUUID(),
      }),
      sent: false,
      transport: "none",
      mode: "dry-run",
      correlationId: randomUUID(),
      createdAt: new Date().toISOString(),
      status: "dry_run_recorded",
    };
    await storeA.saveDryRun(record);

    const listed = await storeB.listDryRuns(WS);
    const found = listed.find((r) => r.id === record.id);
    expect(found).toBeDefined();
    expect(found?.sent).toBe(false);
    expect(found?.transport).toBe("none");
    expect(found?.mode).toBe("dry-run");
    expect(found?.status).toBe("dry_run_recorded");
    expect(found?.payload).toEqual(record.payload);
    // Outro workspace não vê o dry-run.
    expect(await storeB.listDryRuns("ws-outro")).not.toContainEqual(
      expect.objectContaining({ id: record.id }),
    );
  });

  it("persiste o ciclo de aprovação (pending → approved) entre instâncias", async () => {
    const storeA = new PrismaChannelsStore();
    const storeB = new PrismaChannelsStore();
    const channelsA = new SupervisedChannels(storeA);
    const channelsB = new SupervisedChannels(storeB);

    const approval = await channelsA.requestApproval({
      workspaceId: WS,
      channel: "email",
      recipient: "contato@sintetico.local",
      preview: "Preview da proposta sintética",
      subject: "Proposta — teste",
      templateKey: "proposta_v1",
      templateVersion: 1,
      claimKeys: ["claim_1"],
      requestedBy: "user:operator_1",
    });
    expect(approval.status).toBe("pending");

    // A segunda instância (outro processo) enxerga a aprovação pendente.
    expect(await channelsB.listDryRuns(WS)).toBeDefined();
    const pending = await storeB.getApproval(WS, approval.id);
    expect(pending?.status).toBe("pending");

    const decided = await channelsB.decideApproval({
      workspaceId: WS,
      approvalId: approval.id,
      decision: "approved",
      decidedBy: "user:approver_1",
      reason: "ok",
    });
    expect(decided.status).toBe("approved");
    expect(decided.decidedBy).toBe("user:approver_1");

    // A primeira instância enxerga a decisão.
    const after = await storeA.getApproval(WS, approval.id);
    expect(after?.status).toBe("approved");
    expect(after?.decidedAt).toBeDefined();
    expect(await storeA.listApprovals(WS, "approved")).toContainEqual(
      expect.objectContaining({ id: approval.id }),
    );
    expect(await storeA.listApprovals(WS, "pending")).not.toContainEqual(
      expect.objectContaining({ id: approval.id }),
    );
  });

  it("dry-run via SupervisedChannels fica visível pela outra instância (nada é enviado)", async () => {
    const storeA = new PrismaChannelsStore();
    const storeB = new PrismaChannelsStore();
    const channelsA = new SupervisedChannels(storeA);

    const approval = await channelsA.requestApproval({
      workspaceId: WS,
      channel: "email",
      recipient: "contato2@sintetico.local",
      preview: "Preview 2",
      templateKey: "proposta_v1",
      templateVersion: 1,
      claimKeys: [],
      requestedBy: "user:operator_1",
    });
    await channelsA.decideApproval({
      workspaceId: WS,
      approvalId: approval.id,
      decision: "approved",
      decidedBy: "user:approver_1",
    });

    const dry = await channelsA.emailDryRun({
      workspaceId: WS,
      approvalId: approval.id,
      from: "bgo@sintetico.local",
      to: "contato2@sintetico.local",
      subject: "Proposta — teste 2",
      textBody: "Corpo sintético.",
      requestedBy: "user:operator_1",
    });
    expect(dry.sent).toBe(false);

    const listed = await storeB.listDryRuns(WS);
    expect(listed.map((r) => r.id)).toContain(dry.id);
  });

  it("supressão global é compartilhada entre instâncias e é idempotente", async () => {
    const storeA = new PrismaChannelsStore();
    const storeB = new PrismaChannelsStore();
    const recipient = "OptOut@Sintetico.local";

    expect(await storeA.isGloballySuppressed(recipient)).toBe(false);
    await storeA.addGlobalSuppression(`  ${recipient} `);
    expect(await storeB.isGloballySuppressed("optout@sintetico.local")).toBe(true);
    // Segunda inserção do mesmo destinatário não falha (upsert).
    await storeB.addGlobalSuppression("OPTOUT@sintetico.local");
    expect(await storeA.isGloballySuppressed(recipient)).toBe(true);
  });
});
