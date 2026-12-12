---
name: Birthub Growth Office
description: Central de comando de uma operação comercial feita por agentes de IA, com decisão humana sobre tudo que sai do sistema.
colors:
  neon-cyan: "#00D4FF"
  neon-pink: "#FF2D9B"
  neon-gold: "#FFC107"
  signal-iris: "#8B7DFF"
  night-bg: "#0D0D0D"
  night-surface: "#14141A"
  night-surface-raised: "#1C1C24"
  night-ink: "#F8F9FF"
  night-ink-quiet: "#9EADC8"
  day-bg: "#F4F7FB"
  day-surface: "#FFFFFF"
  day-surface-raised: "#EDF2F7"
  day-ink: "#0F172A"
  day-ink-quiet: "#475569"
  day-cyan-ink: "#0369A1"
  day-iris-ink: "#6D28D9"
  day-gold-ink: "#92400E"
  day-pink-ink: "#BE185D"
  ok-night: "#4ADE80"
  ok-day: "#166534"
  danger-night: "#F87171"
  danger-day: "#B91C1C"
  on-neon: "#0D0D0D"
  action-deep: "#0099FF"
  on-action: "#03141F"
typography:
  display:
    fontFamily: "Sora, system-ui, -apple-system, sans-serif"
    fontSize: "2.2rem"
    fontWeight: 700
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "Sora, system-ui, -apple-system, sans-serif"
    fontSize: "1.45rem"
    fontWeight: 700
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Sora, system-ui, -apple-system, sans-serif"
    fontSize: "1.15rem"
    fontWeight: 700
    letterSpacing: "-0.02em"
  heading-small:
    fontFamily: "Sora, system-ui, -apple-system, sans-serif"
    fontSize: "1rem"
    fontWeight: 700
  figure:
    fontFamily: "Sora, system-ui, -apple-system, sans-serif"
    fontSize: "28px"
    fontWeight: 700
    fontFeature: "\"tnum\""
  body:
    fontFamily: "Inter, system-ui, -apple-system, sans-serif"
    fontSize: "14px"
    lineHeight: 1.5
  control:
    fontFamily: "Inter, system-ui, -apple-system, sans-serif"
    fontSize: "13.5px"
  small:
    fontFamily: "Inter, system-ui, -apple-system, sans-serif"
    fontSize: "13px"
  caption:
    fontFamily: "Inter, system-ui, -apple-system, sans-serif"
    fontSize: "12px"
  label:
    fontFamily: "Inter, system-ui, -apple-system, sans-serif"
    fontSize: "11px"
    fontWeight: 600
  data:
    fontFamily: "IBM Plex Mono, ui-monospace, monospace"
    fontSize: "12px"
    fontFeature: "\"tnum\""
rounded:
  xs: "6px"
  sm: "8px"
  button: "10px"
  control: "12px"
  panel: "14px"
  card: "16px"
  modal: "20px"
  pill: "9999px"
spacing:
  card-y: "22px"
  card-x: "24px"
  control-y: "10px"
  control-x: "14px"
components:
  button-primary:
    backgroundColor: "{colors.neon-cyan}"
    textColor: "{colors.on-action}"
    rounded: "{rounded.button}"
    padding: "10px 20px"
  input:
    backgroundColor: "{colors.night-surface-raised}"
    textColor: "{colors.night-ink}"
    rounded: "{rounded.control}"
    padding: "10px 14px"
  card:
    backgroundColor: "{colors.night-surface}"
    rounded: "{rounded.card}"
    padding: "22px 24px"
  badge:
    rounded: "{rounded.pill}"
    padding: "3px 10px"
    typography: "{typography.label}"
---

# Design System: Birthub Growth Office

Fonte da verdade dos valores: `apps/web/src/styles/official-identity.css` (tokens dos dois temas) e
`apps/web/src/styles.css` (base e componentes). Este arquivo descreve como usá-los. Se divergir do CSS,
vale o CSS e este arquivo deve ser corrigido.

## Overview

**Creative North Star: "A sala de controle do supervisor"** (proposta, a confirmar com o dono do produto)

O Growth Office é a mesa de onde uma pessoa acompanha muitos agentes trabalhando ao mesmo tempo. A
interface se comporta como uma sala de controle à noite: fundo quase preto, poucas luzes acesas, e cada
luz significa alguma coisa. O neon da marca não é decoração; ele marca o que pede atenção (ação,
pendência, estado). O resto fica quieto para que o supervisor veja em segundos o que espera decisão dele.

A segunda regra da sala é a honestidade: um painel de controle que mente é pior que nenhum. Simulado,
planejado e bloqueado aparecem sempre com o nome certo, e números vêm da API, nunca do código.

Rejeitados de propósito: aparência de template de IA (grade de cards iguais, gradiente em texto corrido,
brilho animado sem motivo), métricas inventadas para preencher espaço e códigos internos (G136, Onda 13)
como rótulo principal.

**Key Characteristics:**
- Escuro por padrão, com tema claro de verdade (variantes escurecidas que passam AA, não o neon invertido).
- Neon com função: ciano para ação e marca, dourado para atenção e simulação, rosa para destaque raro.
- Densidade de ferramenta de trabalho: listas, tabelas e fichas, não seções de landing page.
- Rótulo explica o trabalho; o código de rastreio fica num bloco "Rastreabilidade" recolhido.

## Colors

Três neons da marca sobre um fundo noturno, cada um com uma variante "tinta" para texto legível no tema claro.

### Primary
- **Ciano neon** (#00D4FF, claro: #0369A1 como texto): ação primária, marca, foco, item ativo do menu, H1.
- **Rosa neon** (#FF2D9B, claro: #BE185D): destaque raro e o terceiro tom do gradiente de marca.
- **Dourado neon** (#FFC107, claro: #92400E): atenção, pendência e o selo SIMULADO / SIMULAÇÃO.

### Secondary
- **Íris de sinal** (#8B7DFF, claro: #6D28D9): H2 e informação neutra (`--info-ink`, `--title-2`).

### Neutral
- **Fundo noturno** (#0D0D0D; claro #F4F7FB), **superfície** (#14141A; claro #FFFFFF),
  **superfície elevada** (#1C1C24; claro #EDF2F7) para campos e painéis internos.
- **Tinta** (#F8F9FF; claro #0F172A) e **tinta quieta** (#9EADC8; claro #475569) para texto secundário.
- Estados: ok `--ok-ink` (#4ADE80 / #166534), perigo `--danger-ink` (#F87171 / #B91C1C).

### Named Rules
**A Regra da Tinta.** Texto colorido usa sempre um token `*-ink`, `--title-*` ou `--sub-*`, que já tem a
variante AA do tema claro. Nunca escrever hex em texto: no tema claro o neon cai para menos de 2:1.

**A Regra do Selo Honesto.** REAL e SIMULADO usam `SimulationBadge`
(`apps/web/src/components/ui/StateBadge.tsx`). Se a API não informar, o selo diz NÃO INFORMADO.

## Typography

**Display:** Sora, para títulos (H1 a H4). Geométrica e firme, dá voz de comando sem gritar.
**Interface:** Inter, para corpo, campos e botões. **Dados:** IBM Plex Mono, para IDs, horários, códigos e valores tabulares.

### Hierarchy
- **H1** (Sora 700, 2.2rem, -0.02em, `--title-1`): título de página raro.
- **H2** (Sora 700, 1.45rem, `--title-2`): título de tela/seção.
- **H3** (Sora 700, 1.15rem, `--title-3`): bloco dentro da tela.
- **H4** (Sora 700, 1rem, `--title-4`): grupo dentro de um bloco.
- **Body** (Inter 400, 14px, 1.5): texto corrido, até ~70 caracteres por linha em textos explicativos.
- **Label/Badge** (Inter 600, 11px): selos e contadores.
- **Data** (IBM Plex Mono, números tabulares): horários, IDs truncados, custos.
- **Figura** (Sora 700, 28px, tabular): número principal de um indicador.
- **Controle / pequeno / legenda** (Inter 13,5 / 13 / 12px): botões e campos, texto de apoio, metadados.

Débito conhecido: o CSS ainda tem degraus quase iguais (9, 10, 10,5, 11,5, 12,5 e 15px; 1,05 a 1,3rem no portal).
Consolidar no ramo acima pede uma passada de tipografia com verificação no navegador.

Títulos usam `text-wrap: balance`. Títulos de tela em frase normal ("Ficha consolidada da oportunidade"), não Em Caixa De Título.

## Layout

- Casca: barra lateral fixa com grupos (Hub Central, Prospecção & ICP, Pipeline & Oferta, Agentes & IA, Governança & 3D) e área principal.
  No celular a barra vira menu sobreposto.
- Telas de operação usam `.ov-page` / `.ov-grid` / `.ov-split` (`styles/operations-views.css`).
  Duas colunas viram uma abaixo de 860 px (`.grid-2col`, `.ov-split`).
- Pontos de quebra em uso: 600, 768, 860, 900, 960 e 1024 px (max-width).
- Ritmo: cartões com 22 × 24 px de respiro; grupos internos com 8 a 12 px; seções separadas por 16 a 20 px.

## Elevation & Depth

Camadas tonais primeiro, sombra depois. A diferença entre fundo, superfície e superfície elevada faz a
maior parte do trabalho.

**Shadow Vocabulary**
- `--shadow-card` (`0 8px 24px rgba(0,0,0,.42)`): cartões.
- `--shadow-elevated` (`0 16px 40px rgba(0,0,0,.65)`): modais e menus sobrepostos.
- Brilhos `--glow-*` só no botão de destaque da marca (`.cta-neon`, o "Rodar fluxo demo" do Cockpit), nunca em painel de trabalho.

## Shapes

Cantos de 6 a 8 px em blocos internos pequenos, 10 px em botões, 12 px em campos, 14 px em painéis, 16 px em cartões, 20 px em modais e pílula em selos e contadores. Bordas de
1 px com `--line` (repouso) e `--line-strong` (ativo/hover). Sem listras laterais coloridas: um banner de
estado usa borda inteira tingida e fundo levemente tingido.

## Components

- **Botão primário** (`.btn`): gradiente de ação de #00D4FF a #0099FF, texto #03141F (6,2:1 no pior ponto), cantos de 10 px, foco com anel de 2 px.
  Variantes `.secondary` (contorno), `.danger`, `.small`. Desabilitado com 50% de opacidade.
- **Campos** (`input`, `select`, `textarea`): superfície elevada, borda `--border-input`; foco troca a borda para
  `--brand` com halo. Todo campo tem rótulo associado (`label htmlFor` ou `aria-label`).
- **Cartão** (`.card`): superfície, borda sutil, sombra de cartão; não aninhar cartões.
- **Selos** (`.badge` + `cyan|gold|green|red|iris|dim|success|warning|muted`): sempre com tinta do tema.
- **Contador do menu** (`.sidebar-count`): pílula com o número de pendências; o `aria-label` do item diz
  "N pendentes".
- **Painel de decisão** (`ApprovalDecisionPanel`): mostra ação proposta, destino e efeito esperado; a
  justificativa é obrigatória, escrita pelo aprovador, e o botão de confirmar fica desabilitado até ela existir.
- **Estados** (`OperationalStateContainer`): carregando, erro com "tentar de novo", vazio e desatualizado,
  em toda lista que vem da API.
- **Rastreabilidade** (`.ov-trace`, `TraceLine`): bloco recolhido com códigos de entrega e onda.

## Do's and Don'ts

- **Faça:** use tokens; teste o tema claro; mostre REAL/SIMULADO pelo `SimulationBadge`; deixe a decisão
  humana com confirmação e justificativa; respeite `prefers-reduced-motion` (o 3D e as transições já respeitam).
- **Faça:** dê ao rótulo o nome do trabalho e guarde o código nos detalhes.
- **Não faça:** número fixo no código para agentes, personas ou métricas; motivo de decisão preenchido
  automaticamente; gradiente em texto; hex de cor em texto; nomes, equipes ou permissões fixas da estrutura
  interna na interface.
