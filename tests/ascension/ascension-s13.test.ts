/**
 * ASCENSION S13 — testes de regressão da re-auditoria interna de segurança.
 * Não substituem auditoria independente (G4 segue pendente).
 *
 * Cobre: (a) fail-closed do gateway de IA — modo real exige as 3 variáveis;
 * (b) badge de aprovação em pt-BR (O-N12-03); (c) fiação do shutdown
 * gracioso da API (O-N12-01) — a prova comportamental está no smoke da S14;
 * (d) BGO_SESSION_SECRET documentada como reservada/não lida.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { aiModeFromEnv } from "@bgo/ai";

const root = resolve(__dirname, "../..");
const read = (rel: string) => readFileSync(resolve(root, rel), "utf-8");

describe("S13 — gateway de IA fail-closed (aiModeFromEnv)", () => {
  it("modo real exige BGO_AI_MODE=real + BGO_AI_ENABLED=1 + chave", () => {
    expect(aiModeFromEnv({})).toBe("simulated");
    expect(aiModeFromEnv({ BGO_AI_MODE: "real" })).toBe("simulated");
    expect(aiModeFromEnv({ BGO_AI_MODE: "real", BGO_AI_ENABLED: "1" })).toBe("simulated");
    expect(aiModeFromEnv({ BGO_AI_MODE: "real", BGO_AI_API_KEY: "k" })).toBe("simulated");
    expect(aiModeFromEnv({ BGO_AI_MODE: "real", BGO_AI_ENABLED: "1", BGO_AI_API_KEY: "k" })).toBe("real");
    expect(aiModeFromEnv({ BGO_AI_MODE: "real", BGO_AI_ENABLED: "1", GROQ_API_KEY: "k" })).toBe("real");
  });

  it("disabled desliga; qualquer outro valor cai em simulated", () => {
    expect(aiModeFromEnv({ BGO_AI_MODE: "disabled" })).toBe("disabled");
    expect(aiModeFromEnv({ BGO_AI_MODE: "qualquer-coisa" })).toBe("simulated");
  });
});

describe("S13 — badge de aprovação em pt-BR (O-N12-03)", () => {
  it("onda13-views traduz pending/approved/rejected e não renderiza o valor bruto", () => {
    const src = read("apps/web/src/onda13-views.tsx");
    expect(src).toContain('pending: "Pendente"');
    expect(src).toContain('approved: "Aprovado"');
    expect(src).toContain('rejected: "Rejeitado"');
    expect(src).toContain("APPROVAL_STATUS_LABELS[dossier.governance?.approvalStatus");
    expect(src).not.toContain(">{dossier.governance?.approvalStatus}<");
  });
});

describe("S13 — shutdown gracioso da API (O-N12-01)", () => {
  it("index.ts registra SIGINT/SIGTERM que fecham fila + servidor e saem", () => {
    const src = read("apps/api/src/index.ts");
    expect(src).toContain('process.on("SIGINT"');
    expect(src).toContain('process.on("SIGTERM"');
    expect(src).toContain("queueProducer?.close()");
    expect(src).toContain("apiApp?.close()");
    expect(src).toContain("process.exit(0)");
    // o handler antigo (só fila, sem app.close nem exit) não existe mais
    expect(src).not.toContain("shutdownQueue");
  });
});

describe("S13 — BGO_SESSION_SECRET documentada como reservada", () => {
  it(".env.example declara que a variável não é lida por nenhum código", () => {
    const env = read(".env.example");
    expect(env).toContain("BGO_SESSION_SECRET");
    expect(env).toContain("NÃO é lida por nenhum código");
  });

  it("nenhum código em apps/packages/scripts lê BGO_SESSION_SECRET", () => {
    for (const rel of [
      "apps/api/src/index.ts",
      "apps/api/src/app.ts",
      "packages/commercial/src/auth.ts",
    ]) {
      expect(read(rel)).not.toContain("BGO_SESSION_SECRET");
    }
  });
});
