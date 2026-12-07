# ABS04-T04 — RBAC granular (Onda 22) — RELATÓRIO

Data: 2026-12-06. Estado: **VALIDADA**.

## Papéis

Canônicos (pré-existentes, persistidos): `owner`, `operator`, `approver`,
`auditor`. A Onda 22 nomeia `operator`, `reviewer`, `admin`, `auditor` —
`admin` e `reviewer` são **aliases**, não papéis novos: `admin → owner`,
`reviewer → approver` (`packages/commercial/src/rbac.ts`, `normalizeRole`).
O `actorOf` da API normaliza o header `x-bgo-role` (dev-auth) e a sessão;
o que é persistido continua canônico.

Matriz (`ROLE_PERMISSIONS`):

| Papel | mutar | decidir aprovações | gerenciar workspace | operar (importar/enfileirar) | exportar |
|---|---|---|---|---|---|
| owner / admin | sim | sim | sim | sim | sim |
| operator | sim | não | não | sim | sim |
| approver / reviewer | sim | sim | não | não | sim |
| auditor | **não** | não | não | não | sim (leitura) |

Seeds: `Store` passa a semear `user_operator` e `user_auditor` (mesma senha
seed `BGO_SEED_OWNER_PASSWORD`; sem ela, login bloqueado como os demais).

## Guarda global (API)

`apps/api/src/app.ts`, hooks registrados após `requireAuth`:

- `preHandler`: todo `POST/PUT/PATCH/DELETE` com ator auditor → **403**
  antes de qualquer rota, exceto `POST /api/auth/login` e `/api/auth/logout`
  (o auditor precisa autenticar e sair). Sem ator, a rota decide (401 ou
  rota pública). As verificações por rota continuam valendo (piso).
- `onResponse`: toda mutação autenticada gera um `AuditEvent` de transporte
  `http.<método> <rota>` com ator, papel, status e outcome (allowed/denied)
  — complemento da auditoria de negócio que as rotas já emitem, nunca
  substituto. Falha de escrita de auditoria nunca quebra a resposta
  (`.catch(() => undefined)`).

## Testes (evidência)

- `tests/unit/abs04-rbac.test.ts` (5): aliases, `canMutate`, matriz,
  decidir/gerenciar, allowlist de mutações do auditor.
- `tests/api/abs04-api.test.ts` — varredura do auditor em **46 rotas de
  mutação** (leads, missões, aprovações, ICP, oferta, scout, oportunidades,
  cadência, LGPD, backup/restore, tarifas, policy, demo, IA, comunicação,
  workspace config): todas **403**. Login do auditor NÃO é 403 (allowlist);
  leitura (`GET /api/analytics/funnel`, `GET /api/leads`) → 200.
- Auditoria por usuário: após `PUT /api/workspace/config` como owner e como
  auditor, o audit log contém `http.put /api/workspace/config` allowed com
  ator `user:owner_1` e denied com ator `user:auditor_1`.
- Suíte completa (T07) sem regressão — ver `ABS04-T07/RELATORIO.md`.
