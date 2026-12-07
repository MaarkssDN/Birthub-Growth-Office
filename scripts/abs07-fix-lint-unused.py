#!/usr/bin/env python3
"""ABS07-T05 (parte 1) — corrige os 32 no-unused-vars pela causa.

- Import morto (só a linha de import o referencia): removido.
- Arg de implementação exigido pela interface mas sem uso no corpo, e sem
  campo no contrato para registrá-lo (rejectItem: CommercialOfferItem não
  tem rejectedBy/rejectedReason — gap de contrato, fora desta tarefa):
  prefixo _ (convenção permitida pela própria regra ^_).
- app.ts `status as any`: cast para CommunicationDispatchStatus (tipo real).
- app.ts readiness `async (req)`: sem parâmetro.
Cada substituição é verificada (ocorrência única); desvio aborta.
"""
def apply(path, pairs):
    src = open(path, encoding="utf-8").read()
    for old, new in pairs:
        n = src.count(old)
        assert n == 1, f"{path}: {n}x (esperado 1): {old[:90]!r}"
        src = src.replace(old, new)
    open(path, "w", encoding="utf-8").write(src)
    print(f"{path}: {len(pairs)} correções")

apply("packages/ai/src/index.ts", [
    ('import { OllamaProvider } from "./providers/ollama";\n', ""),
    ('import { GroqProvider } from "./providers/groq";\n', ""),
    ('import { GeminiProvider } from "./providers/gemini";\n', ""),
    ('import { OpenRouterProvider } from "./providers/openrouter";\n', ""),
    ('import { CloudflareProvider } from "./providers/cloudflare";\n', ""),
    ('import { XaiProvider } from "./providers/xai";\n', ""),
    ('import { AiRouter, HOST_HARDWARE_INFO } from "./router";',
     'import { AiRouter } from "./router";'),
])

apply("packages/commercial/src/icp-engine.ts", [
    ("""import type {
  CommercialIcpProfile,
  IcpInclusionRule,
  IcpExclusionRule,
  IcpWeights,
} from "@bgo/contracts";""",
     """import type { CommercialIcpProfile } from "@bgo/contracts";"""),
])

apply("packages/commercial/src/icp-store.ts", [
    ("""import type {
  CommercialIcpProfile,
  CommercialIcpHistory,
  IcpInclusionRule,
  IcpExclusionRule,
  IcpWeights,
} from "@bgo/contracts";""",
     """import type { CommercialIcpProfile, CommercialIcpHistory } from "@bgo/contracts";"""),
])

apply("packages/commercial/src/communication-sandbox.ts", [
    ("""import type {
  Channel,
  CommercialDraft,
  CommunicationDispatch,
  CommunicationDispatchStatus,
} from "@bgo/contracts";""",
     """import type { Channel, CommunicationDispatch, CommunicationDispatchStatus } from "@bgo/contracts";"""),
])

apply("packages/commercial/src/offer-catalog.ts", [
    ("  async rejectItem(id: string, rejectedBy: string, reason: string): Promise<CommercialOfferItem | null> {",
     "  async rejectItem(id: string, _rejectedBy: string, _reason: string): Promise<CommercialOfferItem | null> {"),
])

apply("packages/db/src/onda12-stores.ts", [
    ('import { DEFAULT_COMMERCIAL_ICP_PROFILE } from "@bgo/commercial";\n', ""),
    ("  async rejectItem(id: string, rejectedBy: string, reason: string): Promise<CommercialOfferItem | null> {",
     "  async rejectItem(id: string, _rejectedBy: string, _reason: string): Promise<CommercialOfferItem | null> {"),
])

apply("apps/api/src/app.ts", [
    ("  type CommunicationDispatch,\n", "  type CommunicationDispatchStatus,\n"),
    ("  evaluateCompanyIcp,\n", ""),
    ("  CANONICAL_OFFER_ITEMS,\n", ""),
    ('...(q.status ? { status: q.status as any } : {}),',
     '...(q.status ? { status: q.status as CommunicationDispatchStatus } : {}),'),
    ('  app.get("/api/commercial/readiness", async (req) => {',
     '  app.get("/api/commercial/readiness", async () => {'),
])

apply("apps/web/src/App.tsx", [
    ('import { CaptureView, LoginView, CaptureModal, PublicPortalView } from "./views";',
     'import { CaptureModal, PublicPortalView } from "./views";'),
    ('const PUBLIC_TABS: Tab[] = ["capture"];\n', ""),
])

apply("apps/web/src/views.tsx", [
    ('import { useEffect, useRef, useState } from "react";',
     'import { useRef, useState } from "react";'),
])

apply("apps/web/src/onda13-views.tsx", [
    ("      const res = await api.reviewConsolidatedDossier(",
     "      await api.reviewConsolidatedDossier("),
])

apply("tests/unit/abs02-embeddings.test.ts", [
    ("  embedCompany,\n", ""),
])

apply("tests/unit/ai-router.test.ts", [
    ("  HOST_HARDWARE_INFO,\n", ""),
])

apply("tests/unit/consolidated-dossier.test.ts", [
    ("    const { store, companies, opportunities, icpStore, offerCatalog } = setup();",
     "    const { store, companies, opportunities } = setup();"),
])

print("OK — parte 1 aplicada.")
