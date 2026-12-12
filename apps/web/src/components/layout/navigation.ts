import { createElement, type ReactNode } from "react";
import {
  IconClock,
  IconCoins,
  IconCube,
  IconDashboard,
  IconDocument,
  IconMessage,
  IconPipeline,
  IconRadar,
  IconShield,
  IconSpark,
  IconTarget,
  IconUsers,
} from "../icons/Icons";

export type TabId =
  | "capture"
  | "dashboard"
  | "ai_providers"
  | "agents"
  | "leads"
  | "scout"
  | "pipeline"
  | "dossier"
  | "readiness"
  | "pilot_metrics"
  | "icp"
  | "communication"
  | "offers"
  | "missions"
  | "approvals"
  | "costs"
  | "catalog"
  | "timeline"
  | "office";

export type NavAccent = "cyan" | "pink" | "gold" | "iris";

export interface NavItemMeta {
  id: TabId;
  label: string;
  description: string;
  icon: (props: { size?: number }) => ReactNode;
}

export interface NavModuleGroup {
  id: string;
  code: string;
  title: string;
  accent: NavAccent;
  items: NavItemMeta[];
}

export const NAV_MODULES: NavModuleGroup[] = [
  {
    id: "hub",
    code: "HUB",
    title: "Hub Central",
    accent: "gold",
    items: [
      {
        id: "dashboard",
        label: "Cockpit Operacional",
        description: "Visão executiva, fluxo demo e estado dos agentes",
        icon: (p) => createElement(IconDashboard, p),
      },
      {
        id: "approvals",
        label: "Central de Aprovações",
        description: "Decisões humanas sobre o que os agentes propõem",
        icon: (p) => createElement(IconShield, p),
      },
      {
        id: "pilot_metrics",
        label: "Métricas Piloto",
        description: "Funil e qualidade do piloto supervisionado",
        icon: (p) => createElement(IconTarget, p),
      },
      {
        id: "readiness",
        label: "Prontidão Comercial",
        description: "O que já pode ir para abordagem e o que falta",
        icon: (p) => createElement(IconShield, p),
      },
    ],
  },
  {
    id: "prospeccao",
    code: "P01",
    title: "Prospecção & ICP",
    accent: "cyan",
    items: [
      {
        id: "scout",
        label: "Scout",
        description: "Descoberta e enriquecimento de empresas",
        icon: (p) => createElement(IconRadar, p),
      },
      {
        id: "icp",
        label: "ICP Dinâmico",
        description: "Perfil de cliente ideal e critérios de fit",
        icon: (p) => createElement(IconTarget, p),
      },
      {
        id: "leads",
        label: "Leads",
        description: "Base sintética de leads e status de triagem",
        icon: (p) => createElement(IconUsers, p),
      },
      {
        id: "dossier",
        label: "Ficha Consolidada",
        description: "Tudo sobre uma oportunidade em uma tela",
        icon: (p) => createElement(IconDocument, p),
      },
    ],
  },
  {
    id: "pipeline",
    code: "P02",
    title: "Pipeline & Oferta",
    accent: "pink",
    items: [
      {
        id: "pipeline",
        label: "Pipeline",
        description: "Gestão de oportunidades e estágios",
        icon: (p) => createElement(IconPipeline, p),
      },
      {
        id: "offers",
        label: "Oferta Comercial",
        description: "Ofertas e alegações com evidência",
        icon: (p) => createElement(IconDocument, p),
      },
      {
        id: "communication",
        label: "Comunicação",
        description: "Rascunhos de mensagens, sem envio real",
        icon: (p) => createElement(IconMessage, p),
      },
    ],
  },
  {
    id: "agentes",
    code: "P03",
    title: "Agentes & IA",
    accent: "iris",
    items: [
      {
        id: "agents",
        label: "Agentes ativos",
        description: "Equipe ativa e níveis de autonomia",
        icon: (p) => createElement(IconSpark, p),
      },
      {
        id: "missions",
        label: "Missões",
        description: "Execuções de cada agente e seus resultados",
        icon: (p) => createElement(IconTarget, p),
      },
      {
        id: "catalog",
        label: "Catálogo de personas",
        description: "Catálogo canônico das 29 personas",
        icon: (p) => createElement(IconUsers, p),
      },
      {
        id: "ai_providers",
        label: "Provedores IA",
        description: "Modelos locais e na nuvem, em ordem de prioridade",
        icon: (p) => createElement(IconSpark, p),
      },
      {
        id: "costs",
        label: "Custos IA",
        description: "Consumo e orçamento de tokens",
        icon: (p) => createElement(IconCoins, p),
      },
    ],
  },
  {
    id: "governanca",
    code: "P04",
    title: "Governança & 3D",
    accent: "cyan",
    items: [
      {
        id: "timeline",
        label: "Trilha auditável",
        description: "Eventos e decisões registrados, com quem agiu e o resultado",
        icon: (p) => createElement(IconClock, p),
      },
      {
        id: "office",
        label: "Escritório 3D",
        description: "Visualização espacial das estações dos agentes",
        icon: (p) => createElement(IconCube, p),
      },
      {
        id: "capture",
        label: "Portal & Captação",
        description: "Pré-visualização do portal público de captação",
        icon: (p) => createElement(IconDocument, p),
      },
    ],
  },
];

export function findNavContext(tab: TabId): { group: NavModuleGroup; item: NavItemMeta } {
  for (const group of NAV_MODULES) {
    const item = group.items.find((i) => i.id === tab);
    if (item) return { group, item };
  }
  const fallbackGroup = NAV_MODULES[0]!;
  return { group: fallbackGroup, item: fallbackGroup.items[0]! };
}
