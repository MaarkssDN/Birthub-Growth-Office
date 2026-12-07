/**
 * Onda 25 (ABS05-T03) — Enriquecimento e verificação de dados.
 *
 * - Verificação de domínio/site: HTTP HEAD/GET com timeout (5 s), robots.txt
 *   respeitado (Disallow para o path bloqueia a checagem). MODO SEGURO por
 *   padrão: só domínios sintéticos/locais (`.example`, `.test`, `.localhost`,
 *   `localhost`, `127.0.0.1`) são verificados de verdade; qualquer outro
 *   domínio retorna `skipped_unsafe` sem nenhuma requisição — nenhum bypass
 *   de CAPTCHA, nenhum fetch a site real sem autorização explícita.
 * - Sinais públicos: site ativo, e-mail corporativo genérico (mailto),
 *   redes sociais linkadas (a partir do HTML buscado, quando houve fetch).
 * - Score de completude do dossiê (campos faltantes explícitos).
 * - Confiança por campo: verified | inferred | missing — visível na UI e na
 *   exportação (ver `exportDossierWithConfidence`).
 */

export type FieldConfidence = "verified" | "inferred" | "missing";

export interface DomainVerification {
  domain: string;
  status: "active" | "inactive" | "timeout" | "blocked_robots" | "skipped_unsafe" | "error";
  httpStatus?: number;
  finalUrl?: string;
  robotsAllowed?: boolean;
  checkedAt: string;
  /** Motivo humano-legível; nunca finge uma verificação que não aconteceu. */
  reason: string;
  signals?: PublicSignals;
}

export interface PublicSignals {
  siteActive: boolean;
  genericEmails: string[];
  socialLinks: string[];
}

/** Domínios que o modo seguro permite verificar com fetch real. */
export function isSafeVerificationDomain(domain: string): boolean {
  const d = domain.trim().toLowerCase().replace(/^https?:\/\//, "").split("/")[0] ?? "";
  if (d === "localhost" || d === "127.0.0.1" || d.endsWith(".localhost")) return true;
  if (d.endsWith(".example") || d.endsWith(".test") || d.endsWith(".example.com") || d.endsWith(".example.br")) return true;
  return false;
}

function fetchWithTimeout(url: string, timeoutMs: number): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  return fetch(url, { signal: ctrl.signal, redirect: "follow" }).finally(() => clearTimeout(timer));
}

function robotsDisallows(robotsTxt: string, path: string): boolean {
  // Regra mínima e conservadora: qualquer `Disallow: /` ou prefixo do path
  // no grupo `User-agent: *` bloqueia. Sem grupo `*`, permite.
  const lines = robotsTxt.split(/\r?\n/).map((l) => l.trim());
  let inStarGroup = false;
  let sawStarGroup = false;
  for (const line of lines) {
    if (/^user-agent:\s*\*/i.test(line)) {
      inStarGroup = true;
      sawStarGroup = true;
      continue;
    }
    if (/^user-agent:/i.test(line)) {
      inStarGroup = false;
      continue;
    }
    if (inStarGroup) {
      const m = /^disallow:\s*(\S*)/i.exec(line);
      if (m) {
        const rule = m[1] ?? "";
        if (rule === "" || rule === "/") return true;
        if (path.startsWith(rule)) return true;
      }
    }
  }
  void sawStarGroup;
  return false;
}

export function extractPublicSignals(html: string): PublicSignals {
  const emails = [...new Set([...html.matchAll(/mailto:([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g)].map((m) => m[1] ?? ""))].filter(Boolean);
  const socialLinks = [...new Set([...html.matchAll(/href="https?:\/\/(?:www\.)?(linkedin\.com|instagram\.com|facebook\.com|x\.com|twitter\.com|youtube\.com)[^"]*"/g)].map((m) => m[0] ?? ""))].filter(Boolean);
  return { siteActive: true, genericEmails: emails, socialLinks };
}

/**
 * Verifica um domínio. Em modo seguro (padrão) domínios fora da lista
 * permitida NÃO são buscados. `allowUnsafe: true` só deve ser usado com
 * autorização explícita e ainda respeita robots + timeout.
 */
export async function verifyDomain(
  domain: string,
  opts?: { allowUnsafe?: boolean; timeoutMs?: number; fetcher?: typeof fetchWithTimeout },
): Promise<DomainVerification> {
  const clean = domain.trim().toLowerCase().replace(/^https?:\/\//, "").split("/")[0] ?? "";
  const checkedAt = new Date().toISOString();
  const timeoutMs = opts?.timeoutMs ?? 5000;
  if (!clean || !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(clean) && clean !== "localhost") {
    return { domain: clean, status: "error", checkedAt, reason: "domínio inválido" };
  }
  if (!opts?.allowUnsafe && !isSafeVerificationDomain(clean)) {
    return {
      domain: clean,
      status: "skipped_unsafe",
      checkedAt,
      reason: "modo seguro: domínio fora da lista permitida (.example/.test/localhost); nenhuma requisição feita",
    };
  }
  const doFetch = opts?.fetcher ?? fetchWithTimeout;
  const base = `http://${clean}`;
  try {
    const robots = await doFetch(`${base}/robots.txt`, timeoutMs).catch(() => null);
    if (robots && robots.ok) {
      const txt = await robots.text();
      if (robotsDisallows(txt, "/")) {
        return { domain: clean, status: "blocked_robots", robotsAllowed: false, checkedAt, reason: "robots.txt proíbe (Disallow) — verificação abortada" };
      }
    }
    const res = await doFetch(base, timeoutMs);
    const html = res.status < 400 ? await res.text().catch(() => "") : "";
    return {
      domain: clean,
      status: res.ok ? "active" : "inactive",
      httpStatus: res.status,
      finalUrl: res.url || base,
      robotsAllowed: true,
      checkedAt,
      reason: res.ok ? `HTTP ${res.status}` : `HTTP ${res.status} (site responde mas com erro)`,
      ...(html ? { signals: extractPublicSignals(html) } : {}),
    };
  } catch (err) {
    const isTimeout = err instanceof Error && (err.name === "AbortError" || /abort/i.test(err.message));
    return {
      domain: clean,
      status: isTimeout ? "timeout" : "error",
      checkedAt,
      reason: isTimeout ? `timeout após ${timeoutMs} ms` : `erro de rede: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

/** Campos do dossiê avaliados no score de completude (peso soma 100). */
export const DOSSIER_COMPLETENESS_FIELDS: { field: string; weight: number; label: string }[] = [
  { field: "cnpj", weight: 15, label: "CNPJ válido" },
  { field: "razaoSocial", weight: 15, label: "Razão social" },
  { field: "cnae", weight: 10, label: "CNAE" },
  { field: "municipio", weight: 5, label: "Município" },
  { field: "uf", weight: 5, label: "UF" },
  { field: "situacao", weight: 5, label: "Situação cadastral" },
  { field: "website", weight: 15, label: "Website verificado" },
  { field: "email", weight: 10, label: "E-mail corporativo" },
  { field: "phone", weight: 5, label: "Telefone" },
  { field: "icpScore", weight: 15, label: "Score ICP calculado" },
];

export interface CompletenessResult {
  score: number;
  present: string[];
  missing: { field: string; label: string; weight: number }[];
}

export function dossierCompleteness(dossier: Record<string, unknown>): CompletenessResult {
  let score = 0;
  const present: string[] = [];
  const missing: CompletenessResult["missing"] = [];
  for (const f of DOSSIER_COMPLETENESS_FIELDS) {
    const v = dossier[f.field];
    const has = v !== undefined && v !== null && v !== "" && v !== 0;
    if (has) {
      score += f.weight;
      present.push(f.field);
    } else {
      missing.push({ field: f.field, label: f.label, weight: f.weight });
    }
  }
  return { score, present, missing };
}

export type DossierConfidenceMap = Record<string, FieldConfidence>;

/**
 * Confiança por campo: verified = confirmado por fonte (ex.: domínio ativo,
 * CNPJ válido na base); inferred = derivado por heurística/IA; missing =
 * ausente. A exportação carrega o mapa junto — a UI nunca mostra um campo
 * inferido como verificado.
 */
export function buildConfidenceMap(input: {
  verifiedFields: string[];
  inferredFields: string[];
  allFields: string[];
}): DossierConfidenceMap {
  const map: DossierConfidenceMap = {};
  for (const f of input.allFields) {
    if (input.verifiedFields.includes(f)) map[f] = "verified";
    else if (input.inferredFields.includes(f)) map[f] = "inferred";
    else map[f] = "missing";
  }
  return map;
}

export function exportDossierWithConfidence(input: {
  dossier: Record<string, unknown>;
  confidence: DossierConfidenceMap;
  verification?: DomainVerification;
}): Record<string, unknown> {
  return {
    ...input.dossier,
    _confidence: input.confidence,
    ...(input.verification ? { _domainVerification: input.verification } : {}),
    _exportedAt: new Date().toISOString(),
    _honesty: "campos inferred/missing nunca são apresentados como verified",
  };
}
