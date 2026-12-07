/**
 * NEXUS N09-T06 — preferências do operador persistidas em localStorage.
 *
 * Escopo deliberadamente pequeno e honesto: só preferências de UI local
 * (filtros de telas). Nada de dados de negócio, nada de credencial.
 * Chave versionada (`bgo-prefs-v1`) para invalidar formatos antigos.
 * Tema claro NÃO entra aqui: o app é dark-only por decisão da AURORA A05
 * e o tema claro aguarda decisão do Marcelo (ver checkpoint-aurora §5);
 * `THEME_STORAGE_KEY` (`bgo-theme`, em @bgo/ui) segue reservado.
 */

export interface BgoPrefs {
  /** Filtros da Central de Aprovações. */
  approvalsStatus: string;
  approvalsAction: string;
  /** Filtro do Catálogo 29. */
  catalogFilter: string;
}

const KEY = "bgo-prefs-v1";

export const DEFAULT_PREFS: BgoPrefs = {
  approvalsStatus: "pending",
  approvalsAction: "",
  catalogFilter: "all",
};

export function loadPrefs(): BgoPrefs {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw) as Partial<BgoPrefs>;
    return {
      approvalsStatus: typeof parsed.approvalsStatus === "string" ? parsed.approvalsStatus : DEFAULT_PREFS.approvalsStatus,
      approvalsAction: typeof parsed.approvalsAction === "string" ? parsed.approvalsAction : DEFAULT_PREFS.approvalsAction,
      catalogFilter: typeof parsed.catalogFilter === "string" ? parsed.catalogFilter : DEFAULT_PREFS.catalogFilter,
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function savePrefs(p: BgoPrefs): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    // armazenamento indisponível (modo privado etc.) — preferência vira só sessão
  }
}
