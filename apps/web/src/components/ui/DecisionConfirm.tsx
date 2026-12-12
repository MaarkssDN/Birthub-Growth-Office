import { useId, useState, type FormEvent, type ReactNode } from "react";

export type DecisionFact = { label: string; value: ReactNode };

/**
 * Confirmação de uma decisão humana: mostra a ação, o destino e o efeito esperado e só libera o
 * botão quando quem decide escreve a justificativa. Nada é preenchido automaticamente.
 */
export function DecisionConfirm({
  title,
  facts,
  confirmLabel,
  danger = false,
  hint = "Fica registrada na trilha junto com a decisão, o seu nome e o resultado.",
  onCancel,
  onConfirm,
  testId,
}: {
  title: string;
  facts: DecisionFact[];
  confirmLabel: string;
  danger?: boolean;
  hint?: string;
  onCancel: () => void;
  onConfirm: (justification: string) => Promise<void>;
  testId?: string;
}) {
  const baseId = useId();
  const fieldId = `${baseId}-justificativa`;
  const [justification, setJustification] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const trimmed = justification.trim();

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!trimmed || submitting) return;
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
    <form
      className="ov-confirm"
      onSubmit={submit}
      aria-labelledby={`${baseId}-title`}
      {...(testId ? { "data-testid": testId } : {})}
    >
      <h4 id={`${baseId}-title`}>{title}</h4>
      <dl className="ov-decision-facts">
        {facts.map((f) => (
          <div key={f.label}>
            <dt>{f.label}</dt>
            <dd>{f.value}</dd>
          </div>
        ))}
      </dl>
      <label htmlFor={fieldId} className="field-label">
        Sua justificativa (obrigatória)
      </label>
      <textarea
        id={fieldId}
        className="ov-input"
        rows={3}
        autoFocus
        aria-describedby={`${fieldId}-hint`}
        value={justification}
        onChange={(e) => setJustification(e.target.value)}
        {...(testId ? { "data-testid": `${testId}-reason` } : {})}
      />
      <p id={`${fieldId}-hint`} className="ov-field-hint">
        {hint}
      </p>
      {error && (
        <p role="alert" className="ov-field-error">
          Não foi possível registrar a decisão: {error}
        </p>
      )}
      <div className="ov-decision-actions">
        <button
          type="submit"
          className={`btn small ${danger ? "danger" : ""}`}
          disabled={!trimmed || submitting}
          {...(testId ? { "data-testid": `${testId}-confirm` } : {})}
        >
          {submitting ? "Registrando…" : confirmLabel}
        </button>
        <button type="button" className="btn secondary small" onClick={onCancel} disabled={submitting}>
          Cancelar
        </button>
      </div>
    </form>
  );
}
