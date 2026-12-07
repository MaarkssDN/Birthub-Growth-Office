# ABS07-T02 — Gerenciamento de foco (P-A07-02)

- **Estado: VALIDADA**
- **Data:** 2026-12-06

## O que foi feito

Novo hook compartilhado `apps/web/src/a11y.ts` — `useFocusTrap(isOpen, onClose,
{ initialFocusRef })`:

- ao abrir: salva quem tinha o foco; move o foco para o primeiro elemento
  focalizável do diálogo (ou para `initialFocusRef`);
- Tab/Shift+Tab presos dentro do diálogo (wrap no primeiro/último); o
  listener é registrado em captura, para nenhum handler interno furar o trap;
- Escape fecha; ao fechar, o foco volta a quem abriu.

Aplicado aos 4 modais da aplicação:

| Modal | Foco inicial | Trap | Escape | Retorno de foco |
|---|---|---|---|---|
| CaptureModal (`views.tsx`) | ✕ (mantido da A07) | sim (novo) | sim | sim |
| Novo Perfil ICP (`onda12-views.tsx`) | 1º campo | sim | sim (novo) | sim |
| Comparador de Versões (`onda12-views.tsx`) | 1º campo | sim | sim (novo) | sim |
| Nova Alegação (`onda12-views.tsx`) | 1º campo | sim | sim (novo) | sim |

Os 3 modais da onda12 ganharam ainda `role="dialog"`, `aria-modal="true"` e
`aria-labelledby` com `id` no título (não tinham semântica de diálogo).

Navegação entre telas/rotas (`App.tsx`): ao trocar de aba, o foco vai para
`<main id="main" tabIndex={-1}>` (fora da ordem de Tab; sem contorno via
`#main:focus { outline: none; }` no CSS, pois não é controle interativo).
A primeira renderização é ignorada (não rouba o foco na carga). O
`tabIndex={-1}` também faz o skip link ("Pular para o conteúdo") mover o
foco de fato para o `<main>`. Ordem de tabulação: DOM natural, sem
`tabIndex` positivo em lugar nenhum (mantido da A07).

## Prova runtime (Playwright, Chromium headless)

`scripts/abs07-a11y-runtime.mjs` — 37/37 PASS no total (ver T01/T03):

- CaptureModal: foco inicial no ✕, Tab preso (40 Tabs), Shift+Tab no
  primeiro volta ao último, Escape fecha, foco devolvido ao botão
  "Manifestar Interesse (Modal)" — 5/5.
- Modais Novo Perfil ICP, Comparar Versões e Nova Alegação: Tab preso
  (30 Tabs cada), Escape fecha, foco devolvido a quem abriu — 9/9.
- Troca de aba: `document.activeElement.id === "main"` — 1/1.

Evidência: `evidencias/ABSOLUTE/ABS07/ABS07-RUNTIME/a11y-runtime.{json,log}`.

## Validação

- Typecheck do web: exit 0.
- Nenhum teste quebrado por esta tarefa (gates completos na T07).
