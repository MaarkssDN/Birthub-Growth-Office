import { createHash } from "node:crypto";

/**
 * Embeddings locais determinísticos — Onda 17 (ABSOLUTE ABS02).
 *
 * Decisão (ADR-001, docs/onda-17/): Ollama NÃO existe nesta VM (verificado:
 * `which ollama` ausente, http://127.0.0.1:11434 sem resposta) e não há
 * credencial externa. O caminho Ollama (`nomic-embed-text`) fica como opt-in
 * documentado e BLOQUEADO até haver Ollama instalado.
 *
 * Implementação sem custo e sem download: hashing TF com FNV-1a sobre
 * tokens normalizados (minúsculas, sem acento, stopwords pt/en removidas),
 * dimensão fixa 256, normalização L2. Determinístico: mesmo texto →
 * mesmo vetor, sempre. Suficiente para ICP semântico, dedup fuzzy e
 * similaridade dossiê↔oferta em escala local (centenas de empresas).
 *
 * Limitação honesta: não é um modelo neural — similaridade é léxica
 * (tokens compartilhados), não semântica profunda. O ADR registra isso e
 * o caminho de migração para Ollama/nomic-embed-text quando disponível.
 */

export const EMBEDDING_DIM = 256;
export const EMBEDDING_MODEL = "bgo-hash-tfidf-v1";
export const OLLAMA_EMBEDDING_MODEL = "nomic-embed-text";
export const OLLAMA_BASE_URL = "http://127.0.0.1:11434";

const STOPWORDS = new Set([
  "a", "o", "e", "de", "do", "da", "em", "para", "com", "por", "que", "os", "as",
  "um", "uma", "se", "na", "no", "ao", "dos", "das", "ltda", "s", "sa", "me", "epp",
  "the", "and", "of", "to", "in", "for", "a", "an", "is", "on",
]);

function fnv1a(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function tokenize(text: string): string[] {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 1 && !STOPWORDS.has(t));
}

/** Vetor denso L2-normalizado, determinístico. */
export function embedText(text: string): number[] {
  const vec = new Array<number>(EMBEDDING_DIM).fill(0);
  const tokens = tokenize(text);
  const tf = new Map<string, number>();
  for (const t of tokens) tf.set(t, (tf.get(t) ?? 0) + 1);
  for (const [token, count] of tf) {
    const idx = fnv1a(token) % EMBEDDING_DIM;
    vec[idx] = (vec[idx] ?? 0) + 1 + Math.log(count);
  }
  const norm = Math.sqrt(vec.reduce((s, v) => s + v * v, 0));
  if (norm === 0) return vec;
  return vec.map((v) => v / norm);
}

export function cosineSimilarity(a: readonly number[], b: readonly number[]): number {
  if (a.length !== b.length) throw new Error("vetores com dimensões diferentes");
  let dot = 0;
  for (let i = 0; i < a.length; i++) dot += (a[i] ?? 0) * (b[i] ?? 0);
  return Math.max(-1, Math.min(1, dot)); // vetores já normalizados
}

export function embeddingCacheKey(text: string, model: string = EMBEDDING_MODEL): string {
  return `${model}:${createHash("sha256").update(text).digest("hex")}`;
}

export interface CompanyEmbeddingInput {
  cnpj?: string;
  razaoSocial: string;
  nomeFantasia?: string | null;
  cnae?: string | null;
  porte?: string | null;
  municipio?: string | null;
  uf?: string | null;
}

export function companyText(c: CompanyEmbeddingInput): string {
  return [c.razaoSocial, c.nomeFantasia ?? "", c.cnae ?? "", c.porte ?? "", c.municipio ?? "", c.uf ?? ""]
    .filter(Boolean)
    .join(" ");
}

export function embedCompany(c: CompanyEmbeddingInput): number[] {
  return embedText(companyText(c));
}

/**
 * ICP semântico: similaridade (0–100) entre o texto da empresa e o conjunto
 * de palavras-chave do perfil ICP. 0 = sem sobreposição léxica.
 */
export function semanticIcpScore(company: CompanyEmbeddingInput, icpKeywords: string[]): number {
  if (icpKeywords.length === 0) return 0;
  const sim = cosineSimilarity(embedCompany(company), embedText(icpKeywords.join(" ")));
  return Math.round(Math.max(0, sim) * 100);
}

export interface DuplicatePair {
  aCnpj: string;
  bCnpj: string;
  score: number;
  kind: "exact-cnpj" | "fuzzy";
}

/**
 * Dedup fuzzy: mesmo CNPJ = duplicata exata; similaridade de cosseno acima
 * do limiar sobre (razão social + fantasia + CNAE + município/UF) = fuzzy.
 */
export function findCompanyDuplicates(
  companies: CompanyEmbeddingInput[],
  threshold = 0.55,
): DuplicatePair[] {
  const out: DuplicatePair[] = [];
  const vecs = companies.map((c) => embedCompany(c));
  for (let i = 0; i < companies.length; i++) {
    for (let j = i + 1; j < companies.length; j++) {
      const a = companies[i]!;
      const b = companies[j]!;
      if (a.cnpj && b.cnpj && a.cnpj === b.cnpj) {
        out.push({ aCnpj: a.cnpj, bCnpj: b.cnpj, score: 1, kind: "exact-cnpj" });
        continue;
      }
      const score = cosineSimilarity(vecs[i]!, vecs[j]!);
      if (score >= threshold) {
        out.push({ aCnpj: a.cnpj ?? "", bCnpj: b.cnpj ?? "", score: Math.round(score * 100) / 100, kind: "fuzzy" });
      }
    }
  }
  return out;
}

/** Similaridade dossiê↔oferta (0–100), para ranquear ofertas por empresa. */
export function dossierOfferSimilarity(dossierText: string, offerText: string): number {
  return Math.round(Math.max(0, cosineSimilarity(embedText(dossierText), embedText(offerText))) * 100);
}

// ---------------------------------------------------------------------------
// Cache de embeddings (interface + implementação em memória)
// ---------------------------------------------------------------------------

export interface EmbeddingCacheStore {
  get(key: string): Promise<number[] | undefined>;
  set(key: string, vector: number[], model?: string): Promise<void>;
  has(key: string): Promise<boolean>;
  size(): Promise<number>;
  exportJson(): Promise<string>;
  importJson(json: string): Promise<number>;
  /** LGPD (Onda 20): apaga uma entrada (exclusão do titular / purge). */
  delete(key: string): Promise<boolean>;
  /** LGPD (Onda 20): lista entradas com modelo e atualização (p/ purge por retenção). */
  listEntries(): Promise<{ key: string; model: string; updatedAt: string }[]>;
}

/** Cache em memória com export/import JSON (persistência de prova em testes). */
export class MemoryEmbeddingCache implements EmbeddingCacheStore {
  private map = new Map<string, { vector: number[]; model: string; updatedAt: string }>();

  async get(key: string): Promise<number[] | undefined> {
    return this.map.get(key)?.vector;
  }
  async set(key: string, vector: number[], model: string = EMBEDDING_MODEL): Promise<void> {
    this.map.set(key, { vector: [...vector], model, updatedAt: new Date().toISOString() });
  }
  async has(key: string): Promise<boolean> {
    return this.map.has(key);
  }
  async size(): Promise<number> {
    return this.map.size;
  }
  async exportJson(): Promise<string> {
    return JSON.stringify([...this.map.entries()]);
  }
  async importJson(json: string): Promise<number> {
    const entries = JSON.parse(json) as [string, { vector: number[]; model: string }][];
    for (const [k, v] of entries) this.map.set(k, { vector: v.vector, model: v.model, updatedAt: new Date().toISOString() });
    return entries.length;
  }
  async delete(key: string): Promise<boolean> {
    return this.map.delete(key);
  }
  async listEntries(): Promise<{ key: string; model: string; updatedAt: string }[]> {
    return [...this.map.entries()].map(([key, v]) => ({ key, model: v.model, updatedAt: v.updatedAt }));
  }
}

/** Embed com cache: hit evita recomputar; miss computa e persiste. */
export async function embedCached(
  cache: EmbeddingCacheStore,
  text: string,
): Promise<{ vector: number[]; cached: boolean }> {
  const key = embeddingCacheKey(text);
  const hit = await cache.get(key);
  if (hit) return { vector: hit, cached: true };
  const vector = embedText(text);
  await cache.set(key, vector);
  return { vector, cached: false };
}

// ---------------------------------------------------------------------------
// Caminho Ollama (opt-in, BLOQUEADO até haver Ollama nesta VM)
// ---------------------------------------------------------------------------

export interface OllamaProbe {
  available: boolean;
  baseUrl: string;
  models: string[];
  blockedReason?: string;
}

/** Sonda o Ollama local sem instalar nada; nunca faz chamada de embedding real aqui. */
export async function probeOllama(baseUrl: string = OLLAMA_BASE_URL): Promise<OllamaProbe> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const res = await fetch(`${baseUrl}/api/tags`, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return { available: false, baseUrl, models: [], blockedReason: `HTTP ${res.status} em /api/tags` };
    const data = (await res.json()) as { models?: { name: string }[] };
    const models = (data.models ?? []).map((m) => m.name);
    return {
      available: true,
      baseUrl,
      models,
      ...(models.includes(OLLAMA_EMBEDDING_MODEL)
        ? {}
        : { blockedReason: `modelo ${OLLAMA_EMBEDDING_MODEL} não instalado — rode: ollama pull ${OLLAMA_EMBEDDING_MODEL}` }),
    };
  } catch (e) {
    return {
      available: false,
      baseUrl,
      models: [],
      blockedReason: `Ollama indisponível em ${baseUrl}: ${e instanceof Error ? e.message : "erro desconhecido"} — embeddings locais determinísticos em uso`,
    };
  }
}
