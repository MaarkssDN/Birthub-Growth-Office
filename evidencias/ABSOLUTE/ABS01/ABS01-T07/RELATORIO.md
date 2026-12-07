# ABS01-T07 — Infraestrutura de coordenação

Data: 2026-12-06. Executor-coordenador ABS01.

## Artefatos criados

- `evidencias/ABSOLUTE/LOCK.json` — locks por arquivo/pasta; dono da onda
  atual: ABS01-coordenador (árvore inteira + `evidencias/ABSOLUTE/` +
  `docs/onda-16/RECONCILIACAO-FEAT-ONDA-16.md`); original, evoluído e zip
  base travados para sempre (nunca editar).
- `evidencias/ABSOLUTE/MATRIZ-64.csv` — as 64 tarefas ABS01–ABS08 (onda,
  tarefa, título, dono, estado inicial, dependências). ABS01 com estados
  reais desta onda (T03 IMPLEMENTADA_NAO_VALIDADA; T04 VALIDADA_COM_RESSALVA;
  demais VALIDADA/CONCLUIDA); ABS02–ABS08 PENDENTE, dono a-definir.
- `evidencias/ABSOLUTE/HANDOFF.md` — modelo de handoff entre ondas (estado
  da árvore, tarefas, backlog herdado, bloqueios, decisões pendentes, regras).

## Plano das ondas seguintes (base: backlog T02 + roadmap ondas 16–30)

| Onda | Escopo | Base |
|---|---|---|
| ABS02 | Ondas 16–17: agentTask em steps + embeddings/memória/avaliações | Roadmap 16–17; backlog — |
| ABS03 | Ondas 19–20: cadências + LGPD | Roadmap 19–20 |
| ABS04 | Ondas 21–22: analytics + multi-workspace/RBAC | Roadmap 21–22 |
| ABS05 | Ondas 23–26: enriquecimento/importadores/omnichannel seguro + rate limiting centralizado + identidade em tarefas enfileiradas | Roadmap 23–26 |
| ABS06 | Infra PG/Redis/Prisma + E2E persistência + gates automatizados (+ remediação das 36 vulns do audit; + cobertura; + baseline G01-T05) | T06, T05, T02 |
| ABS07 | Acessibilidade 49 controles + mobile/foco + 3D (rig/preload) + lint 100 warnings (+ tema claro, decisão do Marcelo) | T02 (P-A07, P-A06, P-01) |
| ABS08 | Auditoria Silas (G4) + empacotamento final | T02, T03 |

Dependências externas (fora da VM, decisão do Marcelo): credencial free-tier
para G172/N11-T01; Windows real para B2/S14-T02; auditor independente (G4);
aprovação humana G7.

## Veredito T07

**CONCLUIDA.** LOCK.json, MATRIZ-64.csv e HANDOFF.md criados; plano das
ondas seguintes definido a partir do backlog real da T02.
