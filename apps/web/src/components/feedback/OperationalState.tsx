import type React from "react";
import { IconAlert, IconClock, IconInbox, IconRefresh } from "../icons/Icons";

export function LoadingState({
  label = "Carregando dados…",
  variant = "skeleton",
}: {
  label?: string;
  variant?: "spinner" | "skeleton";
}) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" data-testid="feedback-loading-state">
      <span style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0,0,0,0)" }}>
        {label}
      </span>
      {variant === "spinner" ? (
        <div style={{ display: "flex", alignItems: "center", gap: 8, color: "var(--ink-2)", padding: "8px 0" }}>
          <span className="spinner-sm" />
          <span>{label}</span>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 10, padding: "8px 0" }} aria-hidden="true">
          <div className="bh-skeleton" style={{ height: 14, width: "36%" }} />
          <div className="bh-skeleton" style={{ height: 14, width: "100%" }} />
          <div className="bh-skeleton" style={{ height: 14, width: "82%" }} />
          <div className="bh-skeleton" style={{ height: 14, width: "64%" }} />
        </div>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
  icon,
}: {
  title: string;
  description: string;
  actionLabel?: string | undefined;
  onAction?: (() => void) | undefined;
  icon?: React.ReactNode | undefined;
}) {
  return (
    <section
      role="status"
      aria-live="polite"
      data-testid="canonical-empty-state"
      className="bh-empty-state"
    >
      <div className="bh-empty-icon" aria-hidden="true">
        {icon ?? <IconInbox size={22} />}
      </div>
      <h3 style={{ margin: "0 0 6px", fontSize: 15, color: "var(--ink)" }}>{title}</h3>
      <p style={{ margin: 0, maxWidth: 420, fontSize: 13, color: "var(--ink-2)" }}>{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          className="btn secondary small"
          onClick={onAction}
          data-testid="empty-state-primary-action"
          style={{ marginTop: 14 }}
        >
          {actionLabel}
        </button>
      )}
    </section>
  );
}

export function ErrorState({
  title,
  message,
  onRetry,
  retryLabel = "Tentar novamente",
  variant = "panel",
}: {
  title: string;
  message?: string | undefined;
  onRetry?: (() => void) | undefined;
  retryLabel?: string | undefined;
  variant?: "panel" | "compact" | undefined;
}) {
  return (
    <div
      role="alert"
      data-testid="feedback-error-state"
      className={`bh-error-state ${variant === "compact" ? "is-compact" : ""}`}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <span style={{ color: "var(--danger)", display: "inline-flex" }}>
          <IconAlert size={variant === "compact" ? 18 : 26} />
        </span>
        <div>
          <div style={{ fontWeight: 700, fontSize: variant === "compact" ? 13 : 15, color: "var(--ink)" }}>
            {title}
          </div>
          {message && (
            <div style={{ fontSize: 12.5, color: "var(--ink-2)", marginTop: 2 }}>{message}</div>
          )}
        </div>
      </div>
      {onRetry && (
        <button
          type="button"
          className="btn secondary small"
          onClick={onRetry}
          style={{ marginTop: variant === "compact" ? 0 : 12 }}
        >
          <IconRefresh size={14} />
          <span>{retryLabel}</span>
        </button>
      )}
    </div>
  );
}

export function StaleDataIndicator({
  lastUpdated,
  message = "Dados em cache local",
  onRefresh,
  isRefreshing = false,
}: {
  lastUpdated?: Date | string | null | undefined;
  message?: string | undefined;
  onRefresh?: (() => void) | undefined;
  isRefreshing?: boolean | undefined;
}) {
  if (!lastUpdated && !onRefresh) return null;
  const formatted =
    lastUpdated instanceof Date
      ? lastUpdated.toLocaleTimeString("pt-BR")
      : typeof lastUpdated === "string"
        ? lastUpdated
        : null;

  return (
    <div role="status" aria-live="polite" data-testid="feedback-stale-indicator" className="bh-stale-banner">
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <IconClock size={15} />
        <span>
          {message}
          {formatted ? ` · Última sincronização: ${formatted}` : ""}
        </span>
      </div>
      {onRefresh && (
        <button
          type="button"
          className="btn secondary small"
          onClick={onRefresh}
          disabled={isRefreshing}
        >
          <IconRefresh size={13} />
          <span>{isRefreshing ? "Sincronizando…" : "Atualizar"}</span>
        </button>
      )}
    </div>
  );
}

export function OperationalStateContainer({
  loading,
  error,
  isEmpty,
  emptyTitle = "Nenhum registro encontrado",
  emptyDescription = "Execute o fluxo demonstrativo ou crie um novo registro para visualizar dados.",
  emptyActionLabel,
  onEmptyAction,
  onRetry,
  lastUpdated,
  staleMessage,
  children,
}: {
  loading: boolean;
  error: string | null;
  isEmpty?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyActionLabel?: string;
  onEmptyAction?: () => void;
  onRetry?: () => void;
  lastUpdated?: Date | null;
  staleMessage?: string;
  children: React.ReactNode;
}) {
  if (loading && isEmpty !== false) {
    return <LoadingState variant="skeleton" />;
  }
  if (error && isEmpty !== false) {
    return (
      <ErrorState
        title="Não foi possível carregar este módulo"
        message={error}
        onRetry={onRetry}
      />
    );
  }
  return (
    <>
      {error && (
        <ErrorState
          variant="compact"
          title="Sincronização parcial com falha"
          message={error}
          onRetry={onRetry}
        />
      )}
      {!error && lastUpdated && staleMessage && (
        <StaleDataIndicator lastUpdated={lastUpdated} message={staleMessage} onRefresh={onRetry} isRefreshing={loading} />
      )}
      {isEmpty ? (
        <EmptyState
          title={emptyTitle}
          description={emptyDescription}
          actionLabel={emptyActionLabel}
          onAction={onEmptyAction}
        />
      ) : (
        children
      )}
    </>
  );
}
