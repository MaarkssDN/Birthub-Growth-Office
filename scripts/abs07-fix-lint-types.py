#!/usr/bin/env python3
"""ABS07-T05 (parte 5) — corrige os 4 erros de tipo revelados pela tipagem."""
def apply(path, pairs):
    src = open(path, encoding="utf-8").read()
    for old, new in pairs:
        n = src.count(old)
        assert n == 1, f"{path}: {n}x (esperado 1): {old[:90]!r}"
        src = src.replace(old, new)
    open(path, "w", encoding="utf-8").write(src)
    print(f"{path}: {len(pairs)} correções")

apply("apps/web/src/onda12-views.tsx", [
    # profiles[0] sem narrowing (noUncheckedIndexedAccess).
    ("""      setProfiles(listRes.profiles);
      setActiveProfile(activeRes);
      if (listRes.profiles[0] && !selectedProfile) {
        selectProfile(listRes.profiles[0]);
      }""",
     """      setProfiles(listRes.profiles);
      setActiveProfile(activeRes);
      const firstProfile = listRes.profiles[0];
      if (firstProfile && !selectedProfile) {
        selectProfile(firstProfile);
      }"""),
    # selectedProfile possivelmente null no título do modal.
    ('<h3 id="icp-new-modal-title">{isVersionMode ? `Criar Versão ${selectedProfile.version + 1} de ${selectedProfile.name}` : "Criar Novo Perfil de ICP"}</h3>',
     '<h3 id="icp-new-modal-title">{isVersionMode && selectedProfile ? `Criar Versão ${selectedProfile.version + 1} de ${selectedProfile.name}` : "Criar Novo Perfil de ICP"}</h3>'),
    # profiles[0]/[1] no botão Comparar.
    ("""              setCompareModal(true);
              if (profiles.length >= 2) {
                setCompProfileA(profiles[0].id);
                setCompProfileB(profiles[1].id);
              }""",
     """              setCompareModal(true);
              const firstProfile = profiles[0];
              const secondProfile = profiles[1];
              if (profiles.length >= 2 && firstProfile && secondProfile) {
                setCompProfileA(firstProfile.id);
                setCompProfileB(secondProfile.id);
              }"""),
    # drafts[0] sem narrowing.
    ("""      if (draftsRes.drafts[0] && !selectedDraft) {
        setSelectedDraft(draftsRes.drafts[0]);
      }""",
     """      const firstDraft = draftsRes.drafts[0];
      if (firstDraft && !selectedDraft) {
        setSelectedDraft(firstDraft);
      }"""),
    # opportunityId possivelmente undefined (exactOptionalPropertyTypes).
    ("""      const res = await api.dispatchCommunicationSandbox({
        draftId: selectedDraft.id,
        opportunityId: selectedDraft.opportunityId,
        channel: selectedDraft.channel,""",
     """      const res = await api.dispatchCommunicationSandbox({
        draftId: selectedDraft.id,
        ...(selectedDraft.opportunityId ? { opportunityId: selectedDraft.opportunityId } : {}),
        channel: selectedDraft.channel,"""),
])

apply("apps/web/src/onda14-views.tsx", [
    # Tipos canônicos no import (para os aliases ProviderItem/RegistryResponse).
    ('import type { AiInferenceLog } from "@bgo/contracts";',
     'import type { AiInferenceLog, AiProviderInfo, AiProviderRegistry } from "@bgo/contracts";'),
    # Os tipos locais eram aproximações mais estreitas que o contrato; usar
    # os tipos canônicos de @bgo/contracts (AiProviderInfo/Registry).
    ("""export interface ProviderItem {
  id: string;
  name: string;
  type: string;
  status: string;
  isLocal: boolean;
  costTier: string;
  model: string;
  availableModels: string[];
  priority: number;
  privacyTier: string;
  hardwareInfo?: {
    cpu: string;
    ramGb: number;
    gpu: string;
  };
}

export interface RegistryResponse {
  activeProviderId: string;
  providers: ProviderItem[];
  hardware: {
    cpu: string;
    ramGb: number;
    gpu: string;
  };
  routerPolicy: {
    maxExternalCostBrl: number;
    preferLocal: boolean;
    enforcePrivacySanitization: boolean;
    allowPaidTier: boolean;
  };
  updatedAt: string;
}""",
     """/**
 * ABS07-T05: os tipos locais eram aproximações mais estreitas que o
 * contrato (hardwareInfo sem campos opcionais) e divergiam de
 * GET /api/ai/providers. Usar os tipos canônicos de @bgo/contracts.
 */
export type ProviderItem = AiProviderInfo;
export type RegistryResponse = AiProviderRegistry;"""),
])

print("OK — parte 5 aplicada.")
