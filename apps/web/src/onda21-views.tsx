import { useState } from "react";
import { useAsync } from "./hooks";
import { api, getAuthToken } from "./api";

/**
 * Views da Onda 21/22 (ABS04): Analytics (funil, cohort, tempo por estágio,
 * exportação), Cadência e LGPD/consentimento.
 *
 * Todos os números vêm dos endpoints novos — nada é inventado aqui. Estados
 * vazios mostram "sem dados" em vez de zero fingido de outra fonte.
 */

export interface FunnelStages {
  imported: number;
  reviewed: number;
  approved: number;
  promoted: number;
  contacted: number;
  responded: number;
}

export interface UsageAggregate {
  calls: number;
  simulatedCalls: number;
  realCalls: number;
  tokensInSimulated: number;
  tokensInReal: number;
  tokensOutSimulated: number;
  tokensOutReal: number;
  costUnitsReal: number;
  costUnitsSimulated: number;
  avgDurationMs: number | null;
  success: number;
  failure: number;
  blocked: number;
}

export interface FunnelReport {
  workspaceId: string;
  generatedAt: string;
  stages: FunnelStages;
  conversions: Record<string, number | null>;
  byOrigin: Record<string, FunnelStages>;
  byFonte: Record<string, FunnelStages>;
  byAgent: Record<string, UsageAggregate>;
  byProvider: Record<string, UsageAggregate>;
  usageTotals: UsageAggregate;
  unattributed: { contacted: number; responded: number };
}

export interface CohortWeek {
  weekStart: string;
  promoted: number;
  contacted: number;
  responded: number;
  conversionContacted: number | null;
  conversionResponded: number | null;
}

export interface StageTime {
  stage: string;
  n: number;
  avgMs: number | null;
  medianMs: number | null;
  minMs: number | null;
  maxMs: number | null;
  openIntervals: number;
}

export interface WeeklyCadenceReport {
  weekStart: string;
  weekEnd: string;
  enrolled: number;
  byState: Record<string, number>;
  scheduledThisWeek: number;
  dueThisWeek: number;
  suppressed: number;
  draftsBlockedByOptOut: number;
}

export interface CadenceRow {
  id: string;
  opportunityId: string;
  leadId?: string;
  state: string;
  nextFollowUpAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface RetentionPolicyRow {
  dataType: string;
  retentionDays: number | null;
}

export interface PurgeRow {
  id: string;
  dataType: string;
  purgedCount: number;
  actor: string;
  reason: string;
  occurredAt: string;
}

export interface ConsentRow {
  id: string;
  channel: string;
  granted: boolean;
  seq: number;
  createdAt: string;
}

export interface WorkspaceConfigRow {
  workspaceId: string;
  icpProfileId?: string;
  tariffsVersion?: string;
  allowedProviders: string[];
  budgets: { dailyUnits?: number; monthlyUnits?: number };
  updatedBy: string;
  updatedAt: string;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="card" style={{ marginBottom: 16 }}>
      <h2>{title}</h2>
      {children}
    </section>
  );
}

function pct(v: number | null): string {
  return v === null ? "—" : `${(v * 100).toFixed(1)}%`;
}

function msToHours(ms: number | null): string {
  if (ms === null) return "—";
  return `${(ms / 3600000).toFixed(1)}h`;
}

function simulatedBadge(a: UsageAggregate): React.ReactNode {
  if (a.simulatedCalls > 0 && a.realCalls === 0) return <span className="badge gold">SIMULADO</span>;
  if (a.simulatedCalls > 0) return <span className="badge gold">misto (sim+real)</span>;
  return <span className="badge green">real</span>;
}

async function downloadExport(): Promise<void> {
  const token = getAuthToken();
  const res = await fetch("/api/analytics/export?format=csv", {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    credentials: "include",
  });
  if (!res.ok) throw new Error(`exportação falhou: HTTP ${res.status}`);
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "bgo-relatorio-executivo.csv";
  a.click();
  URL.revokeObjectURL(url);
}

export function AnalyticsView() {
  const funnel = useAsync(() => api.analyticsFunnel());
  const cohort = useAsync(() => api.analyticsCohort());
  const stageTimes = useAsync(() => api.analyticsStageTimes());
  const [exportError, setExportError] = useState<string | null>(null);

  const f = funnel.data?.funnel;
  const stages: [keyof FunnelStages, string][] = [
    ["imported", "Importadas"],
    ["reviewed", "Revisadas"],
    ["approved", "Aprovadas"],
    ["promoted", "Promovidas"],
    ["contacted", "Contatadas"],
    ["responded", "Respondidas"],
  ];
  const max = f?.stages.imported ?? 0;

  return (
    <div>
      {funnel.data && !funnel.data.reconciliation.ok && (
        <div className="card" style={{ marginBottom: 16, borderColor: "var(--danger)" }}>
          <strong>Os números não reconciliam com as fontes.</strong>{" "}
          <span className="muted">{funnel.data.reconciliation.mismatches.join("; ")}</span>
        </div>
      )}
      <Section title="Funil comercial (Onda 21)">
        {funnel.loading && <p className="muted">Carregando…</p>}
        {funnel.error && <p className="muted">Erro: {funnel.error}</p>}
        {f && (
          <>
            <p className="muted">
              Workspace <span className="mono">{f.workspaceId}</span> · gerado em{" "}
              {new Date(f.generatedAt).toLocaleString("pt-BR")} · conversão importadas → respondidas:{" "}
              {pct(f.conversions.importedToResponded ?? null)}
            </p>
            {stages.map(([key, label]) => {
              const v = f.stages[key];
              const width = max === 0 ? 0 : Math.round((v / max) * 100);
              return (
                <div key={key} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                  <div style={{ width: 110 }}>{label}</div>
                  <div style={{ flex: 1, background: "var(--surface-alt)", height: 18, borderRadius: 4 }}>
                    <div
                      data-testid={`funnel-bar-${key}`}
                      style={{ width: `${width}%`, background: "var(--cyan)", height: 18, borderRadius: 4 }}
                    />
                  </div>
                  <div style={{ width: 48, textAlign: "right" }}>
                    <b>{v}</b>
                  </div>
                </div>
              );
            })}
            <p className="muted">
              Contatos/respondidas sem oportunidade vinculada (só lead): {f.unattributed.contacted} /{" "}
              {f.unattributed.responded} — contam no funil, sem atribuição de origem.
            </p>
            <button
              className="btn"
              data-testid="analytics-export-csv"
              onClick={() => {
                setExportError(null);
                downloadExport().catch((e) => setExportError((e as Error).message));
              }}
            >
              Baixar relatório executivo (CSV)
            </button>
            {exportError && <p className="muted">Erro: {exportError}</p>}
          </>
        )}
      </Section>

      <Section title="Por origem">
        {f && (
          <div className="table-wrap">
            <table data-testid="analytics-by-origin">
              <thead>
                <tr>
                  <th>Origem</th>
                  <th>Importadas</th>
                  <th>Revisadas</th>
                  <th>Aprovadas</th>
                  <th>Promovidas</th>
                  <th>Contatadas</th>
                  <th>Respondidas</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(f.byOrigin).map(([origin, v]) => (
                  <tr key={origin}>
                    <td>{origin}</td>
                    <td>{v.imported}</td>
                    <td>{v.reviewed}</td>
                    <td>{v.approved}</td>
                    <td>{v.promoted}</td>
                    <td>{v.contacted}</td>
                    <td>{v.responded}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <div className="grid cols-2">
        <Section title="Por agente de IA">
          {f && (
            <div className="table-wrap">
              <table data-testid="analytics-by-agent">
                <thead>
                  <tr>
                    <th>Agente</th>
                    <th>Chamadas</th>
                    <th>Sim / Real</th>
                    <th>Custo real (units)</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(f.byAgent).map(([agent, v]) => (
                    <tr key={agent}>
                      <td>{agent}</td>
                      <td>{v.calls}</td>
                      <td>
                        {v.simulatedCalls} / {v.realCalls}
                      </td>
                      <td>{v.costUnitsReal}</td>
                      <td>{simulatedBadge(v)}</td>
                    </tr>
                  ))}
                  {Object.keys(f.byAgent).length === 0 && (
                    <tr>
                      <td colSpan={5} className="muted">
                        Sem chamadas de IA registradas.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </Section>
        <Section title="Por provider de IA">
          {f && (
            <div className="table-wrap">
              <table data-testid="analytics-by-provider">
                <thead>
                  <tr>
                    <th>Provider</th>
                    <th>Chamadas</th>
                    <th>Sim / Real</th>
                    <th>Custo real (units)</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(f.byProvider).map(([provider, v]) => (
                    <tr key={provider}>
                      <td>{provider}</td>
                      <td>{v.calls}</td>
                      <td>
                        {v.simulatedCalls} / {v.realCalls}
                      </td>
                      <td>{v.costUnitsReal}</td>
                      <td>{simulatedBadge(v)}</td>
                    </tr>
                  ))}
                  {Object.keys(f.byProvider).length === 0 && (
                    <tr>
                      <td colSpan={5} className="muted">
                        Sem chamadas de IA registradas.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </Section>
      </div>

      <div className="grid cols-2">
        <Section title="Cohort semanal de promoções">
          {cohort.loading && <p className="muted">Carregando…</p>}
          {cohort.error && <p className="muted">Erro: {cohort.error}</p>}
          {cohort.data && (
            <div className="table-wrap">
              <table data-testid="analytics-cohort">
                <thead>
                  <tr>
                    <th>Semana</th>
                    <th>Promovidas</th>
                    <th>Contatadas</th>
                    <th>Respondidas</th>
                    <th>Conv. contato</th>
                    <th>Conv. resposta</th>
                  </tr>
                </thead>
                <tbody>
                  {cohort.data.cohorts.map((c) => (
                    <tr key={c.weekStart}>
                      <td>{c.weekStart}</td>
                      <td>{c.promoted}</td>
                      <td>{c.contacted}</td>
                      <td>{c.responded}</td>
                      <td>{pct(c.conversionContacted)}</td>
                      <td>{pct(c.conversionResponded)}</td>
                    </tr>
                  ))}
                  {cohort.data.cohorts.length === 0 && (
                    <tr>
                      <td colSpan={6} className="muted">
                        Sem promoções registradas.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </Section>
        <Section title="Tempo médio por estágio">
          {stageTimes.loading && <p className="muted">Carregando…</p>}
          {stageTimes.error && <p className="muted">Erro: {stageTimes.error}</p>}
          {stageTimes.data && (
            <div className="table-wrap">
              <table data-testid="analytics-stage-times">
                <thead>
                  <tr>
                    <th>Estágio</th>
                    <th>Intervalos</th>
                    <th>Média</th>
                    <th>Mediana</th>
                    <th>Abertos</th>
                  </tr>
                </thead>
                <tbody>
                  {stageTimes.data.stageTimes.map((t) => (
                    <tr key={t.stage}>
                      <td>{t.stage}</td>
                      <td>{t.n}</td>
                      <td>{msToHours(t.avgMs)}</td>
                      <td>{msToHours(t.medianMs)}</td>
                      <td>{t.openIntervals}</td>
                    </tr>
                  ))}
                  {stageTimes.data.stageTimes.length === 0 && (
                    <tr>
                      <td colSpan={5} className="muted">
                        Sem transições registradas.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </Section>
      </div>
    </div>
  );
}

export function CadenceLgpdView() {
  const report = useAsync(() => api.cadenceReport());
  const cadences = useAsync(async () => {
    const [list, opps] = await Promise.all([
      api.cadences(),
      api.opportunities({ pageSize: "200" }),
    ]);
    const withCadence = new Set(list.cadences.map((c) => c.opportunityId));
    return {
      rows: list.cadences,
      withoutCadence: opps.items.filter((o) => !withCadence.has(o.id)).length,
    };
  });
  const retention = useAsync(() => api.privacyRetention());
  const purges = useAsync(() => api.privacyPurges());
  const config = useAsync(() => api.workspaceConfig());
  const leads = useAsync(() => api.leads());
  const [selectedLead, setSelectedLead] = useState<string>("");
  const consent = useAsync(() => (selectedLead ? api.leadConsent(selectedLead) : Promise.resolve(null)), [selectedLead]);

  return (
    <div>
      <Section title="Relatório semanal de cadência (Onda 19)">
        {report.loading && <p className="muted">Carregando…</p>}
        {report.error && <p className="muted">Erro: {report.error}</p>}
        {report.data && (
          <p className="muted">
            Semana {report.data.weekStart.slice(0, 10)} → {report.data.weekEnd.slice(0, 10)} · inscritas:{" "}
            {report.data.enrolled} · agendadas na semana: {report.data.scheduledThisWeek} · vencem na semana:{" "}
            {report.data.dueThisWeek} · suprimidas: {report.data.suppressed} · rascunhos bloqueados por opt-out:{" "}
            {report.data.draftsBlockedByOptOut}
          </p>
        )}
      </Section>

      <Section title="Cadências por oportunidade">
        {cadences.loading && <p className="muted">Carregando…</p>}
        {cadences.error && <p className="muted">Erro: {cadences.error}</p>}
        {cadences.data && (
          <>
            <p className="muted">
              {cadences.data.rows.length} cadência(s) inscrita(s) · {cadences.data.withoutCadence} oportunidade(s)
              sem cadência.
            </p>
            <div className="table-wrap">
              <table data-testid="cadence-list">
                <thead>
                  <tr>
                    <th>Oportunidade</th>
                    <th>Estado</th>
                    <th>Próximo follow-up</th>
                  </tr>
                </thead>
                <tbody>
                  {cadences.data.rows.map((c) => (
                    <tr key={c.id}>
                      <td className="mono muted">{c.opportunityId.slice(0, 12)}…</td>
                      <td>
                        <span className="badge cyan">{c.state}</span>
                      </td>
                      <td>{c.nextFollowUpAt ? new Date(c.nextFollowUpAt).toLocaleString("pt-BR") : "—"}</td>
                    </tr>
                  ))}
                  {cadences.data.rows.length === 0 && (
                    <tr>
                      <td colSpan={3} className="muted">
                        Sem cadências inscritas.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Section>

      <Section title="Consentimento / LGPD (Onda 20)">
        <p className="muted">
          Selecione um lead para ver o consentimento por canal (último registro e histórico). A
          exclusão/anonimização é feita pela API com auditoria — esta tela só lê.
        </p>
        <select
          data-testid="lgpd-lead-select"
          value={selectedLead}
          onChange={(e) => setSelectedLead(e.target.value)}
          style={{ marginBottom: 12 }}
        >
          <option value="">— selecionar lead —</option>
          {(leads.data ?? []).map((l) => (
            <option key={l.id} value={l.id}>
              {l.name ?? l.email ?? l.id} ({l.status})
            </option>
          ))}
        </select>
        {consent.data && (
          <div className="table-wrap">
            <table data-testid="lgpd-consent">
              <thead>
                <tr>
                  <th>Canal</th>
                  <th>Consentido</th>
                  <th>Seq</th>
                  <th>Em</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(consent.data.latest).map(([channel, rec]) => (
                  <tr key={channel}>
                    <td>{channel}</td>
                    <td>{rec.granted ? "sim" : "não"}</td>
                    <td>{rec.seq}</td>
                    <td>{new Date(rec.createdAt).toLocaleString("pt-BR")}</td>
                  </tr>
                ))}
                {Object.keys(consent.data.latest).length === 0 && (
                  <tr>
                    <td colSpan={4} className="muted">
                      Sem registros de consentimento para este lead.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <div className="grid cols-2">
        <Section title="Retenção configurada">
          {retention.data && (
            <div className="table-wrap">
              <table data-testid="lgpd-retention">
                <thead>
                  <tr>
                    <th>Tipo de dado</th>
                    <th>Retenção (dias)</th>
                  </tr>
                </thead>
                <tbody>
                  {retention.data.policies.map((p) => (
                    <tr key={p.dataType}>
                      <td>{p.dataType}</td>
                      <td>{p.retentionDays === null ? "legal (nunca purga)" : p.retentionDays}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Section>
        <Section title="Purges auditados">
          {purges.data && (
            <div className="table-wrap">
              <table data-testid="lgpd-purges">
                <thead>
                  <tr>
                    <th>Tipo</th>
                    <th>Qtd.</th>
                    <th>Em</th>
                  </tr>
                </thead>
                <tbody>
                  {purges.data.purges.map((p) => (
                    <tr key={p.id}>
                      <td>{p.dataType}</td>
                      <td>{p.purgedCount}</td>
                      <td>{new Date(p.occurredAt).toLocaleString("pt-BR")}</td>
                    </tr>
                  ))}
                  {purges.data.purges.length === 0 && (
                    <tr>
                      <td colSpan={3} className="muted">
                        Nenhum purge registrado.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </Section>
      </div>

      <Section title="Config do workspace (Onda 22)">
        {config.data && (
          <p className="muted">
            Providers permitidos:{" "}
            {config.data.config.allowedProviders.length === 0
              ? "todos (sem restrição)"
              : config.data.config.allowedProviders.join(", ")}{" "}
            · orçamento diário: {config.data.config.budgets.dailyUnits ?? "sem teto"} units · mensal:{" "}
            {config.data.config.budgets.monthlyUnits ?? "sem teto"} units · atualizado por{" "}
            {config.data.config.updatedBy}
          </p>
        )}
      </Section>
    </div>
  );
}
