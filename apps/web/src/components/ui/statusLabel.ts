// Rótulos em português para os status que a API devolve em inglês.
// Status desconhecido aparece como veio, para não esconder um valor novo.
const STATUS_LABELS: Record<string, string> = {
  active: "Ativo",
  approved: "Aprovado",
  archived: "Arquivado",
  assigned: "Atribuído",
  blocked: "Bloqueado",
  cancelled: "Cancelado",
  completed: "Concluído",
  draft: "Rascunho",
  error: "Erro",
  evaluated: "Avaliado",
  expired: "Expirado",
  failure: "Falhou",
  fallback: "Alternativa",
  new: "Novo",
  pending: "Pendente",
  pending_validation: "Aguardando validação",
  queued: "Na fila",
  rejected: "Rejeitado",
  sent_simulated: "Envio simulado",
  simulated: "Simulado",
  success: "Concluído com sucesso",
};

export function statusLabel(status: unknown): string {
  if (typeof status !== "string" || status === "") return "Não informado";
  return STATUS_LABELS[status] ?? status;
}
