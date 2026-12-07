/**
 * Design tokens canônicos do BGO — fonte única de verdade (AURORA A01-T03/A05).
 * Paleta oficial BGO (doc mestre §9 + guia artístico Onda 05): neon translúcido
 * e Glassmorphism, cyan/magenta/gold/iris, Sora/Inter/mono, selo SIMULAÇÃO.
 *
 * CONVERGÊNCIA A05 (obrigatória): os valores de `colors` e `radius` DEVEM ser
 * idênticos aos de `:root` em `apps/web/src/styles.css` — a fonte que renderiza.
 * Travado por `tests/unit/aurora-design-system.test.ts` ("tokens == :root").
 * Correções A05: base/surface/texto alinhados ao CSS; `--text-dim` #8A9BB5
 * (WCAG AA 7.04:1 sobre a base; o valor anterior #64748B tinha 4.18:1);
 * gradiente do botão iris #7C3AED→#4F46E5 (texto branco 5.70:1 / 6.29:1).
 *
 * NOTA DE REPARO (2026-12-06, coordenador A01–A04): este arquivo foi
 * sobrescrito às 05:00 por uma versão com valores divergentes (textDim
 * #7E8FA8, surfaceCard #121623, radius.md 10px, sem borderSubtle), que
 * quebrava o teste da A05. Reconstruído aqui a partir do `:root` vigente
 * (valores A05) — ver `evidencias/aurora/a01/03-colisao-a05-a08.md`.
 * As chaves de tema claro da versão sobrescrita NÃO foram mantidas: o tema
 * claro não existe no CSS (decisão A05: dark-only por design); a proposta
 * fica registrada em `evidencias/aurora/a01/02-confronto-identidade.md`
 * aguardando decisão do Marcelo.
 *
 * Nenhum token do Conductor X: sem neon roxo, sem Devin/kill switch/B360.
 */
export const tokens = {
  colors: {
    // Acentos vivos (identidade).
    cyan: "#00D4FF",
    magenta: "#FF2D9B",
    gold: "#FFC107",
    iris: "#8B7DFF",
    // Tema escuro (padrão) — idênticos a :root em styles.css.
    base: "#08090E",
    surface: "#10131E",
    surfaceAlt: "#171B2A",
    surfaceCard: "rgba(18, 22, 35, 0.85)",
    borderSubtle: "rgba(255, 255, 255, 0.08)",
    text: "#CBD5E1",
    textMuted: "#94A3B8",
    textDim: "#8A9BB5",
    danger: "#FF4D6D",
    success: "#10B981",
    warning: "#FFC107",
    // Gradiente do botão iris (texto branco AA nas duas pontas).
    irisGradientStart: "#7C3AED",
    irisGradientEnd: "#4F46E5",
    // Texto do botão danger sobre o card (9.58:1).
    dangerTextOnCard: "#FFA3B5",
  },
  fonts: {
    heading: "'Sora', 'Inter', system-ui, sans-serif",
    body: "'Inter', system-ui, sans-serif",
    mono: "'IBM Plex Mono', 'JetBrains Mono', monospace",
  },
  fontFiles: {
    sora: "/fonts/sora-var.woff2",
    inter: "/fonts/inter-var.woff2",
    plexMono400: "/fonts/ibmplexmono-400.woff2",
    plexMono600: "/fonts/ibmplexmono-600.woff2",
  },
  radius: { sm: "6px", md: "12px", lg: "16px", xl: "22px", pill: "999px" },
  elevation: {
    card: "0 10px 32px -4px rgba(0, 0, 0, 0.55)",
    modal: "0 25px 80px rgba(0, 0, 0, 0.9), 0 0 50px rgba(0, 212, 255, 0.15)",
    button: "0 2px 10px rgba(0, 212, 255, 0.25)",
  },
  spacing: { xs: "4px", sm: "8px", md: "12px", lg: "16px", xl: "24px", xxl: "32px" },
  breakpoints: { mobile: 390, tablet: 768, desktop: 900, wide: 1400 },
  motion: {
    fast: "0.15s",
    base: "0.18s",
    slow: "0.22s",
    easing: "cubic-bezier(0.16, 1, 0.3, 1)",
  },
  focusRing: "0 0 0 3px rgba(0, 212, 255, 0.35)",
  simBadge: "SIMULAÇÃO",
} as const;

export type ThemeName = "dark" | "light";
export const THEME_STORAGE_KEY = "bgo-theme";

export type VisualState =
  | "idle" | "listening" | "processing" | "speaking" | "success" | "error"
  // NEXUS N09/O-02: run falhou por negação de política (guarda esperada,
  // ex.: channel.send negado no fluxo demo) — não é erro do agente.
  | "blocked";

export interface AgentVisual {
  state: VisualState;
  awaitingApproval: boolean;
  simulated: boolean;
  /** true quando o último run falhou por negação de política (O-02). */
  policyBlocked?: boolean;
}

/** Deriva estado visual de um run — nunca inventa atividade. */
export function deriveVisualState(
  runStatus: string | undefined,
  flags: { awaitingApproval?: boolean; simulated?: boolean; policyBlocked?: boolean } = {},
): AgentVisual {
  const map: Record<string, VisualState> = {
    draft: "idle",
    queued: "idle",
    running: "processing",
    waiting_input: "listening",
    awaiting_approval: "processing",
    completed: "success",
    failed: "error",
    cancelled: "idle",
  };
  // NEXUS N09/O-02: falha por negação de política vira "blocked", não "error".
  const state = runStatus === "failed" && flags.policyBlocked
    ? "blocked"
    : runStatus ? (map[runStatus] ?? "idle") : "idle";
  return {
    state,
    awaitingApproval: flags.awaitingApproval ?? false,
    simulated: flags.simulated ?? true,
    ...(flags.policyBlocked !== undefined ? { policyBlocked: flags.policyBlocked } : {}),
  };
}

/** Estados operacionais de provedor/persona com rótulo acessível (não só cor). */
export type ProviderVisualState = "assistido" | "configurado" | "desconectado" | "bloqueado";
export const PROVIDER_VISUAL_STATE: Record<ProviderVisualState, { label: string; icon: string; tone: string }> = {
  assistido: { label: "Assistido (mock)", icon: "◐", tone: "gold" },
  configurado: { label: "Configurado", icon: "●", tone: "green" },
  desconectado: { label: "Desconectado", icon: "○", tone: "dim" },
  bloqueado: { label: "Bloqueado", icon: "✕", tone: "red" },
};

/**
 * NEXUS N09-T07 — estado visual honesto do provedor a partir do status bruto
 * da API (nunca inventado):
 * - mock → assistido (mock determinístico, nunca inferência real);
 * - ready/credentialed → configurado;
 * - service_down/blocked_no_credential/service_ready_no_models/disabled → desconectado;
 * - blocked_unauthorized_expense/rate_limited/error → bloqueado.
 * xAI cai em bloqueado por padrão: custo pago sem gasto autorizado (política R$ 0).
 */
export function providerVisualStateForStatus(status: string, providerId: string): ProviderVisualState {
  if (providerId === "mock") return "assistido";
  switch (status) {
    case "ready":
    case "credentialed":
      return "configurado";
    case "blocked_unauthorized_expense":
    case "rate_limited":
    case "error":
      return "bloqueado";
    default:
      return "desconectado";
  }
}
