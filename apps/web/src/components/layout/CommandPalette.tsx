import { useEffect, useMemo, useState } from "react";
import { IconSearch } from "../icons/Icons";
import { NAV_MODULES, type TabId } from "./navigation";
import { useFocusTrap } from "../ui/useFocusTrap";

export function CommandPalette({
  open,
  onClose,
  onSelectTab,
}: {
  open: boolean;
  onClose: () => void;
  onSelectTab: (tab: TabId) => void;
}) {
  const [query, setQuery] = useState("");
  const trapRef = useFocusTrap<HTMLDivElement>(open);
  const [selectedIndex, setSelectedIndex] = useState(0);

  const allItems = useMemo(
    () =>
      NAV_MODULES.flatMap((group) =>
        group.items.map((item) => ({
          ...item,
          groupTitle: group.title,
          groupCode: group.code,
        })),
      ),
    [],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allItems;
    return allItems.filter(
      (i) =>
        i.label.toLowerCase().includes(q) ||
        i.description.toLowerCase().includes(q) ||
        i.groupTitle.toLowerCase().includes(q),
    );
  }, [allItems, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query, open]);

  useEffect(() => {
    if (!open) {
      setQuery("");
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex((i) => Math.min(i + 1, Math.max(filtered.length - 1, 0)));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex((i) => Math.max(i - 1, 0));
      } else if (e.key === "Enter" && filtered[selectedIndex]) {
        e.preventDefault();
        onSelectTab(filtered[selectedIndex].id);
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, filtered, selectedIndex, onClose, onSelectTab]);

  if (!open) return null;

  return (
    <div
      ref={trapRef}
      className="bh-cmd-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Paleta de comandos"
      onClick={onClose}
    >
      <div className="bh-cmd-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="bh-cmd-input-row">
          <IconSearch size={18} />
          <input
            autoFocus
            type="text"
            placeholder="Buscar módulo, tela ou função (ex.: Pipeline, Scout, Aprovações)…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Buscar módulo"
          />
          <kbd className="bh-kbd">ESC</kbd>
        </div>

        <div className="bh-cmd-list">
          {filtered.length === 0 ? (
            <div style={{ padding: 20, textAlign: "center", color: "var(--ink-2)", fontSize: 13 }}>
              Nenhum módulo encontrado para “{query}”.
            </div>
          ) : (
            filtered.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                className={`bh-cmd-item ${idx === selectedIndex ? "is-selected" : ""}`}
                onClick={() => {
                  onSelectTab(item.id);
                  onClose();
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span className="sidebar-icon-well">{item.icon({ size: 15 })}</span>
                  <div>
                    <div style={{ fontWeight: 600 }}>{item.label}</div>
                    <div style={{ fontSize: 11.5, color: "var(--ink-2)" }}>{item.description}</div>
                  </div>
                </div>
                <span className="bh-kbd">{item.groupCode}</span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
