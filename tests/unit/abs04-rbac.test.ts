import { describe, expect, it } from "vitest";
import {
  CANONICAL_ROLES,
  canDecideApproval,
  canManageWorkspace,
  canMutate,
  isAuditorAllowedMutation,
  isKnownRole,
  normalizeRole,
  permissionsFor,
  ROLE_PERMISSIONS,
} from "@bgo/commercial";

/** ABS04-T04 — RBAC granular (Onda 22): aliases, read-only do auditor, matriz. */

describe("ABS04 — RBAC (Onda 22)", () => {
  it("aliases da Onda 22: admin → owner, reviewer → approver", () => {
    expect(normalizeRole("admin")).toBe("owner");
    expect(normalizeRole("reviewer")).toBe("approver");
    expect(normalizeRole("owner")).toBe("owner");
    expect(normalizeRole("operator")).toBe("operator");
    expect(normalizeRole("approver")).toBe("approver");
    expect(normalizeRole("auditor")).toBe("auditor");
    expect(normalizeRole("ADMIN")).toBe("owner");
    expect(normalizeRole("superuser")).toBeNull();
    expect(normalizeRole(undefined)).toBeNull();
    expect(isKnownRole("reviewer")).toBe(true);
    expect(isKnownRole("root")).toBe(false);
  });

  it("auditor é read-only: canMutate false; demais papéis true", () => {
    for (const role of CANONICAL_ROLES) {
      expect(canMutate(role)).toBe(role !== "auditor");
    }
    expect(canMutate("admin")).toBe(true);
    expect(canMutate("reviewer")).toBe(true);
    expect(canMutate("auditor")).toBe(false);
    expect(canMutate("desconhecido")).toBe(false);
    expect(ROLE_PERMISSIONS.auditor.mutate).toBe(false);
    expect(ROLE_PERMISSIONS.auditor.exportData).toBe(true);
  });

  it("matriz de permissões por papel", () => {
    expect(permissionsFor("owner")).toMatchObject({ decideApprovals: true, manageWorkspace: true, operate: true });
    expect(permissionsFor("admin")).toMatchObject({ decideApprovals: true, manageWorkspace: true });
    expect(permissionsFor("operator")).toMatchObject({ decideApprovals: false, manageWorkspace: false, operate: true });
    expect(permissionsFor("approver")).toMatchObject({ decideApprovals: true, operate: false });
    expect(permissionsFor("reviewer")).toMatchObject({ decideApprovals: true, operate: false });
    expect(permissionsFor("auditor")).toMatchObject({ decideApprovals: false, manageWorkspace: false, operate: false });
    expect(permissionsFor("ninguem")).toBeNull();
  });

  it("decidir aprovação: owner/admin e approver/reviewer; gerenciar workspace: só owner/admin", () => {
    expect(canDecideApproval("owner")).toBe(true);
    expect(canDecideApproval("admin")).toBe(true);
    expect(canDecideApproval("approver")).toBe(true);
    expect(canDecideApproval("reviewer")).toBe(true);
    expect(canDecideApproval("operator")).toBe(false);
    expect(canDecideApproval("auditor")).toBe(false);
    expect(canManageWorkspace("owner")).toBe(true);
    expect(canManageWorkspace("admin")).toBe(true);
    expect(canManageWorkspace("approver")).toBe(false);
    expect(canManageWorkspace("reviewer")).toBe(false);
    expect(canManageWorkspace("operator")).toBe(false);
    expect(canManageWorkspace("auditor")).toBe(false);
  });

  it("auditor só pode mutar login/logout", () => {
    expect(isAuditorAllowedMutation("/api/auth/login")).toBe(true);
    expect(isAuditorAllowedMutation("/api/auth/logout")).toBe(true);
    expect(isAuditorAllowedMutation("/api/leads")).toBe(false);
    expect(isAuditorAllowedMutation("/api/workspace/config")).toBe(false);
    expect(isAuditorAllowedMutation("/api/analytics/export")).toBe(false);
  });
});
