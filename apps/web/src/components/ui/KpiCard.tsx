import type React from "react";

export type KpiAccent = "cyan" | "pink" | "gold" | "iris" | "success" | "danger";

export function KpiCard({
  label,
  value,
  meta,
  icon,
  accent = "cyan",
  isEmpty = false,
}: {
  label: string;
  value: string | number | null | undefined;
  meta?: string;
  icon?: React.ReactNode;
  accent?: KpiAccent;
  isEmpty?: boolean;
}) {
  const display = isEmpty || value === null || value === undefined || value === "" ? "—" : String(value);

  return (
    <div className="bh-platform-card bh-kpi-card" data-accent={accent}>
      <div className="bh-kpi-header">
        <p className="bh-kpi-label">{label}</p>
        {icon && (
          <span className="bh-kpi-icon-well" aria-hidden="true">
            {icon}
          </span>
        )}
      </div>
      <p className="bh-kpi-value">{display}</p>
      {meta && <div className="bh-kpi-meta">{meta}</div>}
    </div>
  );
}
