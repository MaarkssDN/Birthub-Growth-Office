import { NAV_MODULES, type TabId } from "./navigation";

// URL própria por aba, com hash (#/scout, #/pipeline/<oportunidade>) para funcionar em qualquer
// hospedagem estática sem regra de reescrita no servidor. Voltar e avançar do navegador
// trocam de aba; o link pode ser copiado e aberto direto na tela.

const TAB_IDS: ReadonlySet<string> = new Set(NAV_MODULES.flatMap((g) => g.items.map((i) => i.id)));

export interface TabRoute {
  tab: TabId;
  opportunityId: string | null;
}

export function parseTabHash(hash: string): TabRoute | null {
  const parts = hash.replace(/^#\/?/, "").split("/").filter(Boolean).map(decodeURIComponent);
  const id = parts[0];
  if (!id || !TAB_IDS.has(id)) return null;
  const tab = id as TabId;
  return { tab, opportunityId: tab === "pipeline" && parts[1] ? parts[1] : null };
}

export function formatTabHash(route: TabRoute): string {
  const extra = route.tab === "pipeline" && route.opportunityId ? `/${encodeURIComponent(route.opportunityId)}` : "";
  return `#/${route.tab}${extra}`;
}

export function readTabRoute(): TabRoute | null {
  if (typeof window === "undefined") return null;
  return parseTabHash(window.location.hash);
}

export function writeTabRoute(route: TabRoute, mode: "push" | "replace") {
  if (typeof window === "undefined") return;
  const next = formatTabHash(route);
  if (window.location.hash === next) return;
  const url = `${window.location.pathname}${window.location.search}${next}`;
  if (mode === "push") window.history.pushState(null, "", url);
  else window.history.replaceState(null, "", url);
}
