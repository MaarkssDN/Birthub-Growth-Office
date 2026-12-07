/**
 * Onda 24 (ABS05-T02) — Biblioteca de conteúdo e claims.
 *
 * Beacon nunca improvisa claim: o rascunho é montado a partir de um template
 * APROVADO + dados do dossiê, e cada claim referenciada precisa estar
 * `approved`. Claim não aprovada bloqueia a peça correspondente.
 *
 * Workflow: draft → review → approved | rejected. Versões são IMUTÁVEIS:
 * editar cria uma nova versão; as anteriores ficam preservadas para
 * auditoria e diff. Toda peça rastreia claims e template usados.
 */

import { randomUUID } from "node:crypto";

export type ClaimWorkflowStatus = "draft" | "review" | "approved" | "rejected";
/** Status do contrato (approved|pending|rejected) — draft/review mapeiam para pending. */
export type ClaimContractStatus = "approved" | "pending" | "rejected";

export function workflowToContractStatus(s: ClaimWorkflowStatus): ClaimContractStatus {
  return s === "approved" ? "approved" : s === "rejected" ? "rejected" : "pending";
}

export interface LibraryClaim {
  id: string;
  workspaceId: string;
  /** Id estável da claim; cada edição gera nova versão com o mesmo claimKey. */
  claimKey: string;
  version: number;
  text: string;
  category: string;
  evidenceUrl?: string;
  status: ClaimWorkflowStatus;
  createdBy: string;
  approvedBy?: string;
  rejectedBy?: string;
  rejectionReason?: string;
  createdAt: string;
  updatedAt: string;
  /** Versões anteriores (imutáveis), da mais antiga à mais recente antes desta. */
  history: Omit<LibraryClaim, "history">[];
}

export type TemplateChannel = "email" | "whatsapp" | "phone";
export type TemplateStatus = "draft" | "review" | "approved" | "rejected";

export interface OutreachTemplate {
  id: string;
  workspaceId: string;
  templateKey: string;
  version: number;
  personaId: string;
  offerId: string;
  channel: TemplateChannel;
  subject?: string;
  /** Corpo com placeholders {{campo}} resolvidos a partir do dossiê. */
  body: string;
  /** claimKeys referenciadas pelo corpo (ex.: {{claim:claim-name}}). */
  claimKeys: string[];
  status: TemplateStatus;
  createdBy: string;
  approvedBy?: string;
  createdAt: string;
  updatedAt: string;
  history: Omit<OutreachTemplate, "history">[];
}

export interface BeaconDraft {
  id: string;
  workspaceId: string;
  opportunityId: string;
  templateKey: string;
  templateVersion: number;
  channel: TemplateChannel;
  subject?: string;
  body: string;
  /** Claims efetivamente usadas (todas approved no momento da montagem). */
  claimKeys: string[];
  claimVersions: Record<string, number>;
  dossierFields: string[];
  createdBy: string;
  createdAt: string;
}

const TRANSITIONS: Record<ClaimWorkflowStatus, ClaimWorkflowStatus[]> = {
  draft: ["review", "rejected"],
  review: ["approved", "rejected", "draft"],
  approved: [],
  rejected: ["draft"],
};

export function canTransitionClaim(from: ClaimWorkflowStatus, to: ClaimWorkflowStatus): boolean {
  return (TRANSITIONS[from] ?? []).includes(to);
}

function snapshotClaim(c: LibraryClaim): Omit<LibraryClaim, "history"> {
  const { history: _h, ...rest } = c;
  return rest;
}

function snapshotTemplate(t: OutreachTemplate): Omit<OutreachTemplate, "history"> {
  const { history: _h, ...rest } = t;
  return rest;
}

export interface ClaimsLibraryStorePort {
  listClaims(workspaceId: string): Promise<LibraryClaim[]>;
  getClaim(workspaceId: string, claimKey: string): Promise<LibraryClaim | null>;
  saveClaim(claim: LibraryClaim): Promise<void>;
  listTemplates(workspaceId: string): Promise<OutreachTemplate[]>;
  getTemplate(workspaceId: string, templateKey: string): Promise<OutreachTemplate | null>;
  saveTemplate(t: OutreachTemplate): Promise<void>;
}

export class MemoryClaimsLibraryStore implements ClaimsLibraryStorePort {
  private claims: LibraryClaim[] = [];
  private templates: OutreachTemplate[] = [];

  async listClaims(workspaceId: string): Promise<LibraryClaim[]> {
    return this.claims.filter((c) => c.workspaceId === workspaceId);
  }
  async getClaim(workspaceId: string, claimKey: string): Promise<LibraryClaim | null> {
    return this.claims.find((c) => c.workspaceId === workspaceId && c.claimKey === claimKey) ?? null;
  }
  async saveClaim(claim: LibraryClaim): Promise<void> {
    const i = this.claims.findIndex((c) => c.workspaceId === claim.workspaceId && c.claimKey === claim.claimKey);
    if (i >= 0) this.claims[i] = claim;
    else this.claims.push(claim);
  }
  async listTemplates(workspaceId: string): Promise<OutreachTemplate[]> {
    return this.templates.filter((t) => t.workspaceId === workspaceId);
  }
  async getTemplate(workspaceId: string, templateKey: string): Promise<OutreachTemplate | null> {
    return this.templates.find((t) => t.workspaceId === workspaceId && t.templateKey === templateKey) ?? null;
  }
  async saveTemplate(t: OutreachTemplate): Promise<void> {
    const i = this.templates.findIndex((x) => x.workspaceId === t.workspaceId && x.templateKey === t.templateKey);
    if (i >= 0) this.templates[i] = t;
    else this.templates.push(t);
  }
}

export class ClaimsLibrary {
  constructor(private store: ClaimsLibraryStorePort) {}

  listClaims(workspaceId: string): Promise<LibraryClaim[]> {
    return this.store.listClaims(workspaceId);
  }

  listTemplates(workspaceId: string): Promise<OutreachTemplate[]> {
    return this.store.listTemplates(workspaceId);
  }

  getTemplate(workspaceId: string, templateKey: string): Promise<OutreachTemplate | null> {
    return this.store.getTemplate(workspaceId, templateKey);
  }

  async createClaim(input: {
    workspaceId: string;
    claimKey: string;
    text: string;
    category: string;
    evidenceUrl?: string;
    createdBy: string;
  }): Promise<LibraryClaim> {
    const existing = await this.store.getClaim(input.workspaceId, input.claimKey);
    if (existing) throw new Error(`claim ${input.claimKey} já existe (use updateClaim para nova versão)`);
    const now = new Date().toISOString();
    const claim: LibraryClaim = {
      id: `claim_${randomUUID()}`,
      workspaceId: input.workspaceId,
      claimKey: input.claimKey,
      version: 1,
      text: input.text,
      category: input.category,
      ...(input.evidenceUrl ? { evidenceUrl: input.evidenceUrl } : {}),
      status: "draft",
      createdBy: input.createdBy,
      createdAt: now,
      updatedAt: now,
      history: [],
    };
    await this.store.saveClaim(claim);
    return claim;
  }

  /** Edição = nova versão imutável; a anterior vai para history. */
  async updateClaim(input: {
    workspaceId: string;
    claimKey: string;
    text: string;
    updatedBy: string;
    evidenceUrl?: string;
  }): Promise<LibraryClaim> {
    const current = await this.store.getClaim(input.workspaceId, input.claimKey);
    if (!current) throw new Error(`claim ${input.claimKey} não encontrada`);
    if (current.status === "approved") {
      throw new Error(`claim approved é imutável — crie nova versão via updateClaim apenas a partir de draft/review/rejected`);
    }
    const now = new Date().toISOString();
    const { approvedBy: _a, rejectedBy: _r, rejectionReason: _rr, ...rest } = current;
    void _a;
    void _r;
    void _rr;
    const next: LibraryClaim = {
      ...rest,
      version: current.version + 1,
      text: input.text,
      ...(input.evidenceUrl !== undefined ? { evidenceUrl: input.evidenceUrl } : {}),
      status: "draft",
      updatedAt: now,
      history: [...current.history, snapshotClaim(current)],
    };
    await this.store.saveClaim(next);
    return next;
  }

  async transitionClaim(input: {
    workspaceId: string;
    claimKey: string;
    to: ClaimWorkflowStatus;
    actor: string;
    reason?: string;
  }): Promise<LibraryClaim> {
    const current = await this.store.getClaim(input.workspaceId, input.claimKey);
    if (!current) throw new Error(`claim ${input.claimKey} não encontrada`);
    if (!canTransitionClaim(current.status, input.to)) {
      throw new Error(`transição inválida: ${current.status} → ${input.to}`);
    }
    const now = new Date().toISOString();
    const next: LibraryClaim = {
      ...current,
      status: input.to,
      ...(input.to === "approved" ? { approvedBy: input.actor } : {}),
      ...(input.to === "rejected"
        ? { rejectedBy: input.actor, ...(input.reason ? { rejectionReason: input.reason } : {}) }
        : {}),
      updatedAt: now,
    };
    await this.store.saveClaim(next);
    return next;
  }

  async createTemplate(input: {
    workspaceId: string;
    templateKey: string;
    personaId: string;
    offerId: string;
    channel: TemplateChannel;
    subject?: string;
    body: string;
    claimKeys: string[];
    createdBy: string;
  }): Promise<OutreachTemplate> {
    const existing = await this.store.getTemplate(input.workspaceId, input.templateKey);
    if (existing) throw new Error(`template ${input.templateKey} já existe`);
    const now = new Date().toISOString();
    const t: OutreachTemplate = {
      id: `tpl_${randomUUID()}`,
      workspaceId: input.workspaceId,
      templateKey: input.templateKey,
      version: 1,
      personaId: input.personaId,
      offerId: input.offerId,
      channel: input.channel,
      ...(input.subject ? { subject: input.subject } : {}),
      body: input.body,
      claimKeys: [...input.claimKeys],
      status: "draft",
      createdBy: input.createdBy,
      createdAt: now,
      updatedAt: now,
      history: [],
    };
    await this.store.saveTemplate(t);
    return t;
  }

  async updateTemplate(input: {
    workspaceId: string;
    templateKey: string;
    body: string;
    claimKeys: string[];
    subject?: string;
  }): Promise<OutreachTemplate> {
    const current = await this.store.getTemplate(input.workspaceId, input.templateKey);
    if (!current) throw new Error(`template ${input.templateKey} não encontrado`);
    if (current.status === "approved") {
      throw new Error(`template approved é imutável — rejeite/volte para draft antes de editar`);
    }
    const now = new Date().toISOString();
    const { approvedBy: _a2, ...restT } = current;
    void _a2;
    const next: OutreachTemplate = {
      ...restT,
      version: current.version + 1,
      body: input.body,
      claimKeys: [...input.claimKeys],
      ...(input.subject !== undefined ? { subject: input.subject } : {}),
      status: "draft",
      updatedAt: now,
      history: [...current.history, snapshotTemplate(current)],
    };
    await this.store.saveTemplate(next);
    return next;
  }

  async transitionTemplate(input: {
    workspaceId: string;
    templateKey: string;
    to: TemplateStatus;
    actor: string;
  }): Promise<OutreachTemplate> {
    const current = await this.store.getTemplate(input.workspaceId, input.templateKey);
    if (!current) throw new Error(`template ${input.templateKey} não encontrado`);
    const allowed: Record<TemplateStatus, TemplateStatus[]> = {
      draft: ["review", "rejected"],
      review: ["approved", "rejected", "draft"],
      approved: [],
      rejected: ["draft"],
    };
    if (!allowed[current.status].includes(input.to)) {
      throw new Error(`transição inválida de template: ${current.status} → ${input.to}`);
    }
    if (input.to === "approved") {
      // Gate: template só aprova se TODAS as claims referenciadas estão approved.
      for (const key of current.claimKeys) {
        const claim = await this.store.getClaim(input.workspaceId, key);
        if (!claim || claim.status !== "approved") {
          throw new Error(`template bloqueado: claim ${key} não está approved (status atual: ${claim?.status ?? "inexistente"})`);
        }
      }
    }
    const now = new Date().toISOString();
    const next: OutreachTemplate = {
      ...current,
      status: input.to,
      ...(input.to === "approved" ? { approvedBy: input.actor } : {}),
      updatedAt: now,
    };
    await this.store.saveTemplate(next);
    return next;
  }

  /**
   * Beacon gera rascunho = template APROVADO + dados do dossiê.
   * Bloqueia quando: template não aprovado, claim referenciada não aprovada,
   * ou placeholder do dossiê sem valor. Nunca usa claim PENDENTE_DE_VALIDACAO.
   */
  async buildBeaconDraft(input: {
    workspaceId: string;
    opportunityId: string;
    templateKey: string;
    dossier: Record<string, string>;
    createdBy: string;
  }): Promise<BeaconDraft> {
    const template = await this.store.getTemplate(input.workspaceId, input.templateKey);
    if (!template) throw new Error(`template ${input.templateKey} não encontrado`);
    if (template.status !== "approved") {
      throw new Error(`peça bloqueada: template ${input.templateKey} não está approved (status: ${template.status})`);
    }
    const claimVersions: Record<string, number> = {};
    for (const key of template.claimKeys) {
      const claim = await this.store.getClaim(input.workspaceId, key);
      if (!claim || claim.status !== "approved") {
        throw new Error(`peça bloqueada: claim ${key} não está approved (status atual: ${claim?.status ?? "inexistente"})`);
      }
      claimVersions[key] = claim.version;
    }
    const render = (text: string): { rendered: string; fields: string[] } => {
      const fields: string[] = [];
      const rendered = text.replace(/\{\{\s*([a-zA-Z0-9_.:-]+)\s*\}\}/g, (_m, name: string) => {
        if (name.startsWith("claim:")) {
          const key = name.slice("claim:".length);
          const claim = template.claimKeys.includes(key);
          if (!claim) throw new Error(`placeholder {{${name}}} referencia claim fora do template`);
          fields.push(name);
          return `[claim:${key}]`;
        }
        const value = input.dossier[name];
        if (value === undefined) throw new Error(`peça bloqueada: campo do dossiê sem valor: ${name}`);
        fields.push(name);
        return value;
      });
      return { rendered, fields };
    };
    const body = render(template.body);
    const subject = template.subject ? render(template.subject).rendered : undefined;
    return {
      id: `draft_${randomUUID()}`,
      workspaceId: input.workspaceId,
      opportunityId: input.opportunityId,
      templateKey: template.templateKey,
      templateVersion: template.version,
      channel: template.channel,
      ...(subject ? { subject } : {}),
      body: body.rendered,
      claimKeys: [...template.claimKeys],
      claimVersions,
      dossierFields: [...new Set(body.fields)],
      createdBy: input.createdBy,
      createdAt: new Date().toISOString(),
    };
  }
}

/** Diff simples linha a linha entre duas versões de template (para a UI). */
export function diffTemplateVersions(
  oldBody: string,
  newBody: string,
): { removed: string[]; added: string[]; unchanged: string[] } {
  const oldLines = oldBody.split("\n");
  const newLines = newBody.split("\n");
  const oldSet = new Set(oldLines);
  const newSet = new Set(newLines);
  return {
    removed: oldLines.filter((l) => !newSet.has(l)),
    added: newLines.filter((l) => !oldSet.has(l)),
    unchanged: oldLines.filter((l) => newSet.has(l)),
  };
}
