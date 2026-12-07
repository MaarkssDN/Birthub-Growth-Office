# ABS07-T01 — 49 controles sem nome acessível (P-A07-03)

- **Estado: VALIDADA**
- **Data:** 2026-12-06
- **Método:** o mesmo da A07 (`evidencias/aurora/a07/controles-sem-nome.txt`):
  um controle `<input>/<select>/<textarea>` tem nome acessível quando tem
  `aria-label`/`aria-labelledby`, está dentro de um `<label>`, ou tem `id`
  associado a um `<label htmlFor>`. Placeholder NÃO é nome.

## Medição (script, antes/depois)

Script: `scripts/abs07-scan-controls.mjs` (varre os 6 arquivos de views).

| Arquivo | Antes | Depois |
|---|---|---|
| `apps/web/src/scout.tsx` | 25 | 0 |
| `apps/web/src/onda12-views.tsx` | 16 | 0 |
| `apps/web/src/onda13-views.tsx` | 2 | 0 |
| `apps/web/src/onda14-views.tsx` | 6 | 0 |
| `apps/web/src/views.tsx` | 0 (+1 honeypot por desenho) | 0 (+1 honeypot por desenho) |
| `apps/web/src/App.tsx` | 0 | 0 |
| **TOTAL** | **49** | **0** |

- Antes: `evidencias/ABSOLUTE/ABS07/ABS07-T01/scan-antes.txt` (49).
- Depois: `evidencias/ABSOLUTE/ABS07/ABS07-T01/scan-depois.txt` (0).
- Honeypot anti-spam (`views.tsx:417`, `tabIndex={-1}`, fora da tela):
  intencional, não é defeito (A07 §1.3); o scanner o reporta à parte como
  "excluído por desenho" e não o conta.

## Correções (49, script `scripts/abs07-fix-controls.py`, ocorrência única)

- `scout.tsx` (25): `aria-label` com o texto do placeholder/rótulo vizinho
  (ex.: "Filtrar empresas por status de revisão", "ICP mínimo",
  "Preço de entrada por 1 milhão de tokens").
- `onda12-views.tsx` (16): 14 controles associados ao `<label>` irmão
  visível via `id` + `htmlFor` (ex.: `icp-form-name`, `claim-new-title`);
  2 sem rótulo visível receberam `aria-label` (filtros de status e categoria).
- `onda13-views.tsx` (2): `id="review-target-opp"` + `htmlFor` no rótulo
  "Oportunidade Alvo:"; `aria-label` no textarea de motivo de rejeição.
- `onda14-views.tsx` (6): `id` + `htmlFor` nos 6 rótulos visíveis
  (`diag-lead-name`, `diag-company`, `diag-provider`, `diag-interest`,
  `task-agent`, `task-input`). O `className="input"` foi mantido aqui e
  corrigido na T03 (classe passou a existir no CSS).

## Prova runtime (navegador, não só estática)

`scripts/abs07-a11y-runtime.mjs` (37/37 PASS): nas abas scout, icp,
offers, dossier e ai_providers e nos 3 modais da onda12, 30 controles
visíveis verificados no DOM renderizado, 0 sem nome. Detalhe em
`evidencias/ABSOLUTE/ABS07/ABS07-RUNTIME/a11y-runtime.{json,log}`.
(A varredura runtime cobre o subconjunto renderizado; a varredura estática
cobre os 67 controles do código-fonte.)

## Validação

- Typecheck do web: exit 0 após as edições.
- Nenhum teste quebrado por esta tarefa (gates completos na T07).
