import { useState } from "react";
import { BirthHubOfficialLogo } from "../brand/BirthHubLogo";
import { IconChevronLeft, IconChevronRight } from "../icons/Icons";
import { NAV_MODULES, type TabId } from "./navigation";
import { useFocusTrap } from "../ui/useFocusTrap";

interface SidebarProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  /** Contadores por aba (ex.: aprovações pendentes). Só aparece quando > 0. */
  counts?: Partial<Record<TabId, number>>;
}

const COLLAPSE_KEY = "@bgo:sidebar-collapsed";

export function Sidebar({ activeTab, onSelectTab, mobileOpen, onCloseMobile, counts }: SidebarProps) {
  const drawerRef = useFocusTrap<HTMLDivElement>(mobileOpen);
  const [collapsed, setCollapsed] = useState(() => {
    if (typeof window === "undefined") return false;
    return window.localStorage.getItem(COLLAPSE_KEY) === "true";
  });

  const toggleCollapse = () => {
    setCollapsed((prev) => {
      const next = !prev;
      if (typeof window !== "undefined") {
        window.localStorage.setItem(COLLAPSE_KEY, String(next));
      }
      return next;
    });
  };

  const renderContent = (isMobile: boolean) => {
    const isCompact = !isMobile && collapsed;
    return (
      <aside
        className={`bh-sidebar ${isCompact ? "is-collapsed" : ""}`}
        aria-label="Navegação principal"
      >
        <div className="bh-sidebar-header">
          <BirthHubOfficialLogo compact={isCompact} />
          {!isMobile ? (
            <button
              type="button"
              className="bh-icon-btn"
              onClick={toggleCollapse}
              aria-label={isCompact ? "Expandir barra lateral" : "Recolher barra lateral"}
              title={isCompact ? "Expandir menu" : "Recolher menu"}
              style={{ width: 28, height: 28 }}
            >
              {isCompact ? <IconChevronRight size={15} /> : <IconChevronLeft size={15} />}
            </button>
          ) : (
            <button
              type="button"
              className="bh-icon-btn"
              onClick={onCloseMobile}
              aria-label="Fechar menu"
              style={{ width: 28, height: 28 }}
            >
              ✕
            </button>
          )}
        </div>

        <nav className="bh-sidebar-scroll" aria-label="Módulos da plataforma">
          {NAV_MODULES.map((group) => (
            <div key={group.id}>
              {!isCompact && (
                <div className="bh-sidebar-group-title" title={`Código do módulo: ${group.code}`}>
                  <span>{group.title}</span>
                </div>
              )}
              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                {group.items.map((item) => {
                  const active = activeTab === item.id;
                  const activeClass = active ? `is-active-${group.accent}` : "";
                  const count = counts?.[item.id] ?? 0;
                  const countLabel = count > 0 ? `, ${count} ${count === 1 ? "pendente" : "pendentes"}` : "";
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`sidebar-nav-card ${activeClass}`}
                      onClick={() => {
                        onSelectTab(item.id);
                        if (isMobile) onCloseMobile();
                      }}
                      title={isCompact ? item.label : item.description}
                      aria-current={active ? "page" : undefined}
                      aria-label={`${item.label}${countLabel}`}
                    >
                      <span className="sidebar-icon-well">{item.icon({ size: 16 })}</span>
                      {!isCompact && (
                        <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                          {item.label}
                        </span>
                      )}
                      {count > 0 && (
                        <span className={`sidebar-count ${isCompact ? "is-compact" : ""}`} aria-hidden="true">
                          {count > 99 ? "99+" : count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="bh-sidebar-footer">
          <div style={{ display: "flex", alignItems: "center", justifyContent: isCompact ? "center" : "space-between", gap: 6 }}>
            <span className="sim-badge" title="Modo simulação: nenhum envio externo é realizado">
              {isCompact ? "SIM" : "SIMULAÇÃO"}
            </span>
            {!isCompact && (
              <span className="mono" style={{ fontSize: 10.5, color: "var(--ink-2)" }}>
                L0–L3
              </span>
            )}
          </div>
        </div>
      </aside>
    );
  };

  return (
    <>
      <div className="bh-sidebar-desktop">{renderContent(false)}</div>
      {mobileOpen && (
        <div
          ref={drawerRef}
          className="bh-mobile-drawer-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Menu de navegação"
          onClick={onCloseMobile}
        >
          <div onClick={(e) => e.stopPropagation()}>{renderContent(true)}</div>
        </div>
      )}
    </>
  );
}
