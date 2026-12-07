import { useState } from "react";
import { useAsync } from "./hooks";
import { api } from "./api";

/**
 * Views das Ondas 23–27 (ABS05): Enriquecimento (fonte CNPJ, verificação de
 * domínio, completude e confiança por campo), Canais dry-run e Ops.
 *
 * Todos os números vêm dos endpoints novos — nada é inventado aqui. A
 * confiança por campo usa as cores: verified = verde, inferred = dourado,
 * missing = vermelho. Só vars CSS definidas em :root (ver styles.css).
 */

export interface CnpjSource {
  id: string;
  name: string;
  license: string;
  cutoffMonth: string;
  mode: string;
  documentedSize: { zipFiles: number; compressedGbApprox: number; uncompressedGbApprox: number; establishmentsApprox: number };
}

export interface DomainVerificationView {
  domain: string;
  status: string;
  httpStatus?: number;
  reason: string;
}

export interface EnrichmentDossierView {
  _confidence: Record<string, string>;
  _completeness: { score: number; missing: { field: string; label: string }[] };
}

const CONFIDENCE_LABEL: Record<string, string> = {
  verified: "verificado",
  inferred: "inferido",
  missing: "ausente",
};

const CONFIDENCE_COLOR: Record<string, string> = {
  verified: "var(--success)",
  inferred: "var(--gold)",
  missing: "var(--danger)",
};

export function EnrichmentView() {
  const source = useAsync<CnpjSource>(() => api.cnpjSource());
  const dashboard = useAsync(() => api.opsDashboard());
  const dryRuns = useAsync(() => api.channelsDryRuns());
  const [domain, setDomain] = useState("");
  const [verification, setVerification] = useState<DomainVerificationView | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [dossierJson, setDossierJson] = useState('{"cnpj":"11222333000181","razaoSocial":"Empresa Alfa LTDA","uf":"SP"}');
  const [enrichment, setEnrichment] = useState<EnrichmentDossierView | null>(null);
  const [enrichError, setEnrichError] = useState<string | null>(null);

  const dash = dashboard.data;
  const dry = dryRuns.data;
  const queueRows = dash
    ? (["import", "ia", "outreach"] as const).map((q) => {
        const snap = dash.queues[q];
        return { queue: q, waiting: snap?.waiting ?? 0, p50: snap?.latency.p50 ?? null, p95: snap?.latency.p95 ?? null };
      })
    : [];

  async function onVerify() {
    setVerifying(true);
    setVerifyError(null);
    try {
      const res = await api.verifyDomain(domain.trim());
      setVerification(res);
    } catch (e) {
      setVerifyError((e as Error).message);
    } finally {
      setVerifying(false);
    }
  }

  async function onEnrich() {
    setEnrichError(null);
    try {
      const parsed = JSON.parse(dossierJson) as Record<string, unknown>;
      const verified = Object.keys(parsed).filter((k) => ["cnpj", "razaoSocial", "cnae", "municipio", "uf", "situacao"].includes(k));
      const res = await api.enrichmentDossier({ dossier: parsed, verifiedFields: verified, inferredFields: [] });
      setEnrichment(res);
    } catch (e) {
      setEnrichError((e as Error).message);
    }
  }

  return (
    <div>
      <h2>Enriquecimento &amp; Canais</h2>
      <p style={{ color: "var(--text-muted)" }}>
        Ondas 23–26: fonte CNPJ aberta (PLANEJADO), verificação de domínio em modo seguro, confiança por campo e canais
        em dry-run — nenhum envio real.
      </p>

      <div className="card" style={{ marginBottom: 16 }}>
        <h3>Fonte CNPJ aberta — Receita Federal</h3>
        {source.loading && <p>Carregando…</p>}
        {source.error && <p style={{ color: "var(--danger)" }}>{source.error}</p>}
        {source.data && (
          <ul>
            <li>
              <strong>{source.data.name}</strong> — modo <strong>{source.data.mode}</strong>
            </li>
            <li>Licença: {source.data.license}</li>
            <li>Corte: {source.data.cutoffMonth} · {source.data.documentedSize.zipFiles} ZIPs · ~{source.data.documentedSize.compressedGbApprox} GB compactados · ~{(source.data.documentedSize.establishmentsApprox / 1_000_000).toFixed(0)} mi estabelecimentos</li>
          </ul>
        )}
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <h3>Verificação de domínio (modo seguro)</h3>
        <div style={{ display: "flex", gap: 8 }}>
          <input
            aria-label="Domínio para verificar"
            value={domain}
            onChange={(e) => setDomain(e.target.value)}
            placeholder="site.example.com"
            style={{ flex: 1 }}
          />
          <button type="button" onClick={() => void onVerify()} disabled={verifying || !domain.trim()}>
            Verificar
          </button>
        </div>
        {verifyError && <p style={{ color: "var(--danger)" }}>{verifyError}</p>}
        {verification && (
          <p>
            {verification.domain}: <strong>{verification.status}</strong>
            {verification.httpStatus ? ` (HTTP ${verification.httpStatus})` : ""} — {verification.reason}
          </p>
        )}
        <p style={{ color: "var(--text-muted)" }}>
          Só domínios sintéticos/locais são buscados; domínios reais retornam <em>skipped_unsafe</em> sem requisição.
        </p>
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <h3>Completude e confiança por campo</h3>
        <textarea
          aria-label="Dossiê em JSON"
          value={dossierJson}
          onChange={(e) => setDossierJson(e.target.value)}
          rows={3}
          style={{ width: "100%" }}
        />
        <div style={{ marginTop: 8 }}>
          <button type="button" onClick={() => void onEnrich()}>
            Avaliar dossiê
          </button>
        </div>
        {enrichError && <p style={{ color: "var(--danger)" }}>{enrichError}</p>}
        {enrichment && (
          <div>
            <p>
              Score de completude: <strong>{enrichment._completeness.score}/100</strong>
              {enrichment._completeness.missing.length > 0 &&
                ` — faltando: ${enrichment._completeness.missing.map((m) => m.label).join(", ")}`}
            </p>
            <ul>
              {Object.entries(enrichment._confidence).map(([field, conf]) => (
                <li key={field}>
                  {field}:{" "}
                  <strong style={{ color: CONFIDENCE_COLOR[conf] ?? "var(--text)" }}>
                    {CONFIDENCE_LABEL[conf] ?? conf}
                  </strong>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <h3>Canais — dry-runs registrados (nada enviado)</h3>
        {dryRuns.loading && <p>Carregando…</p>}
        {dryRuns.error && <p style={{ color: "var(--danger)" }}>{dryRuns.error}</p>}
        {dry && dry.dryRuns.length === 0 && <p>Nenhum dry-run registrado neste workspace.</p>}
        {dry && dry.dryRuns.length > 0 && (
          <ul>
            {dry.dryRuns.slice(0, 10).map((d) => (
              <li key={d.id}>
                {d.channel} → {d.recipient} — {d.status} · enviado: {String(d.sent)}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="card">
        <h3>Operação (Onda 27 parcial)</h3>
        {dashboard.loading && <p>Carregando…</p>}
        {dashboard.error && <p style={{ color: "var(--danger)" }}>{dashboard.error}</p>}
        {dash && (
          <ul>
            {queueRows.map((row) => (
              <li key={row.queue}>
                Fila {row.queue}: {row.waiting} aguardando · p50{" "}
                {row.p50 ?? "sem amostras"} ms · p95{" "}
                {row.p95 ?? "sem amostras"} ms
              </li>
            ))}
            <li>Custo hoje: {dash.costToday.totalCostUnits} units</li>
          </ul>
        )}
      </div>
    </div>
  );
}
