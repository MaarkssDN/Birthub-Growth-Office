# Impeccable — Onda 01 · Registro do estado inicial (antes de qualquer mudança)

Data: 2026-12-12 · Branch: `claude/project-thread-6mod7k` (mesmo commit de `main`: `87b92a3`) · Árvore limpa.

## Pré-requisitos

| Item | Situação |
|---|---|
| Skill Impeccable nesta sessão | **NÃO INSTALADA** (não há `.claude/skills/impeccable` neste repo nem no perfil). Fonte oficial: `github.com/pbakaus/impeccable` / `npx impeccable install` (impeccable.style). Instalação aguarda autorização do usuário. |
| Dependências (`node_modules`) | **AUSENTES** — `pnpm install` não executado; aguarda autorização. |
| Navegador para evidência visual | **AUSENTE** — `playwright-core` está no lockfile, mas nenhum binário de Chromium no container. |
| `DESIGN.md` / `PRODUCT.md` | Não existem. |
| Node / pnpm | Node 22.23.5, pnpm disponível em `/opt/node22/bin`. |

## Governança do repo (AGENTS.md)

Repo independente do Birthub 360°; dados só sintéticos; estados `IMPLEMENTADO / SIMULADO / PLANEJADO / BLOQUEADO / PENDENTE_DE_VALIDACAO` sempre visíveis; selo `SIMULAÇÃO`; commits locais atômicos; sem push/deploy automático.
Observação: a UI atual (commit `87b92a3`) usa a identidade "BIRTH HUB 360° Official Identity" (`styles/official-identity.css`, `BirthHubLogo.tsx`). Isso é design system, não arquivo/secret/banco do 360°, mas fica registrado como ponto de atenção para a Onda 02.

## Estrutura

Monorepo pnpm: `apps/web` (React 18 + Vite 6, sem router — navegação por estado `tab`), `apps/api` (Fastify :4181), `apps/worker`, `packages/{agents,ai,commercial,contracts,db,observability,ui}`.

## Rotas / telas (`apps/web/src/App.tsx`, `components/layout/navigation.ts`)

`TabId`: capture, dashboard, ai_providers, agents, leads, scout, pipeline, dossier, readiness, pilot_metrics, icp, communication, offers, missions, approvals, costs, catalog, timeline, office.
Grupos de navegação: HUB (Cockpit Operacional, Métricas Piloto, Prontidão Comercial), P01 Prospecção & ICP (Scout, ICP Dinâmico, Leads, Ficha Consolidada), P02 Pipeline & Oferta, e demais módulos em `navigation.ts`.

## Componentes

- Layout: `Sidebar.tsx`, `AppTopbar.tsx`, `CommandPalette.tsx`, `navigation.ts`
- Feedback: `OperationalState.tsx` (estados loading/empty/error)
- UI: `KpiCard.tsx`; ícones próprios `Icons.tsx`; marca `BirthHubLogo.tsx`
- Views grandes: `views.tsx` (914 l), `scout.tsx` (1594 l), `onda12/13/14-views.tsx`, `App.tsx` (934 l)
- Escritório 3D: `office/` (`@react-three/fiber`, `drei`, `three`)
- Tema: `contexts/ThemeContext.tsx` (dark padrão, light opcional, `localStorage @bgo:theme`, `data-theme` + classe no `<html>`)

## Identidade visual atual

Fontes self-hosted em `apps/web/public/fonts/`: Sora (display), Inter (UI), IBM Plex Mono (dados). Paleta neon via variáveis (`--cyan`, `--pink`, `--gold`, `--iris`), CSS em `styles.css` (1024 l) + `styles/official-identity.css` (849 l). Muito estilo inline em `App.tsx` (ex.: abas events/audit).

## Funcionalidades (a preservar)

Login local, fluxo demo E2E (`POST /api/demo/run`), leads, missões, aprovações humanas, catálogo de 29 personas, timeline/auditoria (events/audit), custos, provedores de IA, Scout (descoberta/importação), pipeline, ICP, comunicação (sandbox), ofertas, prontidão, métricas piloto, ficha consolidada, escritório 3D, captura pública.

## Comandos disponíveis (package.json)

Raiz: `pnpm lint`, `pnpm typecheck`, `pnpm test` (vitest `tests/**/*.test.ts`, ambiente node), `pnpm test:packages`, `pnpm build`.
Web: `typecheck`, `lint` (`eslint src`), `build` (`tsc --noEmit && vite build`), `test` (sem testes próprios; `--passWithNoTests`).
Não há suíte E2E de navegador nem teste visual/a11y automatizado no repo.

## Falhas preexistentes

**NÃO EXECUTADO** — lint, typecheck, testes e build dependem de `pnpm install`, que aguarda autorização. Serão registrados aqui assim que rodarem.
