import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useAsync, useDebouncedValue } from "./hooks";
import { api, setAuthToken, type Approval, type AuditItem, type CatalogAgent, type EventItem, type SessionUser } from "./api";
import { PublicPortalView, CaptureModal } from "./views";
import { CostsView, PipelineView, ScoutView } from "./scout";
import { CommunicationView, IcpView, OfferCatalogView } from "./onda12-views";
import { ReadinessView, ConsolidatedDossierView, PilotMetricsView } from "./onda13-views";
import { AiProvidersView } from "./onda14-views";
import { ThemeProvider } from "./contexts/ThemeContext";
import { Sidebar } from "./components/layout/Sidebar";
import { AppTopbar } from "./components/layout/AppTopbar";
import { CommandPalette } from "./components/layout/CommandPalette";
import { findNavContext, type TabId } from "./components/layout/navigation";
import { readTabRoute, writeTabRoute } from "./components/layout/tabRoute";
import { KpiCard } from "./components/ui/KpiCard";
import {
  EmptyState,
  LoadingState,
  OperationalStateContainer,
} from "./components/feedback/OperationalState";
import { IconPipeline, IconRadar, IconShield, IconUsers } from "./components/icons/Icons";
import { SimulationBadge } from "./components/ui/StateBadge";

// Code-split: o escritório 3D (three.js) só carrega ao abrir a aba
const OfficeView = lazy(() => import("./office/OfficeView").then((m) => ({ default: m.OfficeView })));

type Tab = TabId;

const STATE_LABEL: Record<string, string> = {
  idle: "ocioso",
  listening: "escutando",
  processing: "processando",
  speaking: "falando",
  success: "sucesso",
  error: "erro",
};

const STATUS_BADGE: Record<string, string> = {
  new: "cyan",
  triage: "iris",
  qualified: "green",
  nurture: "gold",
  meeting_requested: "cyan",
  proposal: "magenta",
  won: "green",
  lost: "dim",
  suppressed: "red",
  draft: "dim",
  queued: "cyan",
  running: "gold",
  waiting_input: "iris",
  awaiting_approval: "magenta",
  completed: "green",
  failed: "red",
  cancelled: "dim",
  pending: "gold",
  approved: "green",
  rejected: "red",
  expired: "dim",
};

const APPROVAL_ACTION_LABEL: Record<string, string> = {
  "company.promote_opportunity": "Promoção Empresa → Oportunidade",
  "opportunity.sensitive_change": "Alteração Comercial Sensível",
  "draft.approve_review": "Aprovação de Rascunho Outbound",
  "channel.send": "Aprovação de Rascunho / Canal",
  "external.activity_request": "Criação de Atividade Externa",
  "opportunity.priority_override": "Exceção de Prioridade Comercial",
  "budget.limit_override": "Exceção de Limite de Orçamento IA",
  "opportunity.outreach_review": "Revisão de Abordagem Comercial",
  "draft.review": "Revisão de Rascunho",
  "offer.approve": "Aprovação de Item da Oferta",
  "icp.activate": "Ativação de Perfil de Cliente Ideal",
  "dossier.approve_preparation": "Homologação da Ficha Consolidada",
  "commercial.outreach_dispatch": "Envio de Abordagem Comercial",
};

function Badge({ status }: { status: string }) {
  return <span className={`badge ${STATUS_BADGE[status] ?? "dim"}`}>{status}</span>;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="card bh-platform-card" style={{ marginBottom: 16 }}>
      <h2>{title}</h2>
      {children}
    </section>
  );
}

function Dashboard({ onRunDemo, running }: { onRunDemo: () => void; running: boolean }) {
  const agents = useAsync(() => api.agents());
  const approvals = useAsync(() => api.approvals("pending"));
  const missions = useAsync(() => api.missions());
  const status = useAsync(() => api.demoStatus());
  const catalog = useAsync(() => api.catalog());
  const registeredAgents = catalog.data ? catalog.data.agents.length : undefined;
  const activeAgents = catalog.data ? catalog.data.agents.filter((a) => a.active).length : undefined;

  return (
    <div>
      <div className="grid cols-4" style={{ marginBottom: 16 }}>
        <KpiCard
          label="Empresas Scout"
          value={status.data?.companies}
          isEmpty={!status.data}
          meta="Base sintética local"
          accent="cyan"
          icon={<IconRadar size={16} />}
        />
        <KpiCard
          label="Oportunidades Pipeline"
          value={status.data?.opportunities}
          isEmpty={!status.data}
          meta="Estágios comerciais"
          accent="pink"
          icon={<IconPipeline size={16} />}
        />
        <KpiCard
          label="Aprovações pendentes"
          value={approvals.data?.length}
          isEmpty={!approvals.data}
          meta="Esperando decisão humana"
          accent="gold"
          icon={<IconShield size={16} />}
        />
        <KpiCard
          label="Agentes ativos agora"
          value={activeAgents}
          isEmpty={activeAgents === undefined}
          meta={registeredAgents !== undefined ? `de ${registeredAgents} cadastrados no catálogo` : "Catálogo indisponível"}
          accent="iris"
          icon={<IconUsers size={16} />}
        />
      </div>
      <Section title="Fluxo demonstrativo (SIMULAÇÃO)">
        <p className="muted">
          Executa o pipeline sintético completo: lead → triagem Meridian → missão Aegis →
          distribuição Relay → dossiê Scout → qualificação → rascunho Beacon → lembrete Pledge →
          aprovação humana pendente. <strong>Nenhum envio externo é realizado.</strong>
        </p>
        <button className="btn cta-neon" onClick={onRunDemo} disabled={running}>
          {running ? "Executando…" : "▶ Rodar fluxo demo"}
        </button>
        {status.data && (
          <p className="muted" style={{ marginTop: 12 }}>
            Estado: <span className="mono">{status.data.companies ?? 0}</span> empresas ·{" "}
            <span className="mono">{status.data.opportunities ?? 0}</span> oportunidades ·{" "}
            <span className="mono">{status.data.leads}</span> leads ·{" "}
            <span className="mono">{status.data.missions}</span> missões ·{" "}
            <span className="mono">{status.data.pendingApprovals}</span> aprovações pendentes · modo{" "}
            <span className="badge gold">SIMULAÇÃO</span>
          </p>
        )}
      </Section>
      <div className="grid cols-2">
        <Section title="Agentes — estado atual">
          <OperationalStateContainer
            loading={agents.loading}
            error={agents.error}
            isEmpty={(agents.data ?? []).length === 0}
            emptyTitle="Nenhum agente carregado"
            emptyDescription="Verifique a API local para carregar os agentes ativos."
            onRetry={agents.reload}
            lastUpdated={agents.lastUpdated}
          >
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Agente</th>
                    <th>Estado</th>
                    <th>Flags</th>
                  </tr>
                </thead>
                <tbody>
                  {(agents.data ?? []).map((a) => (
                    <tr key={a.agentId}>
                      <td>
                        <b>{a.displayName}</b> <span className="muted mono">{a.agentId}</span>
                      </td>
                      <td>{STATE_LABEL[a.visual.state] ?? a.visual.state}</td>
                      <td>
                        {a.visual.awaitingApproval && <span className="badge magenta">aguardando aprovação</span>}{" "}
                        {a.visual.simulated && <span className="badge gold">simulado</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </OperationalStateContainer>
        </Section>
        <Section title="Missões recentes">
          <OperationalStateContainer
            loading={missions.loading}
            error={missions.error}
            isEmpty={(missions.data ?? []).length === 0}
            emptyTitle="Nenhuma missão registrada"
            emptyDescription="Rode o fluxo demonstrativo acima para gerar a primeira missão."
            emptyActionLabel="Rodar fluxo demo"
            onEmptyAction={onRunDemo}
            onRetry={missions.reload}
            lastUpdated={missions.lastUpdated}
          >
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Goal</th>
                    <th>Status</th>
                    <th>Correlação</th>
                  </tr>
                </thead>
                <tbody>
                  {(missions.data ?? [])
                    .slice(-6)
                    .reverse()
                    .map((m) => (
                      <tr key={m.id}>
                        <td>{m.goal.slice(0, 60)}…</td>
                        <td>
                          <Badge status={m.status} />
                        </td>
                        <td className="mono muted">{m.correlationId.slice(0, 8)}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </OperationalStateContainer>
        </Section>
      </div>
    </div>
  );
}

// Busca local por nome, código, papel ou estação. Pensada para catálogos com centenas de agentes.
function matchesAgentQuery(q: string, ...fields: (string | undefined)[]) {
  const needle = q.trim().toLowerCase();
  if (!needle) return true;
  return fields.some((f) => f?.toLowerCase().includes(needle));
}

function ListSearch({ id, label, value, onChange, shown, total, noun }: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  shown: number;
  total: number;
  noun: string;
}) {
  return (
    <div className="list-search">
      <label className="field-label" htmlFor={id}>{label}</label>
      <input
        id={id}
        type="search"
        className="ov-input"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Nome, código ou papel"
        aria-describedby={`${id}-count`}
      />
      <p className="muted list-search-count" id={`${id}-count`} aria-live="polite">
        Mostrando {shown} de {total} {noun}
      </p>
    </div>
  );
}

function AgentsView() {
  const agents = useAsync(() => api.agents());
  const catalog = useAsync(() => api.catalog());
  const [query, setQuery] = useState("");
  const [stateFilter, setStateFilter] = useState<"all" | "awaiting" | "working">("all");
  const debouncedQuery = useDebouncedValue(query, 200);
  const registered = catalog.data?.agents.length;
  const all = agents.data ?? [];
  const activeCount = agents.data?.length;
  const title =
    activeCount !== undefined && registered !== undefined
      ? `Agentes ativos: ${activeCount} de ${registered} cadastrados`
      : "Agentes ativos";
  const visible = all.filter((a) => {
    if (stateFilter === "awaiting" && !a.visual.awaitingApproval) return false;
    if (stateFilter === "working" && a.visual.state === "idle") return false;
    return matchesAgentQuery(debouncedQuery, a.displayName, a.agentId, a.summary, a.station);
  });
  const STATE_FILTERS = [
    { id: "all", label: "Todos", count: all.length },
    { id: "working", label: "Em atividade", count: all.filter((a) => a.visual.state !== "idle").length },
    { id: "awaiting", label: "Aguardando aprovação", count: all.filter((a) => a.visual.awaitingApproval).length },
  ] as const;
  return (
    <Section title={title}>
      <OperationalStateContainer
        loading={agents.loading}
        error={agents.error}
        isEmpty={all.length === 0}
        emptyTitle="Nenhum agente disponível"
        emptyDescription="Aguardando conexão com a API local (pnpm dev:api)."
        onRetry={agents.reload}
        lastUpdated={agents.lastUpdated}
      >
        <div className="list-toolbar">
          <ListSearch id="agents-search" label="Buscar agente ativo" value={query} onChange={setQuery} shown={visible.length} total={all.length} noun="agentes ativos" />
          <div className="list-filters" role="group" aria-label="Filtrar por estado">
            {STATE_FILTERS.map((f) => (
              <button key={f.id} type="button" className="btn secondary small" aria-pressed={stateFilter === f.id} onClick={() => setStateFilter(f.id)}>
                {f.label} <span className="list-filter-count">{f.count}</span>
              </button>
            ))}
          </div>
        </div>
        {visible.length === 0 && (
          <p className="muted" role="status">Nenhum agente ativo corresponde à busca e ao filtro.</p>
        )}
        <div className="grid cols-3">
          {visible.map((a) => (
            <div className="card bh-platform-card agent-card" key={a.agentId} data-accent="iris" style={{ ["--agent-color" as string]: "var(--iris)" }}>
              <h3>
                {a.displayName} <span className="mono muted">{a.agentId}</span>
              </h3>
              <p className="muted" style={{ minHeight: 40 }}>
                {a.summary}
              </p>
              <div>
                Estação: <b>{a.station ?? "—"}</b>
              </div>
              <div className="muted">
                Autonomia máx: {a.autonomyCeiling} · {a.implementationStatus}
              </div>
              <div className="agent-state">
                <span className="badge cyan">{STATE_LABEL[a.visual.state]}</span>
                {a.visual.awaitingApproval && <span className="badge magenta">aguardando aprovação</span>}
                {a.visual.simulated && <span className="badge gold">simulado</span>}
              </div>
            </div>
          ))}
        </div>
      </OperationalStateContainer>
    </Section>
  );
}

function LeadsView() {
  const leads = useAsync(() => api.leads());
  return (
    <Section title="Leads (dados sintéticos)">
      <OperationalStateContainer
        loading={leads.loading}
        error={leads.error}
        isEmpty={(leads.data ?? []).length === 0}
        emptyTitle="Nenhum lead capturado ainda"
        emptyDescription="Use o Portal de Captação ou rode o fluxo demonstrativo no Cockpit para gerar leads sintéticos."
        onRetry={leads.reload}
        lastUpdated={leads.lastUpdated}
      >
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Nome</th>
                <th>Empresa</th>
                <th>Contato</th>
                <th>Fonte</th>
                <th>Status</th>
                <th>Tipo</th>
                <th>Capturado</th>
              </tr>
            </thead>
            <tbody>
              {(leads.data ?? []).map((l) => (
                <tr key={l.id}>
                  <td>{l.name ?? "—"}</td>
                  <td>{l.company ?? "—"}</td>
                  <td className="muted">{l.email ?? l.phone ?? "—"}</td>
                  <td>
                    <span className="mono">{l.source}</span>
                  </td>
                  <td>
                    <Badge status={l.status} />
                  </td>
                  <td>
                    <SimulationBadge simulated={l.synthetic} simulatedLabel="SIMULAÇÃO" />
                  </td>
                  <td className="mono muted">{new Date(l.capturedAt).toLocaleString("pt-BR")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </OperationalStateContainer>
    </Section>
  );
}

function MissionsView() {
  const missions = useAsync(() => api.missions());
  const [open, setOpen] = useState<string | null>(null);
  const detail = useAsync(() => (open ? api.mission(open) : Promise.resolve(null)), [open]);
  return (
    <div className="grid cols-2">
      <Section title="Missões">
        <OperationalStateContainer
          loading={missions.loading}
          error={missions.error}
          isEmpty={(missions.data ?? []).length === 0}
          emptyTitle="Nenhuma missão registrada"
          emptyDescription="Execute o fluxo demonstrativo no Cockpit Operacional para criar missões."
          onRetry={missions.reload}
          lastUpdated={missions.lastUpdated}
        >
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Goal</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {(missions.data ?? [])
                  .slice()
                  .reverse()
                  .map((m) => (
                    <tr key={m.id}>
                      <td>{m.goal.slice(0, 50)}…</td>
                      <td>
                        <Badge status={m.status} />
                      </td>
                      <td>
                        <button className="btn secondary small" onClick={() => setOpen(m.id)}>
                          ver
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </OperationalStateContainer>
      </Section>
      <Section title="Detalhe da missão">
        {detail.loading && open ? (
          <LoadingState label="Carregando detalhe da missão…" variant="skeleton" />
        ) : detail.data ? (
          <div>
            <dl className="kv">
              <dt>Status</dt>
              <dd>
                <Badge status={detail.data.status} />
              </dd>
              <dt>Correlação</dt>
              <dd className="mono">{detail.data.correlationId}</dd>
              <dt>Runs</dt>
              <dd>
                {(detail.data.runs ?? []).map((r) => (
                  <div key={r.id ?? r.agentId + r.status}>
                    <span className="mono">{r.agentId}</span> — <Badge status={r.status} />{" "}
                    {r.mock && <span className="badge gold">mock</span>}
                  </div>
                ))}
              </dd>
            </dl>
          </div>
        ) : (
          <EmptyState
            title="Nenhuma missão selecionada"
            description="Selecione uma missão na lista ao lado para inspecionar correlação e runs."
          />
        )}
      </Section>
    </div>
  );
}

/** Efeito esperado de cada tipo de proposta, em linguagem de operação (sem nomes da estrutura interna). */
const APPROVAL_EFFECT: Record<string, string> = {
  "company.promote_opportunity": "A empresa vira uma oportunidade no pipeline. Nada é enviado para fora.",
  "opportunity.sensitive_change": "A alteração comercial é aplicada à oportunidade e fica registrada na trilha.",
  "opportunity.outreach_review": "O rascunho de abordagem fica aprovado e a oportunidade pode avançar de etapa. Nada é enviado para fora.",
  "draft.approve_review": "O rascunho fica marcado como aprovado. Ele não é enviado automaticamente.",
  "channel.send": "O rascunho fica liberado para o canal. No modo simulação nenhum envio externo acontece.",
  "external.activity_request": "A atividade externa fica autorizada. No modo simulação nada é criado fora da plataforma.",
  "opportunity.priority_override": "A prioridade da oportunidade muda para o valor proposto.",
  "budget.limit_override": "O limite de orçamento de IA passa para o valor proposto.",
  "draft.review": "O rascunho fica marcado como aprovado. Ele não é enviado automaticamente.",
  "offer.approve": "O item passa a constar como aprovado no catálogo da oferta.",
  "icp.activate": "Este perfil passa a ser o ativo e orienta a qualificação das próximas empresas.",
  "dossier.approve_preparation": "A preparação da ficha fica homologada. O envio externo continua bloqueado.",
  "commercial.outreach_dispatch": "A abordagem fica marcada como autorizada. A plataforma não faz o envio externo neste modo.",
};
const REJECT_EFFECT = "A proposta é recusada e nada muda. A justificativa fica registrada na trilha.";

const SCOPE_KIND_LABEL: Record<string, string> = {
  calendar: "agenda",
  company: "empresa",
  opportunity: "oportunidade",
  draft: "rascunho",
  channel: "canal",
  budget: "orçamento",
  mission: "missão",
};

/** Converte "opportunity:opp_1:draft:uuid" em "oportunidade opp_1 · rascunho 1a2b3c4d". */
function describeScope(scope: string): string {
  const parts = scope.split(":");
  const out: string[] = [];
  for (let i = 0; i < parts.length; i += 2) {
    const kind = parts[i] ?? "";
    const raw = (parts[i + 1] ?? "").trim();
    const label = SCOPE_KIND_LABEL[kind] ?? kind.replace(/[_-]+/g, " ");
    const value = /^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(raw) ? raw.slice(0, 8) : raw.replace(/_/g, " ");
    out.push(value ? `${label} ${value}` : label);
  }
  const text = out.join(" · ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function describeDestination(a: Approval): string {
  const p = a.preview ?? {};
  const name = [p["razaoSocial"], p["companyName"], p["nomeFantasia"]].find((v) => typeof v === "string" && v.trim());
  const scope = describeScope(a.scope);
  return typeof name === "string" ? `${name} (${scope.charAt(0).toLowerCase()}${scope.slice(1)})` : scope;
}

function previewEntries(preview: Record<string, unknown>): [string, string][] {
  return Object.entries(preview ?? {})
    .filter(([, v]) => v !== null && v !== undefined && v !== "")
    .slice(0, 6)
    .map(([k, v]) => [k, typeof v === "object" ? JSON.stringify(v) : String(v)]);
}

function ApprovalDecisionPanel({
  approval,
  decision,
  onCancel,
  onConfirm,
}: {
  approval: Approval;
  decision: "approved" | "rejected";
  onCancel: () => void;
  onConfirm: (justification: string) => Promise<void>;
}) {
  const [justification, setJustification] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fieldId = `approval-reason-field-${approval.id}`;
  const hintId = `${fieldId}-hint`;
  const entries = previewEntries(approval.preview);
  const trimmed = justification.trim();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trimmed) return;
    setSubmitting(true);
    setError(null);
    try {
      await onConfirm(trimmed);
    } catch (err) {
      setError((err as Error).message);
      setSubmitting(false);
    }
  };

  return (
    <form className="ov-confirm" onSubmit={submit} aria-label={`Confirmar decisão: ${decision === "approved" ? "aprovar" : "rejeitar"}`}>
      <dl className="ov-decision-facts">
        <div>
          <dt>Ação proposta</dt>
          <dd>{APPROVAL_ACTION_LABEL[approval.action] ?? approval.action}</dd>
        </div>
        <div>
          <dt>Destino</dt>
          <dd>{describeDestination(approval)}</dd>
        </div>
        <div>
          <dt>Efeito esperado</dt>
          <dd>{decision === "approved" ? (APPROVAL_EFFECT[approval.action] ?? "O efeito é o descrito nos detalhes da proposta.") : REJECT_EFFECT}</dd>
        </div>
      </dl>
      {entries.length > 0 && (
        <details className="ov-trace">
          <summary>Detalhes da proposta</summary>
          <dl className="ov-meta">
            {entries.map(([k, v]) => (
              <div key={k}>
                <dt className="mono">{k}</dt>
                <dd className="mono">{v}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
      <label htmlFor={fieldId} className="field-label">
        Sua justificativa (obrigatória)
      </label>
      <textarea
        id={fieldId}
        className="ov-input"
        data-testid={`approval-reason-${approval.id}`}
        aria-describedby={hintId}
        rows={3}
        autoFocus
        value={justification}
        onChange={(e) => setJustification(e.target.value)}
      />
      <p id={hintId} className="ov-field-hint">
        Fica registrada na trilha junto com a proposta do agente, o seu nome e o resultado.
      </p>
      {error && (
        <p role="alert" className="ov-field-error">
          Não foi possível registrar a decisão: {error}
        </p>
      )}
      <div className="ov-decision-actions">
        <button
          type="submit"
          className={`btn small ${decision === "rejected" ? "danger" : ""}`}
          data-testid={`approval-confirm-${approval.id}`}
          disabled={!trimmed || submitting}
        >
          {submitting ? "Registrando…" : decision === "approved" ? "Confirmar aprovação" : "Confirmar rejeição"}
        </button>
        <button type="button" className="btn secondary small" onClick={onCancel} disabled={submitting}>
          Cancelar
        </button>
      </div>
    </form>
  );
}

function ApprovalsView({
  onDecide,
}: {
  onDecide: (id: string, d: "approved" | "rejected", reason: string) => Promise<void>;
}) {
  const [statusFilter, setStatusFilter] = useState<string>("pending");
  const [actionFilter, setActionFilter] = useState<string>("");
  const [pendingDecision, setPendingDecision] = useState<{ id: string; decision: "approved" | "rejected" } | null>(null);
  const [reqAction, setReqAction] = useState("external.activity_request");
  const [reqScope, setReqScope] = useState("calendar:followup_meeting");
  const [reqReason, setReqReason] = useState("Agendamento de atividade externa de follow-up comercial");
  const [reqMsg, setReqMsg] = useState<string | null>(null);

  const approvals = useAsync(
    () => api.approvals(statusFilter, actionFilter || undefined),
    [statusFilter, actionFilter],
  );

  const confirmDecision = async (a: Approval, d: "approved" | "rejected", justification: string) => {
    await onDecide(a.id, d, justification);
    setPendingDecision(null);
    approvals.reload();
  };

  const submitSupervisedRequest = async () => {
    setReqMsg(null);
    try {
      const created = await api.requestApproval({
        action: reqAction,
        scope: reqScope,
        reason: reqReason,
        preview: { requestedVia: "Central de Aprovações UI" },
      });
      setReqMsg(`Solicitação registrada com status '${created.status}' (id ${created.id}).`);
      approvals.reload();
    } catch (e) {
      setReqMsg(`Erro: ${(e as Error).message}`);
    }
  };

  const pendingCount = statusFilter === "pending" ? (approvals.data ?? []).length : null;

  return (
    <div>
      <Section title="Central de Aprovações">
        <p className="muted">
          Os agentes analisam, propõem, preparam e simulam. Tudo que tem efeito fora da plataforma espera a sua decisão aqui.
          Cada decisão registra a proposta do agente, quem decidiu, a justificativa escrita e o resultado.
          Aprovar um rascunho <b>não envia nada automaticamente</b>.
        </p>
        <details className="ov-trace">
          <summary>Rastreabilidade</summary>
          <span className="mono tiny">Fase 05 · G136</span>
        </details>

        <div className="ov-filters">
          <label className="ov-select-field">
            <span className="field-label">Situação</span>
            <select
              data-testid="approvals-filter-status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="pending">pendentes</option>
              <option value="approved">aprovadas</option>
              <option value="rejected">rejeitadas</option>
              <option value="all">todas</option>
            </select>
          </label>
          <label className="ov-select-field">
            <span className="field-label">Tipo de ação</span>
            <select
              data-testid="approvals-filter-action"
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
            >
              <option value="">todos os tipos de ação</option>
              <option value="company.promote_opportunity">Promoção Empresa → Oportunidade</option>
              <option value="opportunity.sensitive_change">Alteração Comercial Sensível</option>
              <option value="opportunity.outreach_review">Revisão de Abordagem Comercial</option>
              <option value="draft.review">Revisão de Rascunho</option>
              <option value="dossier.approve_preparation">Homologação da Ficha Consolidada</option>
              <option value="icp.activate">Ativação de Perfil de Cliente Ideal</option>
              <option value="offer.approve">Aprovação de Item da Oferta</option>
              <option value="draft.approve_review">Aprovação de Rascunho Outbound</option>
              <option value="channel.send">Rascunho / Canal (Demo)</option>
              <option value="external.activity_request">Criação de Atividade Externa</option>
              <option value="opportunity.priority_override">Exceção de Prioridade Comercial</option>
              <option value="budget.limit_override">Exceção de Limite de Orçamento</option>
            </select>
          </label>
          {pendingCount !== null && !approvals.loading && !approvals.error && (
            <p className="ov-filters-count" aria-live="polite" data-testid="approvals-pending-count">
              {pendingCount === 0
                ? "Nenhuma decisão pendente"
                : `${pendingCount} ${pendingCount === 1 ? "decisão pendente" : "decisões pendentes"}`}
            </p>
          )}
        </div>

        <OperationalStateContainer
          loading={approvals.loading}
          error={approvals.error}
          isEmpty={(approvals.data ?? []).length === 0}
          emptyTitle="Nenhuma aprovação neste filtro"
          emptyDescription="Não há solicitações de supervisão humana correspondentes aos filtros selecionados."
          onRetry={approvals.reload}
          lastUpdated={approvals.lastUpdated}
        >
          <div className="table-wrap">
            <table data-testid="approvals-table">
              <caption className="sr-only">Propostas dos agentes e decisões humanas</caption>
              <thead>
                <tr>
                  <th scope="col">Proposta e destino</th>
                  <th scope="col">Quem propôs / quando</th>
                  <th scope="col">Contexto</th>
                  <th scope="col">Situação</th>
                  <th scope="col">Decisão humana</th>
                </tr>
              </thead>
              <tbody>
                {(approvals.data ?? []).flatMap((a) => {
                  const open = pendingDecision?.id === a.id ? pendingDecision : null;
                  const row = (
                    <tr key={a.id} data-testid={`approval-row-${a.id}`} className={open ? "is-deciding" : undefined}>
                      <td>
                        <b>{APPROVAL_ACTION_LABEL[a.action] ?? a.action}</b>
                        <br />
                        <span className="muted">{describeDestination(a)}</span>
                        <details className="ov-trace">
                          <summary>Códigos</summary>
                          <span className="mono tiny">ação: {a.action}</span>
                          <br />
                          <span className="mono tiny">escopo: {a.scope}</span>
                          <br />
                          <span className="mono tiny">missão: {a.missionId}</span>
                        </details>
                      </td>
                      <td>
                        <span className="mono">{a.requestedBy}</span>
                        <br />
                        <span className="mono muted tiny">{new Date(a.createdAt).toLocaleString("pt-BR")}</span>
                      </td>
                      <td style={{ maxWidth: 320 }}>{a.reason}</td>
                      <td>
                        <Badge status={a.status} />
                        {a.decidedBy && (
                          <div className="tiny muted" style={{ marginTop: 4 }}>
                            Por <b className="mono">{a.decidedBy}</b>
                            <br />
                            Em {a.decidedAt ? new Date(a.decidedAt).toLocaleString("pt-BR") : "—"}
                            {a.decidedReason ? (
                              <>
                                <br />
                                Justificativa: {a.decidedReason}
                              </>
                            ) : null}
                          </div>
                        )}
                      </td>
                      <td style={{ minWidth: 190 }}>
                        {a.status === "pending" ? (
                          <div className="ov-decision-actions">
                            <button
                              type="button"
                              className="btn small"
                              data-testid={`approval-approve-${a.id}`}
                              aria-expanded={open?.decision === "approved"}
                              onClick={() => setPendingDecision({ id: a.id, decision: "approved" })}
                            >
                              Aprovar…
                            </button>
                            <button
                              type="button"
                              className="btn danger small"
                              data-testid={`approval-reject-${a.id}`}
                              aria-expanded={open?.decision === "rejected"}
                              onClick={() => setPendingDecision({ id: a.id, decision: "rejected" })}
                            >
                              Rejeitar…
                            </button>
                          </div>
                        ) : (
                          <span className="muted tiny">Decisão registrada</span>
                        )}
                      </td>
                    </tr>
                  );
                  if (!open) return [row];
                  return [
                    row,
                    <tr key={`${a.id}-confirm`} className="ov-confirm-row">
                      <td colSpan={5}>
                        <ApprovalDecisionPanel
                          key={`${a.id}-${open.decision}`}
                          approval={a}
                          decision={open.decision}
                          onCancel={() => setPendingDecision(null)}
                          onConfirm={(j) => confirmDecision(a, open.decision, j)}
                        />
                      </td>
                    </tr>,
                  ];
                })}
              </tbody>
            </table>
          </div>
        </OperationalStateContainer>
      </Section>

      <Section title="Registrar Solicitação de Supervisão Humana">
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <select
            data-testid="approval-req-action"
            aria-label="Tipo de ação a aprovar"
            value={reqAction}
            onChange={(e) => setReqAction(e.target.value)}
          >
            <option value="external.activity_request">Criação de atividade externa</option>
            <option value="opportunity.sensitive_change">Alteração comercial sensível</option>
            <option value="budget.limit_override">Exceção de limite de orçamento</option>
            <option value="opportunity.priority_override">Exceção de prioridade comercial</option>
          </select>
          <input
            data-testid="approval-req-scope"
            aria-label="Escopo da ação"
            placeholder="Escopo (ex.: calendar:followup)"
            value={reqScope}
            onChange={(e) => setReqScope(e.target.value)}
          />
          <input
            data-testid="approval-req-reason"
            aria-label="Contexto e motivo da solicitação"
            placeholder="Contexto e motivo da solicitação"
            value={reqReason}
            onChange={(e) => setReqReason(e.target.value)}
            style={{ flex: 1, minWidth: 220 }}
          />
          <button className="btn secondary small" data-testid="approval-req-submit" onClick={submitSupervisedRequest}>
            Solicitar aprovação
          </button>
        </div>
        {reqMsg && (
          <p data-testid="approval-req-msg" style={{ color: "var(--cyan)", marginTop: 8 }}>
            {reqMsg}
          </p>
        )}
      </Section>
    </div>
  );
}

const LAYER_LABEL: Record<string, string> = {
  pillar: "Pilar",
  commercial: "Comercial",
  channel: "Canal",
  supervision: "Supervisão",
};

// Camada nova sem rótulo cadastrado aparece com a primeira letra maiúscula, sem quebrar a tela.
const layerLabel = (layer: string) => LAYER_LABEL[layer] ?? layer.charAt(0).toUpperCase() + layer.slice(1);

function CatalogView() {
  const catalog = useAsync(() => api.catalog());
  const [filter, setFilter] = useState<string>("all");
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebouncedValue(query, 200);
  const allAgents = catalog.data?.agents ?? [];
  const personas = catalog.data?.personas ?? [];
  const roleOf = (id: string) => personas.find((p) => p.id === id)?.role ?? "";
  // Camadas vêm do próprio catálogo: novas camadas aparecem sem mudar o código.
  const layers = Array.from(new Set(allAgents.map((a) => a.layer)));
  const filters = [
    { id: "all", label: "Todas", count: allAgents.length },
    { id: "active", label: "Ativas", count: allAgents.filter((a) => a.active).length },
    ...layers.map((l) => ({ id: l, label: layerLabel(l), count: allAgents.filter((a) => a.layer === l).length })),
  ];
  const agents = allAgents.filter((a: CatalogAgent) => {
    if (filter === "active" && !a.active) return false;
    if (filter !== "all" && filter !== "active" && a.layer !== filter) return false;
    return matchesAgentQuery(debouncedQuery, a.displayName, a.agentId, roleOf(a.agentId), a.layer);
  });
  const total = catalog.data?.meta.total;
  return (
    <div>
      <Section title={total !== undefined ? `Catálogo de personas: ${total} cadastradas` : "Catálogo de personas"}>
        <div className="list-toolbar">
          <ListSearch id="catalog-search" label="Buscar persona" value={query} onChange={setQuery} shown={agents.length} total={allAgents.length} noun="personas" />
          <div className="list-filters" role="group" aria-label="Filtrar por camada">
            {filters.map((f) => (
              <button key={f.id} type="button" className="btn secondary small" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
                {f.label} <span className="list-filter-count">{f.count}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Nome</th>
                <th>Papel</th>
                <th>Camada</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {agents.length === 0 && (
                <tr>
                  <td colSpan={5} className="muted">Nenhuma persona corresponde à busca e ao filtro.</td>
                </tr>
              )}
              {agents.map((a) => (
                <tr key={a.agentId}>
                  <td className="mono">{a.agentId}</td>
                  <td>
                    <b>{a.displayName}</b>
                  </td>
                  <td className="muted">{roleOf(a.agentId)}</td>
                  <td>
                    <span className="badge iris">{layerLabel(a.layer)}</span>
                  </td>
                  <td>
                    {a.active ? (
                      <span className="badge cyan">ATIVO · SIMULADO</span>
                    ) : (
                      <span className="badge dim">PLANEJADO</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
    </div>
  );
}

function TimelineView() {
  const events = useAsync(() => api.events());
  const audit = useAsync(() => api.audit());
  const [tab, setTab] = useState<"events" | "audit">("events");
  const current = tab === "events" ? events : audit;
  return (
    <Section title="Trilha auditável">
      <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
        <button
          className="btn secondary small"
          aria-pressed={tab === "events"}
          onClick={() => setTab("events")}
          style={tab === "events" ? { borderColor: "var(--cyan)", color: "var(--brand-ink)" } : {}}
        >
          Eventos
        </button>
        <button
          className="btn secondary small"
          aria-pressed={tab === "audit"}
          onClick={() => setTab("audit")}
          style={tab === "audit" ? { borderColor: "var(--cyan)", color: "var(--brand-ink)" } : {}}
        >
          Auditoria
        </button>
      </div>
      <OperationalStateContainer
        loading={current.loading}
        error={current.error}
        isEmpty={(current.data ?? []).length === 0}
        emptyTitle={tab === "events" ? "Nenhum evento registrado" : "Nenhum registro de auditoria"}
        emptyDescription="Os registros aparecem aqui assim que os agentes ou as pessoas agirem."
        onRetry={current.reload}
        lastUpdated={current.lastUpdated}
      >
      <div className="timeline">
        {tab === "events"
          ? (events.data ?? [])
              .slice()
              .reverse()
              .map((e: EventItem) => (
                <div className="ev" key={e.eventId}>
                  <span className="t mono">{new Date(e.occurredAt).toLocaleTimeString("pt-BR")}</span>
                  <span className="type mono">{e.eventType}</span>{" "}
                  {e.agentId && <span className="badge iris">{e.agentId}</span>}{" "}
                  <span className="muted mono">corr:{e.correlationId.slice(0, 8)}</span>
                </div>
              ))
          : (audit.data ?? [])
              .slice()
              .reverse()
              .map((a: AuditItem) => (
                <div className="ev" key={a.id}>
                  <span className="t mono">{new Date(a.occurredAt).toLocaleTimeString("pt-BR")}</span>
                  <b>{a.actor}</b> {a.action} <span className="muted">{a.entity}</span>{" "}
                  <span className={`badge ${a.outcome === "denied" ? "red" : a.outcome === "allowed" ? "green" : "dim"}`}>
                    {a.outcome}
                  </span>
                </div>
              ))}
      </div>
      </OperationalStateContainer>
    </Section>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AppContent />
    </ThemeProvider>
  );
}

function AppContent() {
  // Aba e oportunidade vêm da URL (#/aba). A aba pedida num link fica guardada até o login.
  const [initialRoute] = useState(() => readTabRoute());
  const requestedRoute = useRef(initialRoute);
  const [tab, setTabState] = useState<Tab>(initialRoute?.tab ?? "dashboard");
  const [pipelineOppId, setPipelineOppId] = useState<string | null>(initialRoute?.opportunityId ?? null);
  const setTab = useCallback((next: Tab) => {
    setTabState(next);
    writeTabRoute({ tab: next, opportunityId: null }, "push");
  }, []);
  const [running, setRunning] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [isCaptureModalOpen, setIsCaptureModalOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);

  const [user, setUser] = useState<SessionUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);

  // Contador de decisões pendentes para a navegação. Atualiza ao trocar de aba e após decidir.
  const pendingApprovals = useAsync<Approval[]>(
    () => (user ? api.approvals("pending") : Promise.resolve([])),
    [user, tab],
  );
  const navCounts = { approvals: pendingApprovals.data?.length ?? 0 };

  useEffect(() => {
    api
      .me()
      .then((r) => setUser(r.user))
      .catch(() => setUser(null))
      .finally(() => setAuthChecked(true));
  }, []);

  useEffect(() => {
    // Sem sessão, mostra o portal sem apagar a aba pedida no link (ela volta depois do login).
    if (authChecked && !user && tab !== "capture") setTabState("capture");
  }, [user, authChecked, tab]);

  useEffect(() => {
    if (!user) return;
    // Garante que a aba atual esteja na URL sem criar entrada extra no histórico.
    writeTabRoute({ tab, opportunityId: tab === "pipeline" ? pipelineOppId : null }, "replace");
  }, [user, tab, pipelineOppId]);

  useEffect(() => {
    const onPop = () => {
      const route = readTabRoute();
      setTabState(route?.tab ?? "dashboard");
      if (route?.opportunityId) setPipelineOppId(route.opportunityId);
    };
    window.addEventListener("popstate", onPop);
    window.addEventListener("hashchange", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("hashchange", onPop);
    };
  }, []);

  useEffect(() => {
    const label = findNavContext(tab).item.label;
    document.title = `${label} · Birthub Growth Office`;
  }, [tab]);

  const finishLogin = (u: SessionUser) => {
    const wanted = requestedRoute.current;
    requestedRoute.current = null;
    setUser(u);
    if (wanted && wanted.tab !== "capture") {
      if (wanted.opportunityId) setPipelineOppId(wanted.opportunityId);
      setTabState(wanted.tab);
    } else {
      setTab("dashboard");
    }
  };

  useEffect(() => {
    if (!user) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [user]);

  const logout = async () => {
    await api.logout().catch(() => undefined);
    setAuthToken(null);
    setUser(null);
  };

  const runDemo = async () => {
    setRunning(true);
    setNotice(null);
    try {
      const r = await api.runDemo();
      setNotice(
        `Fluxo concluído (correlação ${r.correlationId.slice(0, 8)}…). Aprovação pendente: ${r.approvalId.slice(0, 8)}… — modo SIMULAÇÃO.`,
      );
      pendingApprovals.reload();
    } catch (e) {
      setNotice(`Erro: ${(e as Error).message}`);
    } finally {
      setRunning(false);
    }
  };

  const decide = async (id: string, d: "approved" | "rejected", reason: string) => {
    await api.decideApproval(id, d, reason);
    setNotice(
      `${d === "approved" ? "Aprovação" : "Rejeição"} registrada na Central de Aprovações com a sua justificativa. Nenhum envio externo realizado.`,
    );
    pendingApprovals.reload();
  };

  const openPipeline = (oppId?: string) => {
    if (oppId) setPipelineOppId(oppId);
    setTabState("pipeline");
    writeTabRoute({ tab: "pipeline", opportunityId: oppId ?? pipelineOppId }, "push");
  };

  // Portal público / Login (mantido intacto conforme DESIGN.md)
  if (!user) {
    return (
      <div className="layout">
        <header className="topbar">
          <div className="brand">
            Birthub <span className="go">Growth</span> <span className="enlouq">Office</span>
          </div>
          <span className="sim-badge">MODO SIMULAÇÃO</span>
          <nav className="nav" aria-label="Seções">
            <a href="#solucao">Solução</a>
            <a href="#pilares">Pilares</a>
            <a href="#agentes">Agentes</a>
            <a href="#governanca">Governança</a>
            <a href="#faq">FAQ</a>
            <a href="#acesso">Acesso</a>
          </nav>
          <div className="topbar-actions">
            <button
              type="button"
              className="btn cta-modal-btn small"
              onClick={() => setIsCaptureModalOpen(true)}
            >
              <span>📋 Manifestar interesse</span>
            </button>
          </div>
        </header>
        <main>
          {authChecked ? (
            <PublicPortalView
              onLogin={finishLogin}
            />
          ) : (
            <LoadingState label="Verificando sessão…" variant="skeleton" />
          )}
          <CaptureModal isOpen={isCaptureModalOpen} onClose={() => setIsCaptureModalOpen(false)} />
          <footer style={{ marginTop: 32, paddingBottom: 24, fontSize: 12, textAlign: "center" }}>
            <span className="subtitle-ice-cyan">
              Birthub Growth Office · Ecossistema Comercial Integrado · Governança AGENTS.md · persistência local · nenhum envio externo ·{" "}
            </span>
            <span className="badge gold">SIMULAÇÃO</span>
          </footer>
        </main>
      </div>
    );
  }

  // Plataforma Autenticada (/app/* — modo Operate BirthHub 360°)
  return (
    <div className="bh-app-shell">
      <Sidebar
        activeTab={tab}
        onSelectTab={setTab}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        counts={navCounts}
      />

      <div className="bh-main-column">
        <AppTopbar
          activeTab={tab}
          user={user}
          onLogout={logout}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onOpenCommandPalette={() => setCommandOpen(true)}
        />

        <main className="bh-content-area">
          {notice && (
            <div className="card bh-platform-card" data-accent="cyan" style={{ marginBottom: 16 }}>
              {notice}
            </div>
          )}

          {tab === "capture" && (
            <PublicPortalView
              onLogin={finishLogin}
            />
          )}
          {tab === "dashboard" && <Dashboard onRunDemo={runDemo} running={running} />}
          {tab === "ai_providers" && <AiProvidersView />}
          {tab === "dossier" && <ConsolidatedDossierView />}
          {tab === "readiness" && <ReadinessView />}
          {tab === "pilot_metrics" && <PilotMetricsView />}
          {tab === "scout" && <ScoutView onOpenPipeline={openPipeline} />}
          {tab === "pipeline" && <PipelineView initialOpportunityId={pipelineOppId} />}
          {tab === "icp" && <IcpView />}
          {tab === "communication" && <CommunicationView />}
          {tab === "offers" && <OfferCatalogView />}
          {tab === "agents" && <AgentsView />}
          {tab === "leads" && <LeadsView />}
          {tab === "missions" && <MissionsView />}
          {tab === "approvals" && <ApprovalsView onDecide={decide} />}
          {tab === "costs" && <CostsView />}
          {tab === "catalog" && <CatalogView />}
          {tab === "timeline" && <TimelineView />}
          {tab === "office" && (
            <Suspense fallback={<LoadingState label="Carregando escritório 3D…" variant="skeleton" />}>
              <OfficeView onOpenScout={() => setTab("scout")} onOpenPipeline={openPipeline} />
            </Suspense>
          )}

          <CaptureModal isOpen={isCaptureModalOpen} onClose={() => setIsCaptureModalOpen(false)} />
          <footer style={{ marginTop: 32, paddingBottom: 24, fontSize: 12, textAlign: "center" }}>
            <span style={{ color: "var(--ink-2)" }}>
              Birthub Growth Office · Ecossistema Comercial Integrado · Governança AGENTS.md · persistência local · nenhum envio externo ·{" "}
            </span>
            <span className="badge gold">SIMULAÇÃO</span>
          </footer>
        </main>
      </div>

      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        onSelectTab={setTab}
      />
    </div>
  );
}
