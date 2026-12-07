# ABS08-T02 — Matriz final das 128 tarefas originais + matriz das ondas 16–30

- Data: 2026-12-06
- Coordenador: ABS08-coordenador
- Estado: **VALIDADA**

## Entregas

1. `evidencias/ABSOLUTE/ABS01/MATRIZ-128-REVERIFICADA.csv` — atualizada para o
   estado FINAL (128 linhas; cada tarefa VALIDADA/PARCIAL/REABERTA/BLOQUEADA
   com evidência e onde foi resolvida nas ABS01–ABS07).
2. `evidencias/ABSOLUTE/ABS08/MATRIZ-ONDAS-16-30.csv` — matriz de
   implementação das ondas 16 a 30 (15 linhas, uma por onda, com estado e
   evidência).

## Matriz 128 — contagem final

| Estado | Antes (ABS01) | Final (ABS08) |
|---|---|---|
| VALIDADA | 115 | **122** |
| PARCIAL | 10 | **3** |
| REABERTA | 3 | **2** |
| BLOQUEADA | 0 | **1** |
| Total | 128 | 128 |

## Mudanças aplicadas (13 linhas tocadas)

| Tarefa | Antes | Final | Onde foi resolvida |
|---|---|---|---|
| G01-T05 Reprodução da baseline | PARCIAL (logs perdidos) | VALIDADA | ABS07-T06(a): baseline re-gerada (gates 20261206T224100Z, OVERALL PASS, 456 testes). Os logs originais seguem perdidos; o resultado foi re-provado e a baseline documentada existe. |
| G03-T04 migrate deploy BLOQUEADO (P1001) | PARCIAL | VALIDADA | ABS06-T01: migrate deploy homologado contra Postgres 17.5 real (8/8 migrations); o P1001 era limitação do PGlite. |
| G04-T02 Revisão scripts (sem execução) | PARCIAL | PARCIAL | Sem mudança de estado: revisão por leitura apenas; ABS08-T01 re-verificou os .ps1 por leitura (fix do `--`); execução segue BLOQUEADA (B-WIN). |
| G04-T07 Gates em ambiente novo + NÃO homologado em Windows | PARCIAL | PARCIAL | Gates Linux verdes (ABS07: 456 testes); homologação Windows BLOQUEADA (B2/B-WIN). |
| A06-T01 Inventário GLB (rig ausente) | PARCIAL | BLOQUEADA | ABS07-T04: 0/6 GLBs têm rig esquelético (0 skins/joints); rig INVIÁVEL sem refazer os modelos (re-skinning no Blender). Não feito; registrado. |
| A06-T08 useGLTF.preload ausente | PARCIAL | VALIDADA | ABS07-T04: preload dos 6 GLBs + animação de entrada. |
| A07-T04 :focus-visible + trap de foco | PARCIAL | VALIDADA | ABS07-T02: trap completo nos 4 modais (5/5 + 9/9 + 1/1 Playwright). |
| A07-T07 Nome acessível em todos os controles | PARCIAL | VALIDADA | ABS07-T01: 49 controles sem nome → 0 (scanner + runtime 37/37 PASS). |
| A07-T08 Menu hambúrguer + input onda14 | PARCIAL | VALIDADA | ABS07-T03: menu ≤768px + classes `.input`/`.input-field`/`.select-input`. |
| N09-T06 Persistência de preferências (tema claro) | PARCIAL | PARCIAL | Proposta de tema claro 23/23 pares AA verificada (ABS07-T07); NÃO implementada — decisão do Marcelo pendente (P-01). |
| N11-T01 Integração real autorizada (G172) | REABERTA | REABERTA | Segue BLOQUEADA por credencial: nenhuma chamada real; `activeProviderId=mock`. Depende de credencial free-tier autorizada (decisão do Marcelo). |
| S13-T05 Dependências (pnpm audit) | REABERTA | VALIDADA | ABS01-T05 (baseline) + ABS06-T06 (36 vulns → 0); audit 0 vulnerabilidades na ABS07 (re-rodado na ABS08-T07). |
| S14-T02 Homologação Windows | REABERTA | REABERTA | Segue BLOQUEADA (B2/B-WIN); checklist escrita; .ps1 corrigido por leitura na ABS08-T01; execução depende do Windows do Marcelo. |

## Resíduo final das 128 (6 tarefas não-VALIDADA)

- **PARCIAL (3):** G04-T02, G04-T07 (Windows, B-WIN), N09-T06 (tema claro, P-01).
- **REABERTA (2):** N11-T01 (integração real, G172), S14-T02 (Windows, B-WIN).
- **BLOQUEADA (1):** A06-T01 (rig GLB inviável sem refazer os modelos).

Nenhuma das 6 depende de trabalho restante na missão ABSOLUTE: 4 aguardam
o Marcelo/Windows, 1 aguarda credencial autorizada (G172), 1 é inviável por
desenho (refazer modelos 3D).

## Matriz ondas 16–30 (resumo)

| Ondas | Estado |
|---|---|
| 16, 17, 19, 20, 21, 22, 24, 25, 26, 27, 28 | VALIDADA (11) |
| 18, 23 | PARCIAL (2) — 18: hardening feito, piloto real BLOQUEADO (G172); 23: spike validado, ingestão BLOQUEADA (B-ABS05-01, 404) |
| 29, 30 | PENDENTE (2) — não executadas na missão ABSOLUTE; sem `docs/onda-29/` nem `docs/onda-30/` |

Detalhe por onda em `MATRIZ-ONDAS-16-30.csv`.
