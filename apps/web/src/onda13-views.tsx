import { useCallback, useEffect, useId, useRef, useState } from "react";
import type React from "react";
import { api } from "./api";
import type { OpportunityRecord } from "./api";
import { EmptyState, ErrorState, LoadingState } from "./components/feedback/OperationalState";
import { IconAlert, IconDocument, IconShield } from "./components/icons/Icons";

// Telas do Hub: Prontidão comercial, Ficha consolidada e Métricas do piloto.
// Os códigos de rastreabilidade (onda, entrega) ficam no bloco "Rastreabilidade"
// de cada tela, nunca no rótulo principal.

// ---------------------------------------------------------------------------
// Tipos das respostas da API (espelham packages/contracts/src/domain.ts)
// ---------------------------------------------------------------------------

type OfferItemStatus = "approved" | "pending_validation" | "rejected";
type ApprovalStatus = "pending" | "approved" | "rejected" | "expired";

interface ReadinessItem {
  id: string;
  category: string;
  title: string;
  status: OfferItemStatus;
  evidenceUrl?: string;
  hasVerifiableEvidence?: boolean;
}

interface ReadinessCategory {
  category: string;
  label: string;
  ready: boolean;
  approvedCount: number;
  pendingCount: number;
  items: ReadinessItem[];
}

interface ReadinessReport {
  readyForOutreach: boolean;
  readinessScore: number;
  categories: ReadinessCategory[];
  pendingClaims: string[];
  evaluatedAt?: string;
  blockingReasons: string[];
}

interface ConsolidatedDossier {
  id: string;
  opportunityId: string;
  subject?: {
    targetType?: "company" | "voluntary_lead";
    name?: string;
    company?: string;
    cnpj?: string;
    email?: string;
    phone?: string;
    source?: string;
    consentGiven?: boolean;
    privacyVersion?: string;
  };
  icp?: {
    profileName?: string;
    version?: number;
    score?: number;
    priority?: string;
    matchedInclusions?: string[];
    gaps?: string[];
  };
  structuredQualification?: { facts?: string[]; inferences?: string[]; recommendations?: string[] };
  meridianDiagnosis?: { model?: string; provider?: string; simulated?: boolean };
  beaconOutreach?: {
    channel?: string;
    subject?: string;
    text?: string;
    approvedClaims?: string[];
    pendingClaims?: string[];
  };
  pledgeCommitments?: { nextAction?: string };
  governance?: {
    approvalId?: string;
    approvalStatus?: ApprovalStatus;
    blockers?: string[];
    externalSendBlocked?: boolean;
    simulated?: boolean;
  };
  costsAndDuration?: { totalCostUnits?: number; totalDurationMs?: number; runsCount?: number };
}

interface PilotMetrics {
  leadsReceived: number;
  leadsQualified: number;
  targetCompaniesIdentified: number;
  opportunitiesOpened: number;
  outreachPrepared: number;
  outreachApproved: number;
  meetingsProposed: number;
  meetingsHeld?: { count: number; status: "absent" | "simulated" | "real" };
  stageConversion?: Record<string, number>;
  aiConsumption?: { totalTokens?: number; totalCostUnits?: number; mode?: string };
  pendingApprovalsCount?: number;
  dataHonesty?: { simulated?: boolean; externalDispatchesReal?: boolean; notes?: string };
}

// ---------------------------------------------------------------------------
// Rótulos em português
// ---------------------------------------------------------------------------

const ITEM_STATUS: Record<OfferItemStatus, { label: string; tone: Tone }> = {
  approved: { label: "Aprovado", tone: "ok" },
  pending_validation: { label: "Aguardando validação", tone: "warn" },
  rejected: { label: "Rejeitado", tone: "danger" },
};

const APPROVAL_STATUS: Record<ApprovalStatus, { label: string; tone: Tone }> = {
  pending: { label: "Aguardando decisão", tone: "warn" },
  approved: { label: "Homologado", tone: "ok" },
  rejected: { label: "Rejeitado", tone: "danger" },
  expired: { label: "Expirado", tone: "neutral" },
};

const PRIORITY_LABEL: Record<string, string> = {
  low: "Baixa",
  normal: "Normal",
  high: "Alta",
  critical: "Crítica",
};

const CHANNEL_LABEL: Record<string, string> = {
  email: "E-mail",
  whatsapp: "WhatsApp",
  phone: "Telefone",
  internal_note: "Nota interna",
};

const STAGE_LABEL: Record<string, string> = {
  approved_target: "Alvo aprovado",
  researching: "Em pesquisa",
  qualifying: "Em qualificação",
  qualified: "Qualificada",
  outreach_drafted: "Abordagem redigida",
  awaiting_approval: "Aguardando aprovação",
  followup_planned: "Retorno planejado",
  nurture: "Em nutrição",
  won: "Ganha",
  lost: "Perdida",
  archived: "Arquivada",
};

const MEETINGS_STATUS: Record<string, { label: string; tone: Tone }> = {
  absent: { label: "Sem registro", tone: "neutral" },
  simulated: { label: "Simulado", tone: "info" },
  real: { label: "Real", tone: "ok" },
};

const stageLabel = (stage: string) => STAGE_LABEL[stage] ?? stage;

function formatDateTime(iso?: string) {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

const numberFmt = new Intl.NumberFormat("pt-BR");

// ---------------------------------------------------------------------------
// Peças compartilhadas
// ---------------------------------------------------------------------------

type Tone = "ok" | "warn" | "danger" | "info" | "neutral";

function StatusPill({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return <span className={`ov-status ${tone === "neutral" ? "" : `is-${tone}`}`}>{children}</span>;
}

function TraceCodes({ codes }: { codes: Array<[string, string]> }) {
  return (
    <details className="ov-trace">
      <summary>Rastreabilidade</summary>
      <dl>
        {codes.map(([label, value]) => (
          <div key={label}>
            <dt>{label}:</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

function Callout({
  tone,
  title,
  children,
  role,
}: {
  tone: "danger" | "warn" | "info" | "ok";
  title: string;
  children?: React.ReactNode;
  role?: "alert" | "status";
}) {
  return (
    <div className={`ov-callout is-${tone}`} role={role}>
      {tone === "info" || tone === "ok" ? <IconShield size={18} /> : <IconAlert size={18} />}
      <p className="ov-callout-title">{title}</p>
      {children ? <div>{children}</div> : null}
    </div>
  );
}

function errorMessage(e: unknown) {
  return e instanceof Error ? e.message : String(e);
}

// =========================================================================
// 1. PRONTIDÃO COMERCIAL
// =========================================================================

export function ReadinessView() {
  const [report, setReport] = useState<ReadinessReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = (await api.getCommercialReadiness()) as ReadinessReport;
      setReport(data);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const categories = report?.categories ?? [];
  // Categorias com pendência primeiro: é onde a decisão do supervisor é necessária.
  const ordered = [...categories].sort((a, b) => Number(a.ready) - Number(b.ready));
  const readyCount = categories.filter((c) => c.ready).length;
  const evaluated = formatDateTime(report?.evaluatedAt);

  return (
    <section className="ov-page" aria-labelledby="readiness-title" data-testid="readiness-view">
      <header className="ov-head">
        <div className="ov-head-text">
          <h2 id="readiness-title">Prontidão comercial da oferta</h2>
          <p className="ov-lede">
            O que da oferta, dos materiais, dos roteiros e das alegações já tem evidência aprovada, e o que ainda
            impede qualquer abordagem.
          </p>
          <TraceCodes codes={[["Onda", "13"], ["Entrega", "G171"], ["Fase", "02"]]} />
        </div>
        {report ? (
          <div className="ov-head-aside">
            <div className="ov-figure">
              <span className="ov-figure-label">Prontidão</span>
              <span className="ov-figure-value">{report.readinessScore}%</span>
            </div>
            <div className="ov-figure">
              <span className="ov-figure-label">Categorias prontas</span>
              <span className="ov-figure-value">
                {readyCount}/{categories.length}
              </span>
            </div>
            <StatusPill tone={report.readyForOutreach ? "ok" : "warn"}>
              {report.readyForOutreach ? "Pronto para abordagem" : "Bloqueado por pendências"}
            </StatusPill>
          </div>
        ) : null}
      </header>

      {loading && !report ? (
        <LoadingState label="Carregando a prontidão comercial…" />
      ) : error && !report ? (
        <ErrorState
          title="Não foi possível carregar a prontidão comercial"
          message={error}
          onRetry={() => void loadData()}
        />
      ) : report ? (
        <>
          {error ? (
            <ErrorState variant="compact" title="A atualização falhou" message={error} onRetry={() => void loadData()} />
          ) : null}

          {report.blockingReasons.length > 0 || report.pendingClaims.length > 0 ? (
            <div className="ov-stack">
              {report.blockingReasons.length > 0 ? (
                <Callout tone="danger" title="O que bloqueia a abordagem">
                  <ul>
                    {report.blockingReasons.map((r, idx) => (
                      <li key={idx}>{r}</li>
                    ))}
                  </ul>
                </Callout>
              ) : null}
              {report.pendingClaims.length > 0 ? (
                <Callout tone="warn" title="Alegações sem validação: não usar em abordagens até serem aprovadas">
                  <ul>
                    {report.pendingClaims.map((c, idx) => (
                      <li key={idx}>{c}</li>
                    ))}
                  </ul>
                </Callout>
              ) : null}
            </div>
          ) : null}

          {ordered.length === 0 ? (
            <EmptyState
              title="Nenhuma categoria avaliada"
              description="O catálogo da oferta ainda não tem itens para avaliar."
            />
          ) : (
            <div className="ov-grid">
              {ordered.map((cat) => (
                <article
                  key={cat.category}
                  className={`ov-panel ${cat.ready ? "" : "is-attention"}`}
                  aria-labelledby={`readiness-cat-${cat.category}`}
                >
                  <div className="ov-panel-head">
                    <h3 id={`readiness-cat-${cat.category}`}>{cat.label}</h3>
                    <StatusPill tone={cat.ready ? "ok" : "warn"}>{cat.ready ? "Homologada" : "Pendente"}</StatusPill>
                  </div>

                  {cat.items.length === 0 ? (
                    <p className="ov-empty-line">Nenhum item cadastrado nesta categoria.</p>
                  ) : (
                    <ul className="ov-checklist">
                      {cat.items.map((item) => {
                        const st = ITEM_STATUS[item.status] ?? { label: item.status, tone: "danger" as Tone };
                        return (
                          <li key={item.id}>
                            <div className="ov-check-row">
                              <span className="ov-check-title">{item.title}</span>
                              <StatusPill tone={st.tone}>{st.label}</StatusPill>
                            </div>
                            {item.evidenceUrl ? (
                              <span className="ov-evidence">
                                <IconDocument size={14} />
                                <a href={item.evidenceUrl} target="_blank" rel="noreferrer">
                                  Abrir evidência
                                  <span className="sr-only"> de {item.title} (abre em nova aba)</span>
                                </a>
                              </span>
                            ) : (
                              <span className="ov-evidence is-missing">
                                <IconAlert size={14} />
                                Sem evidência anexada
                              </span>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}

                  <div className="ov-panel-foot">
                    <span>
                      {cat.approvedCount} {cat.approvedCount === 1 ? "aprovado" : "aprovados"} · {cat.pendingCount}{" "}
                      {cat.pendingCount === 1 ? "pendente" : "pendentes"}
                    </span>
                    <span className="ov-code" title="Código da categoria">
                      {cat.category}
                    </span>
                  </div>
                </article>
              ))}
            </div>
          )}

          {evaluated ? <p className="ov-empty-line">Avaliado em {evaluated}.</p> : null}
        </>
      ) : null}
    </section>
  );
}

// =========================================================================
// 2. FICHA CONSOLIDADA DA OPORTUNIDADE
// =========================================================================

type Decision = "approved" | "rejected";

const DECISION_COPY: Record<Decision, { title: string; action: string; effect: string; confirm: string }> = {
  approved: {
    title: "Confirmar homologação",
    action: "Homologar a preparação do dossiê e do material de abordagem",
    effect:
      "O material fica liberado para preparação humana. Nenhuma mensagem é enviada: o envio externo continua bloqueado.",
    confirm: "Confirmar homologação",
  },
  rejected: {
    title: "Confirmar rejeição",
    action: "Rejeitar a preparação do dossiê e pedir revisão",
    effect: "A preparação fica registrada como rejeitada, com a sua justificativa na trilha de auditoria. Nada é enviado.",
    confirm: "Confirmar rejeição",
  },
};

export function ConsolidatedDossierView() {
  const [opportunities, setOpportunities] = useState<OpportunityRecord[]>([]);
  const [oppsLoading, setOppsLoading] = useState(true);
  const [oppsError, setOppsError] = useState<string | null>(null);
  const [selectedOppId, setSelectedOppId] = useState<string>("");

  const [dossier, setDossier] = useState<ConsolidatedDossier | null>(null);
  const [dossierLoading, setDossierLoading] = useState(false);
  const [dossierError, setDossierError] = useState<string | null>(null);

  const [pendingDecision, setPendingDecision] = useState<Decision | null>(null);
  const [justification, setJustification] = useState("");
  const [decisionLoading, setDecisionLoading] = useState(false);
  const [decisionError, setDecisionError] = useState<string | null>(null);
  const [decisionNotice, setDecisionNotice] = useState<string | null>(null);

  const selectId = useId();
  const justificationId = useId();
  const justificationRef = useRef<HTMLTextAreaElement | null>(null);
  const requestSeq = useRef(0);

  const loadOpportunities = useCallback(async () => {
    setOppsLoading(true);
    setOppsError(null);
    try {
      const res = await api.opportunities({ pageSize: "50" });
      setOpportunities(res.items);
      setSelectedOppId((current) => current || res.items[0]?.id || "");
    } catch (e) {
      setOppsError(errorMessage(e));
    } finally {
      setOppsLoading(false);
    }
  }, []);

  const loadDossier = useCallback(async (oppId: string) => {
    if (!oppId) return;
    const seq = ++requestSeq.current;
    setDossierLoading(true);
    setDossierError(null);
    try {
      const data = (await api.getConsolidatedDossier(oppId)) as ConsolidatedDossier;
      if (seq === requestSeq.current) setDossier(data);
    } catch (e) {
      if (seq === requestSeq.current) {
        setDossier(null);
        setDossierError(errorMessage(e));
      }
    } finally {
      if (seq === requestSeq.current) setDossierLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOpportunities();
  }, [loadOpportunities]);

  useEffect(() => {
    if (selectedOppId) void loadDossier(selectedOppId);
  }, [selectedOppId, loadDossier]);

  useEffect(() => {
    if (pendingDecision) justificationRef.current?.focus();
  }, [pendingDecision]);

  const selectOpportunity = (id: string) => {
    setSelectedOppId(id);
    setPendingDecision(null);
    setJustification("");
    setDecisionError(null);
    setDecisionNotice(null);
  };

  const openDecision = (d: Decision) => {
    setPendingDecision(d);
    setJustification("");
    setDecisionError(null);
    setDecisionNotice(null);
  };

  const confirmDecision = async () => {
    const reason = justification.trim();
    if (!selectedOppId || !pendingDecision || !reason) return;
    setDecisionLoading(true);
    setDecisionError(null);
    try {
      await api.reviewConsolidatedDossier(selectedOppId, pendingDecision, reason);
      setDecisionNotice(
        pendingDecision === "approved"
          ? "Preparação homologada e registrada na trilha. O envio externo continua bloqueado."
          : "Preparação rejeitada e registrada na trilha com a sua justificativa.",
      );
      setPendingDecision(null);
      setJustification("");
      void loadDossier(selectedOppId);
    } catch (e) {
      setDecisionError(errorMessage(e));
    } finally {
      setDecisionLoading(false);
    }
  };

  const selectedOpp = opportunities.find((o) => o.id === selectedOppId);
  const targetName =
    dossier?.subject?.company ?? selectedOpp?.company?.razaoSocial ?? selectedOpp?.id ?? "oportunidade selecionada";
  const approvalStatus = dossier?.governance?.approvalStatus;
  const alreadyApproved = approvalStatus === "approved";
  const statusInfo = approvalStatus ? APPROVAL_STATUS[approvalStatus] : null;

  return (
    <section className="ov-page" aria-labelledby="dossier-title" data-testid="dossier-view">
      <header className="ov-head">
        <div className="ov-head-text">
          <h2 id="dossier-title">Ficha consolidada da oportunidade</h2>
          <p className="ov-lede">
            Tudo o que os agentes reuniram sobre uma oportunidade, em um lugar, para a revisão humana: fatos verificados,
            inferências, recomendações e o rascunho de abordagem.
          </p>
          <TraceCodes codes={[["Onda", "13"], ["Entregas", "G176 a G178"], ["Fase", "05"]]} />
        </div>
        {opportunities.length > 0 ? (
          <div className="ov-head-aside">
            <div className="ov-select-field">
              <label htmlFor={selectId}>Oportunidade</label>
              <select
                id={selectId}
                className="ov-input"
                value={selectedOppId}
                onChange={(e) => selectOpportunity(e.target.value)}
              >
                {opportunities.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.company?.razaoSocial ?? o.id} · {stageLabel(o.stage)}
                  </option>
                ))}
              </select>
            </div>
          </div>
        ) : null}
      </header>

      {decisionNotice ? (
        <div className="ov-callout is-ok" role="status">
          <IconShield size={18} />
          <p className="ov-callout-title">{decisionNotice}</p>
          <button type="button" className="btn text-btn small ov-callout-dismiss" onClick={() => setDecisionNotice(null)}>
            Fechar aviso
          </button>
        </div>
      ) : null}

      {oppsLoading ? (
        <LoadingState label="Carregando oportunidades…" />
      ) : oppsError ? (
        <ErrorState
          title="Não foi possível carregar as oportunidades"
          message={oppsError}
          onRetry={() => void loadOpportunities()}
        />
      ) : opportunities.length === 0 ? (
        <EmptyState
          title="Nenhuma oportunidade aberta"
          description="Quando uma empresa ou lead virar oportunidade no pipeline, a ficha consolidada aparece aqui."
        />
      ) : dossierLoading && !dossier ? (
        <LoadingState label="Carregando a ficha da oportunidade…" />
      ) : dossierError ? (
        <ErrorState
          title="Não foi possível carregar a ficha desta oportunidade"
          message={dossierError}
          onRetry={() => void loadDossier(selectedOppId)}
        />
      ) : !dossier ? (
        <EmptyState
          title="Ficha ainda não gerada"
          description="Esta oportunidade ainda não tem uma ficha consolidada."
        />
      ) : (
        <div className="ov-split" aria-busy={dossierLoading}>
          <div className="ov-stack">
            <div className="ov-grid">
              <article className="ov-panel" aria-labelledby="dossier-subject">
                <div className="ov-panel-head">
                  <h3 id="dossier-subject">
                    {dossier.subject?.targetType === "voluntary_lead" ? "Lead prospectado" : "Empresa prospectada"}
                  </h3>
                  <StatusPill tone={dossier.subject?.consentGiven ? "ok" : "danger"}>
                    {dossier.subject?.consentGiven ? "Consentimento registrado" : "Sem consentimento registrado"}
                  </StatusPill>
                </div>
                <dl className="ov-meta">
                  <dt>Razão social</dt>
                  <dd>{dossier.subject?.company ?? "Não informada"}</dd>
                  {dossier.subject?.cnpj ? (
                    <>
                      <dt>CNPJ</dt>
                      <dd className="is-num">{dossier.subject.cnpj}</dd>
                    </>
                  ) : null}
                  <dt>Contato</dt>
                  <dd>{dossier.subject?.name ?? "Não informado"}</dd>
                  <dt>E-mail</dt>
                  <dd>{dossier.subject?.email ?? "Não informado"}</dd>
                  <dt>Telefone</dt>
                  <dd>{dossier.subject?.phone ?? "Não informado"}</dd>
                  <dt>Origem</dt>
                  <dd>{dossier.subject?.source ?? "Não informada"}</dd>
                  <dt>Aviso de privacidade</dt>
                  <dd className="is-num">{dossier.subject?.privacyVersion ?? "Não registrado"}</dd>
                </dl>
              </article>

              <article className="ov-panel" aria-labelledby="dossier-icp">
                <div className="ov-panel-head">
                  <h3 id="dossier-icp">Aderência ao perfil de cliente ideal</h3>
                </div>
                <div className="ov-head-aside" style={{ marginBottom: 14 }}>
                  <div className="ov-figure">
                    <span className="ov-figure-label">Aderência</span>
                    <span className="ov-figure-value">{dossier.icp?.score ?? 0}/100</span>
                  </div>
                  <div className="ov-figure">
                    <span className="ov-figure-label">Prioridade</span>
                    <span className="ov-figure-value" style={{ fontSize: 20 }}>
                      {PRIORITY_LABEL[dossier.icp?.priority ?? ""] ?? dossier.icp?.priority ?? "Não definida"}
                    </span>
                  </div>
                </div>
                <dl className="ov-meta" style={{ marginBottom: 12 }}>
                  <dt>Perfil</dt>
                  <dd>
                    {dossier.icp?.profileName ?? "Não informado"}
                    {dossier.icp?.version != null ? <span className="ov-code"> · versão {dossier.icp.version}</span> : null}
                  </dd>
                </dl>
                <h4 style={{ margin: "0 0 6px", fontSize: 13 }}>Critérios atendidos</h4>
                <ItemList items={dossier.icp?.matchedInclusions} empty="Nenhum critério atendido registrado." />
                {dossier.icp?.gaps && dossier.icp.gaps.length > 0 ? (
                  <>
                    <h4 style={{ margin: "12px 0 6px", fontSize: 13 }}>Lacunas</h4>
                    <ItemList items={dossier.icp.gaps} empty="" />
                  </>
                ) : null}
              </article>
            </div>

            <article className="ov-panel" aria-labelledby="dossier-diagnosis">
              <div className="ov-panel-head">
                <h3 id="dossier-diagnosis">Diagnóstico dos agentes</h3>
                <span style={{ display: "inline-flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                  {dossier.meridianDiagnosis?.simulated ? <StatusPill tone="info">Simulado</StatusPill> : null}
                  {dossier.meridianDiagnosis?.model ? (
                    <span className="ov-code">{dossier.meridianDiagnosis.model}</span>
                  ) : null}
                </span>
              </div>
              <div className="ov-columns">
                <div>
                  <h4>Fatos verificados</h4>
                  <ItemList items={dossier.structuredQualification?.facts} empty="Nenhum fato registrado." />
                </div>
                <div>
                  <h4>Inferências</h4>
                  <ItemList items={dossier.structuredQualification?.inferences} empty="Nenhuma inferência registrada." />
                </div>
                <div>
                  <h4>Recomendações</h4>
                  <ItemList
                    items={dossier.structuredQualification?.recommendations}
                    empty="Nenhuma recomendação registrada."
                  />
                </div>
              </div>
            </article>

            <article className="ov-panel" aria-labelledby="dossier-draft">
              <div className="ov-panel-head">
                <h3 id="dossier-draft">Rascunho de abordagem</h3>
                <span className="ov-code">
                  Canal: {CHANNEL_LABEL[dossier.beaconOutreach?.channel ?? ""] ?? dossier.beaconOutreach?.channel ?? "não definido"}
                </span>
              </div>
              {dossier.beaconOutreach?.text || dossier.beaconOutreach?.subject ? (
                <div className="ov-draft">
                  {dossier.beaconOutreach?.subject ? (
                    <p className="ov-draft-subject">Assunto: {dossier.beaconOutreach.subject}</p>
                  ) : null}
                  {dossier.beaconOutreach?.text ? <p className="ov-draft-body">{dossier.beaconOutreach.text}</p> : null}
                </div>
              ) : (
                <p className="ov-empty-line">Nenhum rascunho preparado para esta oportunidade.</p>
              )}
              <h4 style={{ margin: "16px 0 6px", fontSize: 13 }}>Alegações aprovadas usadas no rascunho</h4>
              <ItemList items={dossier.beaconOutreach?.approvedClaims} empty="Nenhuma alegação aprovada vinculada." />
              {dossier.beaconOutreach?.pendingClaims && dossier.beaconOutreach.pendingClaims.length > 0 ? (
                <div style={{ marginTop: 12 }}>
                  <Callout tone="warn" title="Alegações sem validação: não podem ser usadas">
                    <ul>
                      {dossier.beaconOutreach.pendingClaims.map((c, i) => (
                        <li key={i}>{c}</li>
                      ))}
                    </ul>
                  </Callout>
                </div>
              ) : null}
            </article>
          </div>

          <aside className="ov-panel ov-decision" aria-labelledby="dossier-governance">
            <div className="ov-panel-head" style={{ marginBottom: 0 }}>
              <h3 id="dossier-governance">Decisão do supervisor</h3>
              {statusInfo ? <StatusPill tone={statusInfo.tone}>{statusInfo.label}</StatusPill> : null}
            </div>

            <dl className="ov-meta">
              <dt>Próxima ação</dt>
              <dd>{dossier.pledgeCommitments?.nextAction ?? "Não definida"}</dd>
              <dt>Execuções</dt>
              <dd className="is-num">{numberFmt.format(dossier.costsAndDuration?.runsCount ?? 0)}</dd>
              <dt>Duração total</dt>
              <dd className="is-num">{numberFmt.format(dossier.costsAndDuration?.totalDurationMs ?? 0)} ms</dd>
              <dt>Custo</dt>
              <dd className="is-num">{numberFmt.format(dossier.costsAndDuration?.totalCostUnits ?? 0)} unidades</dd>
            </dl>

            <Callout tone="info" title="Envio externo bloqueado">
              <p>
                Homologar autoriza só a preparação do material. Qualquer envio ou contato externo exige uma aprovação
                humana própria.
              </p>
            </Callout>

            {dossier.governance?.blockers && dossier.governance.blockers.length > 0 ? (
              <Callout tone="warn" title="Pontos de atenção antes de decidir">
                <ul>
                  {dossier.governance.blockers.map((b, i) => (
                    <li key={i}>{b}</li>
                  ))}
                </ul>
              </Callout>
            ) : null}

            {pendingDecision ? (
              <form
                className="ov-confirm"
                aria-labelledby={`${justificationId}-title`}
                onSubmit={(e) => {
                  e.preventDefault();
                  void confirmDecision();
                }}
              >
                <h4 id={`${justificationId}-title`}>{DECISION_COPY[pendingDecision].title}</h4>
                <dl className="ov-meta">
                  <dt>Ação</dt>
                  <dd>{DECISION_COPY[pendingDecision].action}</dd>
                  <dt>Destino</dt>
                  <dd>{targetName}</dd>
                  <dt>Efeito esperado</dt>
                  <dd>{DECISION_COPY[pendingDecision].effect}</dd>
                </dl>
                <div className="ov-select-field">
                  <label htmlFor={justificationId}>Sua justificativa (obrigatória)</label>
                  <textarea
                    id={justificationId}
                    ref={justificationRef}
                    className="ov-input"
                    value={justification}
                    onChange={(e) => setJustification(e.target.value)}
                    required
                    aria-describedby={`${justificationId}-hint`}
                  />
                  <p className="ov-field-hint" id={`${justificationId}-hint`}>
                    Fica registrada na trilha de auditoria junto com a decisão.
                  </p>
                </div>
                {decisionError ? (
                  <ErrorState variant="compact" title="A decisão não foi registrada" message={decisionError} />
                ) : null}
                <div className="ov-decision-actions">
                  <button
                    type="submit"
                    className={`btn small ${pendingDecision === "rejected" ? "danger" : ""}`}
                    disabled={decisionLoading || justification.trim().length === 0}
                  >
                    {decisionLoading ? "Registrando…" : DECISION_COPY[pendingDecision].confirm}
                  </button>
                  <button
                    type="button"
                    className="btn secondary small"
                    onClick={() => setPendingDecision(null)}
                    disabled={decisionLoading}
                  >
                    Cancelar
                  </button>
                </div>
              </form>
            ) : (
              <div className="ov-decision-actions">
                <button
                  type="button"
                  className="btn small"
                  onClick={() => openDecision("approved")}
                  disabled={alreadyApproved}
                >
                  {alreadyApproved ? "Preparação já homologada" : "Homologar preparação"}
                </button>
                <button
                  type="button"
                  className="btn secondary small"
                  onClick={() => openDecision("rejected")}
                  disabled={alreadyApproved}
                >
                  Rejeitar e pedir revisão
                </button>
              </div>
            )}

            {dossier.governance?.approvalId ? (
              <TraceCodes
                codes={[
                  ["Aprovação", dossier.governance.approvalId],
                  ["Oportunidade", dossier.opportunityId],
                ]}
              />
            ) : null}
          </aside>
        </div>
      )}
    </section>
  );
}

function ItemList({ items, empty }: { items: string[] | undefined; empty: string }) {
  if (!items || items.length === 0) return empty ? <p className="ov-empty-line">{empty}</p> : null;
  return (
    <ul className="ov-list">
      {items.map((it, i) => (
        <li key={i}>{it}</li>
      ))}
    </ul>
  );
}

// =========================================================================
// 3. MÉTRICAS DO PILOTO
// =========================================================================

export function PilotMetricsView() {
  const [metrics, setMetrics] = useState<PilotMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = (await api.getPilotMetrics()) as PilotMetrics;
      setMetrics(data);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const meetings = metrics?.meetingsHeld;
  const meetingsInfo = MEETINGS_STATUS[meetings?.status ?? "absent"] ?? MEETINGS_STATUS.absent!;
  const funnel: Array<{ label: string; value: number; note: string }> = metrics
    ? [
        { label: "Leads recebidos", value: metrics.leadsReceived, note: "Sintéticos, com consentimento" },
        { label: "Leads qualificados", value: metrics.leadsQualified, note: "Aderência ao perfil avaliada" },
        { label: "Empresas mapeadas", value: metrics.targetCompaniesIdentified, note: "Aprovadas na prospecção" },
        { label: "Oportunidades abertas", value: metrics.opportunitiesOpened, note: "No pipeline" },
        { label: "Abordagens preparadas", value: metrics.outreachPrepared, note: "Rascunhos prontos" },
        { label: "Abordagens homologadas", value: metrics.outreachApproved, note: "Com decisão humana" },
        { label: "Reuniões propostas", value: metrics.meetingsProposed, note: "Retorno planejado" },
        { label: "Reuniões realizadas", value: meetings?.count ?? 0, note: `Estado: ${meetingsInfo.label.toLowerCase()}` },
      ]
    : [];

  const stages = Object.entries(metrics?.stageConversion ?? {});
  const maxStage = Math.max(1, ...stages.map(([, n]) => n));
  const isSimulated = metrics?.dataHonesty?.simulated ?? true;
  const realDispatches = metrics?.dataHonesty?.externalDispatchesReal === true;

  return (
    <section className="ov-page" aria-labelledby="pilot-title" data-testid="pilot-metrics-view">
      <header className="ov-head">
        <div className="ov-head-text">
          <h2 id="pilot-title">Métricas do piloto supervisionado</h2>
          <p className="ov-lede">
            Do lead recebido à reunião realizada, contado a partir dos registros do sistema. Nenhuma reunião ou receita é
            inventada para preencher a tela.
          </p>
          <TraceCodes codes={[["Onda", "13"], ["Entrega", "G180"], ["Fase", "06"]]} />
        </div>
        {metrics ? (
          <div className="ov-head-aside">
            <StatusPill tone={isSimulated ? "info" : "ok"}>{isSimulated ? "Dados simulados" : "Dados reais"}</StatusPill>
            <StatusPill tone={realDispatches ? "danger" : "neutral"}>
              {realDispatches ? "Há envios externos reais" : "Nenhum envio externo real"}
            </StatusPill>
          </div>
        ) : null}
      </header>

      {loading && !metrics ? (
        <LoadingState label="Carregando as métricas do piloto…" />
      ) : error && !metrics ? (
        <ErrorState title="Não foi possível carregar as métricas" message={error} onRetry={() => void loadData()} />
      ) : metrics ? (
        <>
          {error ? (
            <ErrorState variant="compact" title="A atualização falhou" message={error} onRetry={() => void loadData()} />
          ) : null}

          <section aria-labelledby="pilot-funnel-title" className="ov-stack" style={{ gap: 12 }}>
            <h3 id="pilot-funnel-title" style={{ margin: 0, fontSize: 15 }}>
              Funil do piloto
            </h3>
            <ol className="ov-funnel">
              {funnel.map((step, i) => (
                <li key={step.label}>
                  <span className="ov-funnel-step" aria-hidden="true">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span className="ov-funnel-label">{step.label}</span>
                  <span className="ov-funnel-value">{numberFmt.format(step.value)}</span>
                  <span className="ov-funnel-note">{step.note}</span>
                </li>
              ))}
            </ol>
          </section>

          <div className="ov-grid">
            <article className="ov-panel" aria-labelledby="pilot-stages-title">
              <div className="ov-panel-head">
                <h3 id="pilot-stages-title">Oportunidades por etapa</h3>
              </div>
              {stages.length === 0 ? (
                <p className="ov-empty-line">Nenhuma oportunidade registrada.</p>
              ) : (
                <ul className="ov-bars">
                  {stages.map(([stage, count]) => (
                    <li key={stage} className={`ov-bar-row ${count === 0 ? "is-zero" : ""}`}>
                      <span title={stage}>{stageLabel(stage)}</span>
                      <span className="ov-bar-track" aria-hidden="true">
                        <span className="ov-bar-fill" style={{ display: "block", width: `${(count / maxStage) * 100}%` }} />
                      </span>
                      <span className="ov-bar-count">{count}</span>
                    </li>
                  ))}
                </ul>
              )}
            </article>

            <article className="ov-panel" aria-labelledby="pilot-ai-title">
              <div className="ov-panel-head">
                <h3 id="pilot-ai-title">Consumo de IA e aprovações</h3>
              </div>
              <dl className="ov-meta">
                <dt>Modo de operação</dt>
                <dd className="is-num">{metrics.aiConsumption?.mode ?? "Não informado"}</dd>
                <dt>Tokens consumidos</dt>
                <dd className="is-num">{numberFmt.format(metrics.aiConsumption?.totalTokens ?? 0)}</dd>
                <dt>Custo total</dt>
                <dd className="is-num">{numberFmt.format(metrics.aiConsumption?.totalCostUnits ?? 0)} unidades</dd>
                <dt>Aprovações pendentes</dt>
                <dd className="is-num">{numberFmt.format(metrics.pendingApprovalsCount ?? 0)}</dd>
              </dl>
              {metrics.dataHonesty?.notes ? (
                <div style={{ marginTop: 16 }}>
                  <Callout tone="info" title="Compromisso de honestidade dos dados">
                    <p>{metrics.dataHonesty.notes}</p>
                  </Callout>
                </div>
              ) : null}
            </article>
          </div>
        </>
      ) : null}
    </section>
  );
}
