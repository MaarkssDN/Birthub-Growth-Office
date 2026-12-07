/**
 * ABS07-T02 — Gerenciamento de foco (fecha P-A07-02, trap de foco no modal).
 *
 * useFocusTrap(isOpen, onClose): quando o modal abre, salva o elemento que
 * tinha o foco, move o foco para o primeiro elemento focalizável do diálogo
 * (ou para initialFocusRef, quando dado), prende Tab/Shift+Tab dentro do
 * diálogo, fecha com Escape e devolve o foco a quem abriu ao fechar.
 * O listener de teclado é registrado em captura para que nenhum handler
 * interno do modal consiga furar o trap.
 */
import { useEffect, useRef, type RefObject } from "react";

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), ' +
  'textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function getFocusableElements(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)].filter((el) => {
    if (el.closest("[hidden]")) return false;
    const rect = el.getBoundingClientRect();
    // Elemento visível (ou o próprio elemento ativo, ex.: foco via script).
    return rect.width > 0 || rect.height > 0 || el === document.activeElement;
  });
}

export function useFocusTrap(
  isOpen: boolean,
  onClose: () => void,
  opts?: { initialFocusRef?: RefObject<HTMLElement | null> },
): RefObject<HTMLDivElement> {
  const dialogRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<Element | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const initialFocusRef = opts?.initialFocusRef;

  useEffect(() => {
    if (!isOpen) return;
    openerRef.current = document.activeElement;
    const dialog = dialogRef.current;
    if (!dialog) return;
    const initial = initialFocusRef?.current ?? getFocusableElements(dialog)[0];
    initial?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key !== "Tab") return;
      const items = getFocusableElements(dialog);
      if (items.length === 0) {
        e.preventDefault();
        return;
      }
      const first = items[0]!;
      const last = items[items.length - 1]!;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      (openerRef.current as HTMLElement | null)?.focus?.();
    };
    // initialFocusRef é um ref estável; o trap é (re)instalado só ao abrir/fechar.
  }, [isOpen, initialFocusRef]);

  return dialogRef;
}
