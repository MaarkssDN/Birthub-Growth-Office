/**
 * Onda 23 (ABS05-T01) — Conector da base CNPJ aberta da Receita Federal.
 *
 * SPIKE DE VIABILIDADE (2026-12-06, evidência em
 * evidencias/ABSOLUTE/ABS05/ABS05-T01/RELATORIO.md):
 * - Fonte: Portal de Dados Abertos (dados.gov.br), conjunto "Cadastro
 *   Nacional da Pessoa Jurídica — CNPJ", espelho de arquivos em
 *   arquivos.receitafederal.gov.br/dados/cnpj/dados_abertos_cnpj/ (pastas
 *   AAAA-MM, atualização mensal; última extração registrada no portal:
 *   16/11/2026). Base legal: Decreto nº 8.777/2016 (Política de Dados
 *   Abertos); sem custo, sem cadastro, sem scraping — download/parse local.
 * - Tamanho documentado (fontes públicas, ver relatório): 37 arquivos ZIP,
 *   ~8 GB compactados, ~27 GB de CSV descompactado, ~73 milhões de
 *   estabelecimentos; o arquivo de estabelecimentos é o mais pesado
 *   (10 partes, até 2,3 GB compactados cada). Re-download integral mensal.
 * - Verificação local nesta VM: HEAD no diretório base e na pasta 2026-11/
 *   retornou HTTP 404 através do proxy de egresso (19:14–19:15 UTC) — a
 *   listagem remota NÃO é alcançável daqui; nenhum byte da base foi baixado.
 * - VEREDITO: ingestão integral INVIÁVEL nesta missão (sem motor colunar,
 *   sem download confiável daqui, re-download mensal de ~8 GB). Caminho
 *   viável documentado: streaming por fatia filtrada (uma UF + CNAE por
 *   vez, parse linha a linha, sem materializar a base). Por isso o conector
 *   nasce em modo PLANEJADO: registro de fonte, filtros server-side, dedup
 *   e proveniência por lote estão implementados e testados; a ingestão real
 *   só acontece quando uma fatia for autorizada e o download verificado.
 * - Nenhum dado de empresa real é inventado aqui: os únicos registros
 *   usados nos testes são CNPJs sintéticos já presentes no CSV de seed.
 */

import { normalizeCnpj } from "./scout-import";

/** Estado de implementação do conector (honesto, nunca SIMULADO). */
export const CNPJ_CONNECTOR_MODE = "PLANEJADO" as const;

export interface CnpjSourceRegistry {
  id: string;
  name: string;
  kind: "cnpj-aberto-rfb";
  /** URL do conjunto no Portal de Dados Abertos. */
  catalogUrl: string;
  /** Diretório de arquivos da RFB (pastas AAAA-MM). */
  filesBaseUrl: string;
  license: string;
  legalBasis: string;
  /** Data de corte da fotografia mensal da base (AAAA-MM). */
  cutoffMonth: string;
  /** Última extração registrada no portal (fonte: dados.gov.br). */
  lastExtractionAtPortal: string;
  purpose: string;
  updateCadence: string;
  mode: typeof CNPJ_CONNECTOR_MODE;
  /** Tamanho documentado — nunca medido localmente (nada foi baixado). */
  documentedSize: {
    zipFiles: number;
    compressedGbApprox: number;
    uncompressedGbApprox: number;
    establishmentsApprox: number;
    source: string;
  };
  /** Verificação de alcance feita nesta VM (HEAD, sem download). */
  reachabilityProbe: {
    probedAt: string;
    baseDirHead: string;
    monthDirHead: string;
    downloadedBytes: 0;
  };
}

export const CNPJ_SOURCE_REGISTRY: CnpjSourceRegistry = {
  id: "src-cnpj-aberto-rfb",
  name: "CNPJ aberto — Receita Federal do Brasil",
  kind: "cnpj-aberto-rfb",
  catalogUrl:
    "https://dados.gov.br/dados/conjuntos-dados/cadastro-nacional-da-pessoa-juridica---cnpj",
  filesBaseUrl:
    "https://arquivos.receitafederal.gov.br/dados/cnpj/dados_abertos_cnpj/",
  license: "Dados abertos — Decreto nº 8.777/2016 (sem custo, sem cadastro)",
  legalBasis: "Decreto nº 8.777/2016 — Política de Dados Abertos; Lei de Acesso à Informação (publicidade como regra)",
  cutoffMonth: "2026-11",
  lastExtractionAtPortal: "2026-11-16",
  purpose:
    "Prospecção B2B supervisionada: identificar estabelecimentos ativos por CNAE/UF/município para o funil do Growth Office. Sem coleta de dados de sócios (não usados) e sem inferência de intenção a partir do CNPJ.",
  updateCadence: "mensal (fotografia integral; re-download a cada mês)",
  mode: CNPJ_CONNECTOR_MODE,
  documentedSize: {
    zipFiles: 37,
    compressedGbApprox: 8,
    uncompressedGbApprox: 27,
    establishmentsApprox: 73_000_000,
    source:
      "Relatos técnicos públicos (TabNews/dev.to, out/2026) + documentação opendata-rfb; ver RELATORIO.md da ABS05-T01. Nenhum tamanho medido localmente.",
  },
  reachabilityProbe: {
    probedAt: "2026-12-06T19:14:48Z",
    baseDirHead: "HTTP 404 via proxy de egresso (sem listagem)",
    monthDirHead: "HTTP 404 via proxy de egresso — pasta 2026-11/ (sem listagem)",
    downloadedBytes: 0,
  },
};

/** Filtros server-side — aplicados ANTES de materializar qualquer empresa. */
export interface CnpjServerFilter {
  /** CNAE principal, ex.: "62.01-5-01" (prefixo aceito, ex.: "62.01"). */
  cnaePrefix?: string;
  /** UF, ex.: "SP". */
  uf?: string;
  /** Município (comparação sem acento/maiúsculas). */
  municipio?: string;
  /** Somente situação ATIVA por padrão — baixadas/inaptas nunca entram no funil. */
  onlyActive?: boolean;
}

export interface CnpjEstablishmentRow {
  cnpj: string;
  razaoSocial: string;
  cnae: string;
  situacao: string;
  municipio: string;
  uf: string;
}

function normText(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/** Predicado de filtro server-side (puro; roda durante o streaming). */
export function cnpjRowMatchesFilter(row: CnpjEstablishmentRow, filter: CnpjServerFilter): boolean {
  if (filter.onlyActive !== false && normText(row.situacao) !== "ativa") return false;
  if (filter.cnaePrefix && !row.cnae.startsWith(filter.cnaePrefix)) return false;
  if (filter.uf && row.uf.trim().toUpperCase() !== filter.uf.trim().toUpperCase()) return false;
  if (filter.municipio && normText(row.municipio) !== normText(filter.municipio)) return false;
  return true;
}

/**
 * Parse de UMA linha do layout de estabelecimentos (separador `;`, campos
 * do layout oficial: CNPJ básico+ordem+DV, situação, CNAE principal, UF,
 * município...). A linha crua é posicional por `;`; aqui só os campos que o
 * conector usa são extraídos — o restante fica em `raw` para proveniência.
 * Retorna null quando a linha não tem CNPJ válido (rejeitada, não inventada).
 */
export function parseCnpjEstablishmentLine(line: string): CnpjEstablishmentRow | null {
  const cols = line.split(";");
  const cnpjRaw = (cols[0] ?? "") + (cols[1] ?? "") + (cols[2] ?? "");
  const cnpj = normalizeCnpj(cnpjRaw);
  if (!cnpj) return null;
  return {
    cnpj,
    razaoSocial: "",
    cnae: (cols[11] ?? "").trim(),
    situacao: (cols[5] ?? "").trim(),
    municipio: (cols[20] ?? "").trim(),
    uf: (cols[19] ?? "").trim(),
  };
}

export interface CnpjBatchProvenance {
  batchId: string;
  sourceId: string;
  cutoffMonth: string;
  filter: CnpjServerFilter;
  /** Arquivo ZIP de origem (ex.: "Estabelecimentos0.zip"). */
  zipFile: string;
  rowsScanned: number;
  rowsMatched: number;
  rowsImported: number;
  duplicatesSkipped: number;
  rejected: number;
  importedAt: string;
}

/**
 * Dedup de um lote filtrado contra os CNPJs já existentes (CSV ou lotes
 * anteriores). Nunca importa duplicata; a decisão por CNPJ é registrada.
 */
export function dedupCnpjBatch(
  rows: CnpjEstablishmentRow[],
  existingCnpjs: ReadonlySet<string>,
): { fresh: CnpjEstablishmentRow[]; duplicates: CnpjEstablishmentRow[] } {
  const seen = new Set<string>();
  const fresh: CnpjEstablishmentRow[] = [];
  const duplicates: CnpjEstablishmentRow[] = [];
  for (const row of rows) {
    if (existingCnpjs.has(row.cnpj) || seen.has(row.cnpj)) {
      duplicates.push(row);
    } else {
      seen.add(row.cnpj);
      fresh.push(row);
    }
  }
  return { fresh, duplicates };
}

/** Filtra em streaming (sem materializar o lote inteiro) + dedup. */
export function filterAndDedupCnpjRows(
  rows: Iterable<CnpjEstablishmentRow>,
  filter: CnpjServerFilter,
  existingCnpjs: ReadonlySet<string>,
): { matched: CnpjEstablishmentRow[]; scanned: number; duplicates: number } {
  const matched: CnpjEstablishmentRow[] = [];
  let scanned = 0;
  let duplicates = 0;
  const seen = new Set<string>();
  for (const row of rows) {
    scanned += 1;
    if (!cnpjRowMatchesFilter(row, filter)) continue;
    if (existingCnpjs.has(row.cnpj) || seen.has(row.cnpj)) {
      duplicates += 1;
      continue;
    }
    seen.add(row.cnpj);
    matched.push(row);
  }
  return { matched, scanned, duplicates };
}
