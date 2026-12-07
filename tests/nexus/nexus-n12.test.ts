import { describe, expect, it } from "vitest";
import { isWorkerEntrypoint } from "@bgo/worker";

describe("N12 — D-N12-01: entrypoint do worker não dispara dentro da API", () => {
  it("aceita o entrypoint do worker (bundle e dev)", () => {
    expect(isWorkerEntrypoint("/home/hatch/apps/worker/dist/index.cjs")).toBe(true);
    expect(isWorkerEntrypoint("/home/hatch/apps/worker/dist/index.js")).toBe(true);
    expect(isWorkerEntrypoint("/home/hatch/apps/worker/src/index.ts")).toBe(true);
    expect(isWorkerEntrypoint("C:\\projeto\\apps\\worker\\dist\\index.cjs")).toBe(true);
  });

  it("rejeita o entrypoint da API (o bug: index.cjs casava os dois)", () => {
    expect(isWorkerEntrypoint("/home/hatch/apps/api/dist/index.cjs")).toBe(false);
    expect(isWorkerEntrypoint("/home/hatch/apps/api/src/index.ts")).toBe(false);
    expect(isWorkerEntrypoint("/home/hatch/apps/web/dist/index.cjs")).toBe(false);
  });

  it("rejeita argv de teste/outros processos e ausência de argv", () => {
    expect(isWorkerEntrypoint("/home/hatch/node_modules/vitest/dist/cli.js")).toBe(false);
    expect(isWorkerEntrypoint(undefined)).toBe(false);
    expect(isWorkerEntrypoint("")).toBe(false);
    // "worker" em outro segmento do caminho não basta
    expect(isWorkerEntrypoint("/home/hatch/worker-tools/index.cjs")).toBe(false);
  });
});
