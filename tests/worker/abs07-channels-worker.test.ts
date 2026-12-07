import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { SupervisedChannels } from "@bgo/commercial";
import { PrismaChannelsStore } from "@bgo/db";
import { resolveWorkerStores } from "../../apps/worker/src/index";
import { startTestPostgres, stopTestPostgres } from "../helpers/pglite-test-db";

const WS = "ws-abs07-channels-worker";

/**
 * ABS07-T06(c) — wiring do worker: `resolveWorkerStores` com DATABASE_URL
 * (Postgres real via PGlite) deve devolver `backend: "postgres"` e um
 * `channels` (SupervisedChannels) apoiado no PrismaChannelsStore — o mesmo
 * estado que a API enxerga. Sem isso, o worker voltava a usar
 * MemoryChannelsStore e seus dry-runs continuavam invisíveis para a API.
 * Porta dedicada 5448 (vitest roda arquivos em paralelo).
 */
describe("ABS07-T06(c) — worker resolve stores persistentes de canais", () => {
  beforeAll(async () => {
    await startTestPostgres(5448);
  }, 60000);
  afterAll(async () => {
    await stopTestPostgres();
  });

  it("resolveWorkerStores (postgres) devolve channels persistido e compartilhado", async () => {
    const stores = await resolveWorkerStores();
    try {
      expect(stores.backend).toBe("postgres");
      expect(stores.channels).toBeInstanceOf(SupervisedChannels);

      const approval = await stores.channels.requestApproval({
        workspaceId: WS,
        channel: "email",
        recipient: "contato-worker@sintetico.local",
        preview: "Preview worker",
        templateKey: "proposta_v1",
        templateVersion: 1,
        claimKeys: [],
        requestedBy: "user:operator_1",
      });
      await stores.channels.decideApproval({
        workspaceId: WS,
        approvalId: approval.id,
        decision: "approved",
        decidedBy: "user:approver_1",
      });
      const dry = await stores.channels.emailDryRun({
        workspaceId: WS,
        approvalId: approval.id,
        from: "bgo@sintetico.local",
        to: "contato-worker@sintetico.local",
        subject: "Proposta worker",
        textBody: "Corpo sintético (worker).",
        requestedBy: "user:operator_1",
      });
      expect(dry.sent).toBe(false);

      // Uma instância independente do PrismaChannelsStore (lado API) vê o dry-run.
      const apiSide = new PrismaChannelsStore();
      const listed = await apiSide.listDryRuns(WS);
      expect(listed.map((r) => r.id)).toContain(dry.id);
    } finally {
      await stores.disconnect?.().catch(() => undefined);
    }
  });
});
