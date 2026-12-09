/** Design tokens — paleta oficial BirthHub 360° / BGO 2026. */
export const tokens = {
  colors: {
    cyan: "#00D4FF",
    magenta: "#FF2D9B",
    gold: "#FFC107",
    iris: "#8B7DFF",
    blue: "#3B82F6",
    base: "#0D0D0D",
    surface: "#14141A",
    surfaceAlt: "#1C1C24",
    text: "#F8F9FF",
    textDim: "#9EADC8",
    danger: "#EF4444",
    success: "#22C55E",
    warning: "#FFC107",
    light: {
      base: "#F4F7FB",
      surface: "#FFFFFF",
      surfaceAlt: "#EDF2F7",
      text: "#0F172A",
      textDim: "#475569",
      cyan: "#0284C7",
      magenta: "#D91B7C",
      gold: "#D97706",
      iris: "#7C3AED",
      success: "#16A34A",
      danger: "#DC2626",
    },
  },
  fonts: {
    heading: "'Sora', 'Inter', system-ui, sans-serif",
    body: "'Inter', system-ui, -apple-system, sans-serif",
    mono: "'IBM Plex Mono', ui-monospace, monospace",
  },
  gradients: {
    brand: "linear-gradient(135deg, #00D4FF 0%, #FF2D9B 50%, #FFC107 100%)",
    cta: "linear-gradient(135deg, #FF2D9B 0%, #00D4FF 100%)",
    orbit: "conic-gradient(from 0deg, #FFC107, #FF2D9B, #00D4FF, #FFC107)",
  },
  radius: {
    sm: "6px",
    md: "10px",
    control: "12px",
    card: "16px",
    modal: "20px",
    pill: "9999px",
    lg: "16px",
  },
  simBadge: "SIMULAÇÃO",
} as const;

export type VisualState =
  | "idle"
  | "listening"
  | "processing"
  | "speaking"
  | "success"
  | "error";

export interface AgentVisual {
  state: VisualState;
  awaitingApproval: boolean;
  simulated: boolean;
}

/** Deriva estado visual de um run — nunca inventa atividade. */
export function deriveVisualState(
  runStatus: string | undefined,
  flags: { awaitingApproval?: boolean; simulated?: boolean } = {},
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
  return {
    state: runStatus ? (map[runStatus] ?? "idle") : "idle",
    awaitingApproval: flags.awaitingApproval ?? false,
    simulated: flags.simulated ?? true,
  };
}
