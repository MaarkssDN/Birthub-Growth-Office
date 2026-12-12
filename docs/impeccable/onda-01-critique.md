# Impeccable · critique — Onda 01 (antes)

Método: Assessment A em subagente isolado (somente leitura) · Assessment B = detector estático no contexto principal. Sem navegador: nenhuma tela foi renderizada; sem overlay visual.

## Design Health Score (Nielsen) — 17/40 · Poor

| # | Heurística | Nota | Próximo ponto |
|---|---|---|---|
| 1 | Visibilidade de status | 2 | F5, F6, F7, F12 |
| 2 | Mundo real | 2 | F16, F17 |
| 3 | Controle e liberdade | 2 | F14, F19, F20 |
| 4 | Consistência | 1 | F1, F3, F18 |
| 5 | Prevenção de erro | 1 | F8, F9 |
| 6 | Reconhecimento | 2 | F15, F22 |
| 7 | Flexibilidade | 2 | F14, F27 |
| 8 | Estética minimalista | 2 | F2, F23 |
| 9 | Recuperação de erro | 2 | F5, F6, F12 |
| 10 | Ajuda | 2 | F17 |

## Especificidade de design
Genérico. O shell é um admin SaaS intercambiável (sidebar com códigos, 4 KPI cards iguais, glow neon, uma cor por nível de título). O que é do produto — selos de simulação, Central de Aprovações, escritório 3D com lista acessível — aparece por texto, não por composição. Quatro dialetos visuais costurados. Detector: 8 achados (gradient-text ×4, Inter ×2 — identidade oficial, ai-color-palette ×2 em classe inexistente).

## Prioridades
- **F1 · P1** Tailwind sem Tailwind em `onda13-views.tsx`: Prontidão, Ficha e Métricas sem estrutura; BLOQUEADO invisível.
- **F2/F4 · P1** Títulos e selo SIMULAÇÃO falham contraste no tema claro (1,6–2,8:1).
- **F8/F9/F12 · P1** Aprovação: sem confirmação, erro silencioso, motivo inventado na trilha de auditoria.
- **F22 · P2** Aprovações enterrada no 15º item, sem contador; o demo devolve IDs truncados sem link.
- **F18 · P2** Vocabulário de estado inconsistente; "REAL" exibido quando falta o flag.

## Todos os achados (34)
| ID | P | H | Onde | O quê |
|---|---|---|---|---|
| F1 | P1 | H4 | onda13-views.tsx | Classes Tailwind sem Tailwind |
| F2 | P1 | H8/a11y | styles.css:32–35 | Headings com hex fixo, AA falha no claro |
| F3 | P1 | H4 | onda12/onda14 | Classes e variáveis CSS inexistentes |
| F4 | P1 | a11y | styles.css:99,286 | Selo SIMULAÇÃO/badges sem AA |
| F5 | P1 | H1/H9 | App.tsx:683 | Timeline sem loading/vazio/erro |
| F6 | P1 | H1/H9 | onda13:184,563 | Erros só no console; loading eterno |
| F7 | P2 | H1 | App.tsx:92, KpiCard | "—" igual para todos os estados |
| F8 | P1 | H5 | App.tsx:550, scout:530, onda13:520 | Decisões irreversíveis em 1 clique |
| F9 | P1 | H5 | App.tsx:420, scout:311 | Justificativa inventada na auditoria |
| F10 | P1 | a11y | styles.css:988 | Painel do escritório ilegível no claro |
| F11 | P1 | a11y | styles.css:359 | CTA branco sobre gradiente |
| F12 | P1 | H9 | App.tsx:417,800 | Falha na decisão some em silêncio |
| F13 | P2 | H1 | scout:386 etc. | Erro e sucesso na mesma cor, sem role |
| F14 | P2 | H3/H7 | App.tsx:744 | Aba só em estado; sem URL |
| F15 | P2 | H6 | navigation.ts | Ícones repetidos |
| F16 | P2 | H2 | App/onda12 | Status crus em inglês |
| F17 | P2 | H2 | vários | Códigos G1xx/Onda na UI |
| F18 | P2 | H4 | App:308, scout:925 | Vocabulário de estado; "REAL" falso |
| F19 | P2 | H3 | Sidebar.tsx:122 | Drawer sem Esc/foco |
| F20 | P2 | H3 | onda12:326,396 | Modais sem dialog/Esc/foco |
| F21 | P2 | a11y | CommandPalette.tsx | Sem semântica de listbox |
| F22 | P2 | H6 | navigation.ts:185 | Aprovações enterrada |
| F23 | P2 | H8 | App/Topbar/Sidebar | SIMULAÇÃO repetido 3× |
| F24 | P2 | a11y | scout:437, App:542, onda12:209 | Labels ausentes, div clicável |
| F25 | P2 | a11y | Office3D, characters | Loops ignoram reduced-motion |
| F26 | P2 | a11y | scout:1108, App:689 | Selecionado só por cor |
| F27 | P3 | H7 | scout:288, hooks.ts | Sem debounce/descartar resposta antiga |
| F28 | P3 | H1 | scout:591 | Dossiê abre fora da vista |
| F29 | P3 | H8 | styles.css:173 | Hover em card estático |
| F30 | P3 | H4 | App:211,352 | "…" sempre |
| F31 | P3 | a11y | styles.css:355 | Hover danger 3,8:1 |
| F32 | P3 | H2 | App:833, views:493 | "(Modal)" e rodapé técnico |
| F33 | P3 | a11y | styles.css:14 | smooth scroll sem reduced-motion |
| F34 | P3 | resp | onda12:185,540 | Grid 1fr 1fr sem quebra |
