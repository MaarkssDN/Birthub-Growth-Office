import { useState, useEffect } from "react";
import {
  api,
  type AgentTaskResult,
  type AiProviderTestResult,
  type MeridianDiagnosisResult,
} from "./api";
import type { AiInferenceLog, AiProviderInfo, AiProviderRegistry } from "@bgo/contracts";
import { PROVIDER_VISUAL_STATE, providerVisualStateForStatus, type ProviderVisualState } from "@bgo/ui";

/** Alias local: o mapeamento canônico vive em @bgo/ui (testado em unidade). */
export const providerVisualState = providerVisualStateForStatus;

/** Resumo de handoff do provedor — só fatos vindos de /api/ai/providers + teste local. */
export function providerHandoff(p: ProviderItem, visual: ProviderVisualState, verifiedAt: string | null): Record<string, unknown> {
  return {
    providerId: p.id,
    name: p.name,
    type: p.type,
    visualState: visual,
    visualLabel: PROVIDER_VISUAL_STATE[visual].label,
    status: p.status,
    isLocal: p.isLocal,
    costTier: p.costTier,
    model: p.model,
    availableModels: p.availableModels,
    priority: p.priority,
    privacyTier: p.privacyTier,
    capabilitiesVerified: verifiedAt !== null,
    capabilitiesVerifiedAt: verifiedAt,
    note: "Capacidades só são 'verificadas' após um teste de conexão com sucesso nesta sessão; caso contrário, 'não verificadas'.",
  };
}

/**
 * ABS07-T05: os tipos locais eram aproximações mais estreitas que o
 * contrato (hardwareInfo sem campos opcionais) e divergiam de
 * GET /api/ai/providers. Usar os tipos canônicos de @bgo/contracts.
 */
export type ProviderItem = AiProviderInfo;
export type RegistryResponse = AiProviderRegistry;

export function AiProvidersView() {
  const [registry, setRegistry] = useState<RegistryResponse | null>(null);
  const [history, setHistory] = useState<AiInferenceLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<({ providerId: string } & AiProviderTestResult) | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  // NEXUS N09-T07: capacidades só contam como verificadas após teste com sucesso nesta sessão.
  const [verifiedAt, setVerifiedAt] = useState<Record<string, string>>({});

  // Estado do sandbox de diagnóstico
  const [diagLeadName, setDiagLeadName] = useState("Logística Express Brasil S.A.");
  const [diagCompany, setDiagCompany] = useState("Logística Express");
  const [diagInterest, setDiagInterest] = useState("Otimização de rotas e esteira de automação comercial");
  const [diagProvider, setDiagProvider] = useState<string>("");
  const [runningDiag, setRunningDiag] = useState(false);
  const [diagResult, setDiagResult] = useState<MeridianDiagnosisResult | null>(null);

  // Sandbox de tarefas dos demais agentes (Onda 15)
  const AGENT_TASKS = [
    { id: "scout", label: "Scout — pesquisa de sinais", defaultInput: '{"company":"Empresa Exemplo","contexto":"empresa de logística em SP"}' },
    { id: "beacon", label: "Beacon — rascunho de abordagem", defaultInput: '{"lead":{"name":"Contato","company":"Empresa"},"claims":["claim-aprovado-1"]}' },
    { id: "relay", label: "Relay — plano de tarefas", defaultInput: '{"mission":"Qualificar leads do pipeline","leads":3}' },
    { id: "pledge", label: "Pledge — próximo compromisso", defaultInput: '{"lead":{"name":"Contato"},"stage":"qualified"}' },
    { id: "aegis", label: "Aegis — revisão de riscos", defaultInput: '{"mission":"Missão piloto","approvalsPending":1}' },
  ] as const;
  const [taskAgent, setTaskAgent] = useState<string>("scout");
  const [taskInput, setTaskInput] = useState<string>(AGENT_TASKS[0].defaultInput);
  const [runningTask, setRunningTask] = useState(false);
  const [taskResult, setTaskResult] = useState<AgentTaskResult | null>(null);
  const [taskError, setTaskError] = useState<string | null>(null);

  const handleAgentTask = async () => {
    setRunningTask(true);
    setTaskResult(null);
    setTaskError(null);
    try {
      const input = JSON.parse(taskInput) as Record<string, unknown>;
      const res = await api.agentTask({ agentId: taskAgent, input });
      setTaskResult(res);
      await loadData();
    } catch (e: unknown) {
      setTaskError(e instanceof Error ? e.message : "falha na tarefa");
    } finally {
      setRunningTask(false);
    }
  };

  const loadData = async () => {
    try {
      const [reg, hist] = await Promise.all([
        api.getAiProviders(),
        api.getAiHistory(),
      ]);
      setRegistry(reg);
      setHistory(hist?.history ?? []);
    } catch (e: unknown) {
      setFeedback(`Erro ao carregar provedores: ${e instanceof Error ? e.message : "erro desconhecido"}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 10000);
    return () => clearInterval(interval);
  }, []);

  const handleTestProvider = async (id: string) => {
    setTestingId(id);
    setTestResult(null);
    setFeedback(null);
    try {
      const res = await api.testAiProvider(id);
      setTestResult({ providerId: id, ...res });
      // NEXUS N09-T07: só um teste com sucesso marca capacidades como verificadas.
      if (res.ok) setVerifiedAt((prev) => ({ ...prev, [id]: new Date().toISOString() }));
      await loadData();
    } catch (e: unknown) {
      setTestResult({
        providerId: id,
        ok: false,
        status: "error",
        error: e instanceof Error ? e.message : "erro desconhecido",
      });
    } finally {
      setTestingId(null);
    }
  };

  // NEXUS N09-T07: handoff do provedor — copiar (clipboard) ou baixar (.json).
  const copyHandoff = async (p: ProviderItem) => {
    const visual = providerVisualState(p.status, p.id);
    const text = JSON.stringify(providerHandoff(p, visual, verifiedAt[p.id] ?? null), null, 2);
    try {
      await navigator.clipboard.writeText(text);
      setFeedback(`Handoff de ${p.id} copiado para a área de transferência.`);
    } catch {
      setFeedback(`Não foi possível copiar automaticamente — use "Baixar handoff" para salvar o JSON de ${p.id}.`);
    }
  };
  const downloadHandoff = (p: ProviderItem) => {
    const visual = providerVisualState(p.status, p.id);
    const text = JSON.stringify(providerHandoff(p, visual, verifiedAt[p.id] ?? null), null, 2);
    const blob = new Blob([text], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `bgo-handoff-provider-${p.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setFeedback(`Handoff de ${p.id} baixado como bgo-handoff-provider-${p.id}.json.`);
  };

  const handleMovePriority = async (index: number, direction: "up" | "down") => {
    if (!registry) return;
    const list = [...registry.providers.map((p) => p.id)];
    const targetIdx = direction === "up" ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= list.length) return;

    const itemA = list[index];
    const itemB = list[targetIdx];
    if (!itemA || !itemB) return;
    list[index] = itemB;
    list[targetIdx] = itemA;

    try {
      setLoading(true);
      const updated = await api.updateAiPriority(list);
      setRegistry(updated);
      setFeedback("Prioridade de provedores atualizada com sucesso.");
    } catch (e: unknown) {
      setFeedback(`Erro ao atualizar prioridade: ${e instanceof Error ? e.message : "erro desconhecido"}`);
    } finally {
      setLoading(false);
    }
  };

  const handleRunDiagnosis = async () => {
    setRunningDiag(true);
    setDiagResult(null);
    setFeedback(null);
    try {
      const res = await api.diagnoseWithAi({
        lead: {
          name: diagLeadName,
          company: diagCompany,
          interest: diagInterest,
          synthetic: true,
        },
        preferredProvider: diagProvider || undefined,
        forceReal: Boolean(diagProvider && diagProvider !== "mock"),
      });
      setDiagResult(res);
      await loadData();
    } catch (e: unknown) {
      setFeedback(`Erro no diagnóstico: ${e instanceof Error ? e.message : "erro desconhecido"}`);
    } finally {
      setRunningDiag(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "ready":
        return <span className="badge green">LOCAL ATIVO</span>;
      case "credentialed":
        return <span className="badge cyan">DISPONÍVEL (FREE)</span>;
      case "service_ready_no_models":
        return <span className="badge gold">SERVIÇO ATIVO (SEM MODELOS)</span>;
      case "service_down":
        return <span className="badge dim">OFFLINE (LOCAL)</span>;
      case "blocked_no_credential":
        return <span className="badge gold">CHAVE NÃO CONFIGURADA</span>;
      case "blocked_unauthorized_expense":
        return <span className="badge red">BLOQUEADO (CUSTO R$ 0)</span>;
      default:
        return <span className="badge dim">{status}</span>;
    }
  };

  if (loading && !registry) {
    return (
      <div className="panel" style={{ padding: "2rem" }}>
        <h3>Central de Provedores de IA</h3>
        <p className="dim">Consultando barramento de inferência e hardware...</p>
      </div>
    );
  }

  return (
    <div className="onda14-container" style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
      {/* Banner de Cabeçalho */}
      <div className="panel" style={{ background: "linear-gradient(135deg, rgba(30,35,45,0.9), rgba(20,25,35,0.95))" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "1rem" }}>
          <div>
            <h2 style={{ margin: 0, fontSize: "1.35rem", color: "#e2e8f0" }}>
              Central de Provedores de IA Real — Prioridade Gratuita
            </h2>
            <p style={{ margin: "0.4rem 0 0", color: "#94a3b8", fontSize: "0.88rem" }}>
              Homologação multiprovedor com prioridade local (Ollama), provedores gratuitos (Groq, Gemini, OpenRouter :free, Cloudflare) e salvaguarda orçamentária de R$ 0.
            </p>
          </div>
          <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
            <span className="badge green">Orçamento Externo: R$ 0,00</span>
            <span className="badge cyan">Provedor Ativo: {registry?.activeProviderId.toUpperCase() || "MOCK"}</span>
            <span className="badge iris">Isolamento LGPD Ativo</span>
          </div>
        </div>

        {/* Especificações de Hardware */}
        {registry?.hardware && (
          <div style={{ marginTop: "1rem", padding: "0.75rem 1rem", background: "rgba(0,0,0,0.25)", borderRadius: "6px", display: "flex", gap: "1.5rem", flexWrap: "wrap", fontSize: "0.82rem", color: "#cbd5e1" }}>
            <div><strong>CPU:</strong> {registry.hardware.cpu}</div>
            <div><strong>Memória RAM:</strong> {registry.hardware.ramGb} GB</div>
            <div><strong>GPU / Acelerador:</strong> {registry.hardware.gpu}</div>
            <div><strong>Políticas:</strong> Preferir Local | Zero Tarifas | Sanitizar PII</div>
          </div>
        )}

        {feedback && (
          <div style={{ marginTop: "0.75rem", padding: "0.5rem 0.75rem", background: "rgba(56, 189, 248, 0.15)", border: "1px solid rgba(56, 189, 248, 0.4)", borderRadius: "4px", color: "#38bdf8", fontSize: "0.85rem" }}>
            {feedback}
          </div>
        )}
      </div>

      {/* Grid de Provedores */}
      <div className="panel">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
          <h3 style={{ margin: 0, fontSize: "1.1rem" }}>Matriz de Provedores e Resiliência</h3>
          <span style={{ fontSize: "0.8rem", color: "#94a3b8" }}>
            Ordem de prioridade determina a cadeia de fallback automático
          </span>
        </div>

        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.88rem" }}>
            <thead>
              <tr style={{ borderBottom: "1px solid #334155", textAlign: "left", color: "#94a3b8" }}>
                <th style={{ padding: "0.6rem 0.5rem" }}>Prioridade</th>
                <th style={{ padding: "0.6rem 0.5rem" }}>Provedor</th>
                <th style={{ padding: "0.6rem 0.5rem" }}>Tipo</th>
                <th style={{ padding: "0.6rem 0.5rem" }}>Status</th>
                <th style={{ padding: "0.6rem 0.5rem" }}>Estado visual</th>
                <th style={{ padding: "0.6rem 0.5rem" }}>Capacidades</th>
                <th style={{ padding: "0.6rem 0.5rem" }}>Modelo Principal</th>
                <th style={{ padding: "0.6rem 0.5rem" }}>Tarifa Externa</th>
                <th style={{ padding: "0.6rem 0.5rem" }}>Privacidade</th>
                <th style={{ padding: "0.6rem 0.5rem", textAlign: "right" }}>Ações</th>
              </tr>
            </thead>
            <tbody>
              {registry?.providers.map((p, idx) => (
                <tr key={p.id} style={{ borderBottom: "1px solid #1e293b" }}>
                  <td style={{ padding: "0.6rem 0.5rem" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "0.25rem" }}>
                      <span style={{ fontWeight: "bold", width: "1.2rem" }}>#{p.priority}</span>
                      <button
                        className="btn-tiny"
                        disabled={idx === 0 || p.id === "mock"}
                        onClick={() => handleMovePriority(idx, "up")}
                        title="Subir prioridade"
                      >
                        ▲
                      </button>
                      <button
                        className="btn-tiny"
                        disabled={idx >= (registry?.providers.length ?? 0) - 2 || p.id === "mock"}
                        onClick={() => handleMovePriority(idx, "down")}
                        title="Descer prioridade"
                      >
                        ▼
                      </button>
                    </div>
                  </td>
                  <td style={{ padding: "0.6rem 0.5rem" }}>
                    <strong>{p.name}</strong>
                    <div style={{ fontSize: "0.75rem", color: "#64748b" }}>ID: {p.id}</div>
                  </td>
                  <td style={{ padding: "0.6rem 0.5rem" }}>
                    <span className={p.isLocal ? "badge cyan" : "badge dim"}>
                      {p.isLocal ? "Local" : "Nuvem"}
                    </span>
                  </td>
                  <td style={{ padding: "0.6rem 0.5rem" }}>{getStatusBadge(p.status)}</td>
                  {/* NEXUS N09-T07: estado visual honesto (@bgo/ui) — xAI aparece como bloqueado. */}
                  <td style={{ padding: "0.6rem 0.5rem" }}>
                    {(() => {
                      const v = providerVisualState(p.status, p.id);
                      const meta = PROVIDER_VISUAL_STATE[v];
                      return (
                        <span className={`badge ${meta.tone}`} data-testid={`provider-visual-${p.id}`}>
                          {meta.icon} {meta.label}
                        </span>
                      );
                    })()}
                  </td>
                  {/* NEXUS N09-T07: capacidades NÃO verificadas até um teste com sucesso nesta sessão. */}
                  <td style={{ padding: "0.6rem 0.5rem", fontSize: "0.8rem", color: "#94a3b8" }}>
                    <div>{p.availableModels.length} modelo(s) listado(s)</div>
                    {verifiedAt[p.id] ? (
                      <span className="badge green" data-testid={`provider-verified-${p.id}`}>
                        verificadas {new Date(verifiedAt[p.id] as string).toLocaleTimeString("pt-BR")}
                      </span>
                    ) : (
                      <span className="badge gold" data-testid={`provider-unverified-${p.id}`}>
                        não verificadas
                      </span>
                    )}
                  </td>
                  <td style={{ padding: "0.6rem 0.5rem", fontFamily: "monospace", fontSize: "0.82rem" }}>
                    {p.model}
                  </td>
                  <td style={{ padding: "0.6rem 0.5rem" }}>
                    <span className={p.costTier === "free" ? "badge green" : "badge red"}>
                      {p.costTier === "free" ? "R$ 0 (Gratuito)" : "Tarifado (Bloqueado)"}
                    </span>
                  </td>
                  <td style={{ padding: "0.6rem 0.5rem", fontSize: "0.8rem", color: "#94a3b8" }}>
                    {p.privacyTier === "local_confidential"
                      ? "Dados Locais Seguros"
                      : p.privacyTier === "synthetic_only"
                      ? "Apenas Sintéticos"
                      : "Transmissão Bloqueada"}
                  </td>
                  <td style={{ padding: "0.6rem 0.5rem", textAlign: "right" }}>
                    <div style={{ display: "flex", gap: "0.4rem", justifyContent: "flex-end", flexWrap: "wrap" }}>
                      <button
                        className="btn secondary"
                        style={{ padding: "0.25rem 0.6rem", fontSize: "0.8rem" }}
                        disabled={testingId === p.id}
                        onClick={() => handleTestProvider(p.id)}
                      >
                        {testingId === p.id ? "Testando..." : "Testar Conexão"}
                      </button>
                      <button
                        className="btn secondary"
                        style={{ padding: "0.25rem 0.6rem", fontSize: "0.8rem" }}
                        onClick={() => copyHandoff(p)}
                        title="Copiar handoff JSON do provedor"
                      >
                        Copiar handoff
                      </button>
                      <button
                        className="btn secondary"
                        style={{ padding: "0.25rem 0.6rem", fontSize: "0.8rem" }}
                        onClick={() => downloadHandoff(p)}
                        title="Baixar handoff JSON do provedor"
                      >
                        Baixar handoff
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Resultado do Teste */}
        {testResult && (
          <div style={{ marginTop: "1rem", padding: "0.85rem", background: "rgba(15, 23, 42, 0.75)", border: "1px solid #334155", borderRadius: "6px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.4rem" }}>
              <strong>Resultado do Teste: {testResult.provider} ({testResult.model})</strong>
              <div style={{ display: "flex", gap: "0.5rem" }}>
                <span className={testResult.ok ? "badge green" : "badge red"}>
                  {testResult.ok ? "SUCESSO" : "FALHA / BLOQUEADO"}
                </span>
                <span className="badge dim">{testResult.latencyMs} ms</span>
              </div>
            </div>
            {testResult.error && (
              <p style={{ margin: 0, color: "#f87171", fontSize: "0.85rem" }}>
                {testResult.error}
              </p>
            )}
            {testResult.output && (
              <pre style={{ margin: "0.5rem 0 0", padding: "0.5rem", background: "#0f172a", borderRadius: "4px", fontSize: "0.8rem", color: "#38bdf8", overflowX: "auto" }}>
                {testResult.output}
              </pre>
            )}
          </div>
        )}
      </div>

      {/* Sandbox de Diagnóstico Comercial Meridian */}
      <div className="panel">
        <h3 style={{ margin: "0 0 0.5rem", fontSize: "1.1rem" }}>
          Sandbox de Diagnóstico Comercial do Meridian
        </h3>
        <p style={{ margin: "0 0 1rem", fontSize: "0.85rem", color: "#94a3b8" }}>
          Execute um diagnóstico comercial real supervisionado contra a rubrica ICP e a guarda de claims aprovados.
        </p>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "1rem" }}>
          <div>
            <label htmlFor="diag-lead-name" style={{ display: "block", fontSize: "0.82rem", color: "#94a3b8", marginBottom: "0.25rem" }}>
              Nome do Lead / Empresa Alvo
            </label>
            <input
              id="diag-lead-name"
              type="text"
              className="input"
              style={{ width: "100%" }}
              value={diagLeadName}
              onChange={(e) => setDiagLeadName(e.target.value)}
            />
          </div>

          <div>
            <label htmlFor="diag-company" style={{ display: "block", fontSize: "0.82rem", color: "#94a3b8", marginBottom: "0.25rem" }}>
              Empresa / Razão Social
            </label>
            <input
              id="diag-company"
              type="text"
              className="input"
              style={{ width: "100%" }}
              value={diagCompany}
              onChange={(e) => setDiagCompany(e.target.value)}
            />
          </div>

          <div>
            <label htmlFor="diag-provider" style={{ display: "block", fontSize: "0.82rem", color: "#94a3b8", marginBottom: "0.25rem" }}>
              Provedor de IA
            </label>
            <select
              id="diag-provider"
              className="input"
              style={{ width: "100%" }}
              value={diagProvider}
              onChange={(e) => setDiagProvider(e.target.value)}
            >
              <option value="">Roteamento Inteligente (Automático)</option>
              {registry?.providers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.isLocal ? "Local" : "Nuvem"})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div style={{ marginTop: "1rem" }}>
          <label htmlFor="diag-interest" style={{ display: "block", fontSize: "0.82rem", color: "#94a3b8", marginBottom: "0.25rem" }}>
            Sinais de Interesse / Contexto do Negócio
          </label>
          <textarea
            id="diag-interest"
            className="input"
            rows={2}
            style={{ width: "100%" }}
            value={diagInterest}
            onChange={(e) => setDiagInterest(e.target.value)}
          />
        </div>

        <div style={{ marginTop: "1rem", display: "flex", justifyContent: "flex-end" }}>
          <button
            className="btn primary"
            disabled={runningDiag}
            onClick={handleRunDiagnosis}
          >
            {runningDiag ? "Executando Diagnóstico..." : "Executar Diagnóstico Comercial"}
          </button>
        </div>

        {/* Resultado do Diagnóstico */}
        {diagResult && (
          <div style={{ marginTop: "1.25rem", padding: "1rem", background: "rgba(15, 23, 42, 0.9)", border: "1px solid #334155", borderRadius: "6px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "0.5rem", marginBottom: "0.75rem" }}>
              <div>
                <h4 style={{ margin: 0, color: "#38bdf8" }}>Diagnóstico Emitido</h4>
                <div style={{ fontSize: "0.78rem", color: "#94a3b8", marginTop: "0.2rem" }}>
                  Provedor: <strong>{diagResult.provider}</strong> | Modelo: <strong>{diagResult.model}</strong> | Latência: {diagResult.latencyMs ?? 0}ms
                </div>
              </div>
              <div style={{ display: "flex", gap: "0.5rem" }}>
                <span className={diagResult.simulated ? "badge gold" : "badge green"}>
                  {diagResult.simulated ? "SIMULADO" : "INFERÊNCIA REAL"}
                </span>
                <span className={diagResult.isLocal ? "badge cyan" : "badge dim"}>
                  {diagResult.isLocal ? "LOCAL" : "NUVEM"}
                </span>
                <span className="badge green">Custo: R$ 0,00</span>
              </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem", fontSize: "0.88rem" }}>
              <div>
                <strong>Diagnóstico Comercial:</strong>
                <p style={{ margin: "0.25rem 0", color: "#f1f5f9" }}>{diagResult.diagnosis || diagResult.output}</p>
              </div>
              {diagResult.justification && (
                <div>
                  <strong>Justificativa da Rubrica:</strong>
                  <p style={{ margin: "0.25rem 0", color: "#cbd5e1" }}>{diagResult.justification}</p>
                </div>
              )}
              {diagResult.nextAction && (
                <div>
                  <strong>Próxima Ação Sugerida:</strong>
                  <p style={{ margin: "0.25rem 0", color: "#38bdf8" }}>{diagResult.nextAction}</p>
                </div>
              )}
              {diagResult.confidence !== undefined && (
                <div>
                  <strong>Grau de Confiança:</strong> {(diagResult.confidence * 100).toFixed(0)}%
                </div>
              )}
              {diagResult.rejectedReason && (
                <div style={{ color: "#f87171" }}>
                  <strong>Aviso de Guarda:</strong> {diagResult.rejectedReason}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Sandbox de Tarefas dos Demais Agentes (Onda 15) */}
      <div className="panel">
        <h3 style={{ margin: "0 0 0.5rem", fontSize: "1.1rem" }}>
          Sandbox de Tarefas — Scout, Beacon, Relay, Pledge e Aegis
        </h3>
        <p style={{ margin: "0 0 1rem", fontSize: "0.85rem", color: "#94a3b8" }}>
          Inferência supervisionada com sanitize de PII, validação de schema e guarda anti-promoções.
          Resultados são registros para revisão humana — nenhuma ação externa é disparada.
        </p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "1rem" }}>
          <div>
            <label htmlFor="task-agent" style={{ display: "block", fontSize: "0.82rem", color: "#94a3b8", marginBottom: "0.25rem" }}>Agente</label>
            <select
              id="task-agent"
              className="input"
              style={{ width: "100%" }}
              value={taskAgent}
              onChange={(e) => {
                const id = e.target.value;
                setTaskAgent(id);
                const t = AGENT_TASKS.find((a) => a.id === id);
                if (t) setTaskInput(t.defaultInput);
              }}
            >
              {AGENT_TASKS.map((a) => (
                <option key={a.id} value={a.id}>{a.label}</option>
              ))}
            </select>
          </div>
        </div>
        <div style={{ marginTop: "1rem" }}>
          <label htmlFor="task-input" style={{ display: "block", fontSize: "0.82rem", color: "#94a3b8", marginBottom: "0.25rem" }}>
            Input (JSON — PII é removida automaticamente antes do modelo)
          </label>
          <textarea
            id="task-input"
            className="input"
            rows={4}
            style={{ width: "100%", fontFamily: "monospace" }}
            value={taskInput}
            onChange={(e) => setTaskInput(e.target.value)}
          />
        </div>
        <div style={{ marginTop: "1rem", display: "flex", justifyContent: "flex-end" }}>
          <button className="btn primary" disabled={runningTask} onClick={handleAgentTask}>
            {runningTask ? "Executando..." : "Executar Tarefa"}
          </button>
        </div>
        {taskError && <p style={{ color: "#f87171", marginTop: "0.75rem" }}>Erro: {taskError}</p>}
        {taskResult && (
          <div style={{ marginTop: "1rem", padding: "1rem", background: "rgba(15, 23, 42, 0.9)", border: "1px solid #334155", borderRadius: "6px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem", marginBottom: "0.75rem" }}>
              <div style={{ fontSize: "0.8rem", color: "#94a3b8" }}>
                {taskResult.agentId} · {taskResult.provider}/{taskResult.model} · {taskResult.latencyMs ?? 0}ms
              </div>
              <div style={{ display: "flex", gap: "0.5rem" }}>
                <span className={taskResult.simulated ? "badge gold" : "badge green"}>
                  {taskResult.simulated ? "SIMULADO" : "INFERÊNCIA REAL"}
                </span>
                <span className="badge dim">{taskResult.promptKey} @ {taskResult.promptVersion}</span>
              </div>
            </div>
            {taskResult.rejectedReason && (
              <p style={{ color: "#f87171", fontSize: "0.85rem" }}><strong>Guarda:</strong> {taskResult.rejectedReason}</p>
            )}
            {taskResult.parsed ? (
              <pre style={{ fontSize: "0.78rem", color: "#e2e8f0", overflowX: "auto", margin: 0 }}>
                {JSON.stringify(taskResult.parsed, null, 2)}
              </pre>
            ) : taskResult.output ? (
              <p style={{ fontSize: "0.85rem", color: "#f1f5f9", whiteSpace: "pre-wrap", margin: 0 }}>{taskResult.output}</p>
            ) : null}
          </div>
        )}
      </div>

      {/* Histórico e Auditoria de Inferências */}
      <div className="panel">
        <h3 style={{ margin: "0 0 0.5rem", fontSize: "1.1rem" }}>
          Histórico de Inferências e Auditoria Append-Only
        </h3>
        <p style={{ margin: "0 0 1rem", fontSize: "0.85rem", color: "#94a3b8" }}>
          Registro transparente de cada execução com carimbo de horário, modelo, tokens e modo de execução.
        </p>

        {history.length === 0 ? (
          <p className="dim" style={{ fontSize: "0.88rem" }}>Nenhuma inferência registrada nesta sessão.</p>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.82rem" }}>
              <thead>
                <tr style={{ borderBottom: "1px solid #334155", textAlign: "left", color: "#94a3b8" }}>
                  <th style={{ padding: "0.5rem" }}>Horário</th>
                  <th style={{ padding: "0.5rem" }}>Agente</th>
                  <th style={{ padding: "0.5rem" }}>Provedor</th>
                  <th style={{ padding: "0.5rem" }}>Modelo</th>
                  <th style={{ padding: "0.5rem" }}>Status</th>
                  <th style={{ padding: "0.5rem" }}>Tipo</th>
                  <th style={{ padding: "0.5rem" }}>Latência</th>
                  <th style={{ padding: "0.5rem" }}>Tokens</th>
                  <th style={{ padding: "0.5rem" }}>Custo</th>
                </tr>
              </thead>
              <tbody>
                {history.slice(0, 15).map((log: AiInferenceLog) => (
                  <tr key={log.id} style={{ borderBottom: "1px solid #1e293b" }}>
                    <td style={{ padding: "0.5rem", color: "#94a3b8" }}>
                      {new Date(log.timestamp).toLocaleTimeString()}
                    </td>
                    <td style={{ padding: "0.5rem" }}>
                      <strong>{log.agentId}</strong>
                    </td>
                    <td style={{ padding: "0.5rem" }}>{log.provider}</td>
                    <td style={{ padding: "0.5rem", fontFamily: "monospace" }}>{log.model}</td>
                    <td style={{ padding: "0.5rem" }}>
                      <span className={log.status === "success" ? "badge green" : log.status === "fallback" ? "badge gold" : "badge red"}>
                        {log.status.toUpperCase()}
                      </span>
                    </td>
                    <td style={{ padding: "0.5rem" }}>
                      <span className={log.simulated ? "badge dim" : "badge cyan"}>
                        {log.simulated ? "SIMULADO" : "REAL"}
                      </span>
                    </td>
                    <td style={{ padding: "0.5rem" }}>{log.latencyMs} ms</td>
                    <td style={{ padding: "0.5rem" }}>{log.tokensIn + log.tokensOut}</td>
                    <td style={{ padding: "0.5rem", color: "#4ade80" }}>R$ 0,00</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
