/**
 * RBAC granular — Onda 22 (ABSOLUTE ABS04).
 *
 * Papéis canônicos do código (pré-existentes): owner, operator, approver,
 * auditor. A Onda 22 nomeia os papéis como operator, reviewer, admin,
 * auditor — `admin` e `reviewer` são ALIASES, não papéis novos:
 * admin → owner, reviewer → approver. `normalizeRole` aceita ambos os
 * vocabulários; o que é persistido continua sendo o canônico.
 *
 * Regra central: auditor é READ-ONLY — `canMutate("auditor")` é false e a
 * API bloqueia TODA mutação (POST/PUT/PATCH/DELETE) de auditor num guarda
 * global (ver apps/api/src/app.ts), além das verificações por rota que já
 * existiam. Nenhuma rota de leitura é bloqueada para auditor.
 */

export const CANONICAL_ROLES = ["owner", "operator", "approver", "auditor"] as const;
export type CanonicalRole = (typeof CANONICAL_ROLES)[number];

/** Aliases da Onda 22 → papel canônico persistido. */
export const ROLE_ALIASES: Record<string, CanonicalRole> = {
  owner: "owner",
  admin: "owner",
  operator: "operator",
  approver: "approver",
  reviewer: "approver",
  auditor: "auditor",
};

/** Normaliza qualquer vocabulário (canônico ou alias) — null se desconhecido. */
export function normalizeRole(role: string | undefined | null): CanonicalRole | null {
  if (!role) return null;
  return ROLE_ALIASES[role.trim().toLowerCase()] ?? null;
}

export function isKnownRole(role: string | undefined | null): boolean {
  return normalizeRole(role) !== null;
}

/** Auditor é read-only: nenhuma mutação. Demais papéis podem mutar (dentro das regras por rota). */
export function canMutate(role: string | undefined | null): boolean {
  const r = normalizeRole(role);
  return r !== null && r !== "auditor";
}

export interface RolePermissions {
  /** Pode executar mutações (o guarda global de auditor é o piso; rotas podem restringir mais). */
  mutate: boolean;
  /** Pode decidir aprovações (owner/approver). */
  decideApprovals: boolean;
  /** Pode gerenciar config do workspace e retenção (owner). */
  manageWorkspace: boolean;
  /** Pode importar empresas / enfileirar missões (owner/operator). */
  operate: boolean;
  /** Pode exportar dados do titular e relatórios (todos exceto... todos podem ler; exportar é leitura). */
  exportData: boolean;
}

export const ROLE_PERMISSIONS: Record<CanonicalRole, RolePermissions> = {
  owner: { mutate: true, decideApprovals: true, manageWorkspace: true, operate: true, exportData: true },
  operator: { mutate: true, decideApprovals: false, manageWorkspace: false, operate: true, exportData: true },
  approver: { mutate: true, decideApprovals: true, manageWorkspace: false, operate: false, exportData: true },
  auditor: { mutate: false, decideApprovals: false, manageWorkspace: false, operate: false, exportData: true },
};

export function permissionsFor(role: string | undefined | null): RolePermissions | null {
  const r = normalizeRole(role);
  return r ? ROLE_PERMISSIONS[r] : null;
}

/** Papéis que podem decidir uma aprovação (owner/approver; aliases admin/reviewer incluídos). */
export function canDecideApproval(role: string | undefined | null): boolean {
  const r = normalizeRole(role);
  return r === "owner" || r === "approver";
}

/** Papéis que podem gerenciar o workspace (só owner/admin). */
export function canManageWorkspace(role: string | undefined | null): boolean {
  return normalizeRole(role) === "owner";
}

/** Métodos HTTP considerados mutação pelo guarda global da API. */
export const MUTATION_METHODS = ["POST", "PUT", "PATCH", "DELETE"] as const;

/**
 * Rotas de mutação que o auditor PODE chamar: só autenticação (login/logout).
 * Todo o resto (POST/PUT/PATCH/DELETE) é 403 para auditor.
 */
export const AUDITOR_ALLOWED_MUTATIONS = ["/api/auth/login", "/api/auth/logout"] as const;

export function isAuditorAllowedMutation(path: string): boolean {
  return (AUDITOR_ALLOWED_MUTATIONS as readonly string[]).includes(path);
}
