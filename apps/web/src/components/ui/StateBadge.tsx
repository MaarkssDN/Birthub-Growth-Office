/**
 * Selo de honestidade de estado (AGENTS.md): só mostra "real" quando a API afirma explicitamente
 * que o dado não é simulado. Flag ausente vira "não informado", nunca "real".
 */
export function SimulationBadge({
  simulated,
  realLabel = "REAL",
  simulatedLabel = "SIMULADO",
}: {
  simulated: boolean | null | undefined;
  realLabel?: string;
  simulatedLabel?: string;
}) {
  if (simulated === true) return <span className="badge gold">{simulatedLabel}</span>;
  if (simulated === false) return <span className="badge cyan">{realLabel}</span>;
  return (
    <span className="badge dim" title="A API não informou se este dado é simulado ou real">
      NÃO INFORMADO
    </span>
  );
}
