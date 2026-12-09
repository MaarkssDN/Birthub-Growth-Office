import type { SessionUser } from "../../api";
import { useTheme } from "../../contexts/ThemeContext";
import { IconMenu, IconMoon, IconSearch, IconSun } from "../icons/Icons";
import { findNavContext, type TabId } from "./navigation";

export function AppTopbar({
  activeTab,
  user,
  onLogout,
  onOpenMobileMenu,
  onOpenCommandPalette,
}: {
  activeTab: TabId;
  user: SessionUser;
  onLogout: () => void;
  onOpenMobileMenu: () => void;
  onOpenCommandPalette: () => void;
}) {
  const { theme, toggleTheme } = useTheme();
  const { group, item } = findNavContext(activeTab);

  return (
    <header className="bh-topbar">
      <div className="bh-topbar-left">
        <button
          type="button"
          className="bh-icon-btn bh-mobile-menu-btn"
          onClick={onOpenMobileMenu}
          aria-label="Abrir menu"
        >
          <IconMenu size={18} />
        </button>

        <nav className="bh-breadcrumbs" aria-label="Breadcrumb">
          <span className="mono" style={{ fontSize: 11, color: "var(--brand)" }}>
            {group.code}
          </span>
          <span>/</span>
          <span>{group.title}</span>
          <span>/</span>
          <strong>{item.label}</strong>
        </nav>
      </div>

      <div className="bh-topbar-right">
        <button
          type="button"
          className="bh-cmd-trigger"
          onClick={onOpenCommandPalette}
          aria-label="Abrir paleta de comandos"
        >
          <IconSearch size={14} />
          <span>Ir para…</span>
          <kbd className="bh-kbd">Ctrl K</kbd>
        </button>

        <button
          type="button"
          className="bh-icon-btn"
          onClick={toggleTheme}
          aria-label={theme === "dark" ? "Alternar para tema claro" : "Alternar para tema escuro"}
          title={theme === "dark" ? "Tema claro" : "Tema escuro"}
        >
          {theme === "dark" ? <IconSun size={17} /> : <IconMoon size={17} />}
        </button>

        <span className="sim-badge">MODO SIMULAÇÃO</span>

        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            paddingLeft: 8,
            borderLeft: "1px solid var(--border-subtle)",
          }}
        >
          <span style={{ fontSize: 12.5, color: "var(--ink-2)" }}>
            <strong style={{ color: "var(--ink)" }}>{user.name}</strong> ·{" "}
            <span className="mono">{user.role}</span>
          </span>
          <button type="button" className="btn secondary small" onClick={onLogout}>
            Sair
          </button>
        </div>
      </div>
    </header>
  );
}
