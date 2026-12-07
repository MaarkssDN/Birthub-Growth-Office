#!/usr/bin/env python3
"""ABS07-T05 (parte 3) — tipa os `any` das views onda12/13/14."""
def apply(path, pairs):
    src = open(path, encoding="utf-8").read()
    for old, new in pairs:
        n = src.count(old)
        assert n == 1, f"{path}: {n}x (esperado 1): {old[:90]!r}"
        src = src.replace(old, new)
    open(path, "w", encoding="utf-8").write(src)
    print(f"{path}: {len(pairs)} correções")

apply("apps/web/src/onda12-views.tsx", [
    ('import React, { useState, useEffect } from "react";\nimport { useFocusTrap } from "./a11y";\nimport { api } from "./api";',
     'import React, { useState, useEffect } from "react";\nimport { useFocusTrap } from "./a11y";\nimport { api, type IcpComparison, type SandboxDispatchResult } from "./api";\nimport type {\n  CommercialDraft,\n  CommercialIcpHistory,\n  CommercialIcpProfile,\n  CommercialOfferItem,\n  CommunicationDispatch,\n  IcpExclusionRule,\n} from "@bgo/contracts";'),
    ("  const [profiles, setProfiles] = useState<any[]>([]);",
     "  const [profiles, setProfiles] = useState<CommercialIcpProfile[]>([]);"),
    ("  const [activeProfile, setActiveProfile] = useState<any>(null);",
     "  const [activeProfile, setActiveProfile] = useState<CommercialIcpProfile | null>(null);"),
    ("  const [selectedProfile, setSelectedProfile] = useState<any>(null);",
     "  const [selectedProfile, setSelectedProfile] = useState<CommercialIcpProfile | null>(null);"),
    ("  const [profileHistory, setProfileHistory] = useState<any[]>([]);",
     "  const [profileHistory, setProfileHistory] = useState<CommercialIcpHistory[]>([]);"),
    ("  const [compResult, setCompResult] = useState<any>(null);",
     "  const [compResult, setCompResult] = useState<IcpComparison | null>(null);"),
    ("  const selectProfile = async (p: any) => {",
     "  const selectProfile = async (p: CommercialIcpProfile) => {"),
    ("                {selectedProfile.exclusions?.map((exc: any) => (",
     "                {selectedProfile.exclusions?.map((exc: IcpExclusionRule) => ("),
    ("  const [drafts, setDrafts] = useState<any[]>([]);",
     "  const [drafts, setDrafts] = useState<CommercialDraft[]>([]);"),
    ("  const [dispatches, setDispatches] = useState<any[]>([]);",
     "  const [dispatches, setDispatches] = useState<CommunicationDispatch[]>([]);"),
    ("  const [selectedDraft, setSelectedDraft] = useState<any>(null);",
     "  const [selectedDraft, setSelectedDraft] = useState<CommercialDraft | null>(null);"),
    ("  const [simulationResult, setSimulationResult] = useState<any>(null);",
     "  const [simulationResult, setSimulationResult] = useState<SandboxDispatchResult | null>(null);"),
    ("  const [items, setItems] = useState<any[]>([]);",
     "  const [items, setItems] = useState<CommercialOfferItem[]>([]);"),
])

apply("apps/web/src/onda13-views.tsx", [
    ('import { api } from "./api";',
     'import { api } from "./api";\nimport type {\n  CommercialReadinessCategoryStatus,\n  CommercialReadinessItem,\n  CommercialReadinessReport,\n  ConsolidatedCommercialDossier,\n  PilotMetricsReport,\n} from "@bgo/contracts";\nimport type { OpportunityRecord } from "./api";'),
    ("  const [report, setReport] = useState<any>(null);",
     "  const [report, setReport] = useState<CommercialReadinessReport | null>(null);"),
    ("        {report.categories?.map((cat: any) => (",
     "        {report.categories?.map((cat: CommercialReadinessCategoryStatus) => ("),
    ("                {cat.items?.map((item: any) => (",
     "                {cat.items?.map((item: CommercialReadinessItem) => ("),
    ("  const [opportunities, setOpportunities] = useState<any[]>([]);",
     "  const [opportunities, setOpportunities] = useState<OpportunityRecord[]>([]);"),
    ("  const [dossier, setDossier] = useState<any>(null);",
     "  const [dossier, setDossier] = useState<ConsolidatedCommercialDossier | null>(null);"),
    ("  const [metrics, setMetrics] = useState<any>(null);",
     "  const [metrics, setMetrics] = useState<PilotMetricsReport | null>(null);"),
    ("            {Object.entries(metrics.stageConversion || {}).map(([stage, count]: [string, any]) => (",
     "            {Object.entries(metrics.stageConversion || {}).map(([stage, count]: [string, number]) => ("),
    # `o.title` não existe no shape da oportunidade (nem no servidor nem
    # no OpportunityRecord): o fallback era código morto; removido.
    ("                  {o.company?.razaoSocial ?? o.title ?? o.id} [{o.stage}]",
     "                  {o.company?.razaoSocial ?? o.id} [{o.stage}]"),
])

print("OK — views onda12/13 tipadas.")
