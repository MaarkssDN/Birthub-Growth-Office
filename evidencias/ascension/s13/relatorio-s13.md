# S13 — Re-auditoria interna de segurança (ASCENSION)

Data: 2026-12-06. Coordenador ASCENSION (chat dedicado "Birthub Growth Office").
Árvore: `~/workspace/Birthub-Growth-Office/Birthub-Growth-Office-evoluido/`.

> **Escopo:** re-auditoria INTERNA. Não é auditoria independente — **G4 segue
> pendente** (auditor independente) e **G7 segue pendente** (aprovação humana
> do Marcelo). Nada aqui substitui qualquer um dos dois.

## Tarefas (8/8)

| # | Tarefa | Status |
|---|--------|--------|
| S13-T01 | Varredura de segredos em claro na árvore | Feita — evidência `varredura-segredos.log` |
| S13-T02 | Auth: scrypt/RBAC/preHandler/rate-limit/cookies | Verificada — sem achado crítico |
| S13-T03 | Policy engine: L4 alwaysBlocked, channel.send, autoaprovação | Verificada (testes existentes + re-leitura) |
| S13-T04 | Isolamento/loopback: binds, proxy Vite, hosts, portas | Verificada — sem achado |
| S13-T05 | Dependências (`pnpm audit`) | **NÃO CONCLUÍDA** — ver S13-P01 |
| S13-T06 | Dados sintéticos, OfferClaim, eventos/auditoria append-only | Verificada — sem achado |
| S13-T07 | Correção dos achados críticos com evidência | Feita — A-S13-01/02/03 |
| S13-T08 | Testes de regressão S13 | Feita — 6/6 (`tests/ascension/ascension-s13.test.ts`) |

## Achados

| # | Severidade | Achado | Ação |
|---|------------|--------|------|
| A-S13-01 | **ALTA (operação)** | O-N12-01 herdado: o bundle da API ignorava SIGTERM — o handler em `apps/api/src/index.ts` só fechava a fila BullMQ; o Fastify continuava escutando e o processo só morria com SIGKILL. Causa raiz confirmada por leitura: nenhum `app.close()` nem `process.exit()`. | **CORRIGIDO.** `shutdownGracefully()` único: fecha fila + `app.close()` + `process.exit(0)`, com guarda contra dupla execução e saída forçada em 10 s. Teste de regressão em `ascension-s13.test.ts`; prova comportamental no smoke da S14 (`s14/smoke-sigterm.log`). |
| A-S13-02 | BAIXA (cosmético) | O-N12-03 herdado: badge de aprovação exibia o valor bruto da API em inglês (`pending`, com `uppercase` no CSS) em `apps/web/src/onda13-views.tsx:473`. | **CORRIGIDO.** `APPROVAL_STATUS_LABELS` exportado: pending→Pendente, approved→Aprovado, rejected→Rejeitado; fallback para o valor bruto se surgir status novo. Teste de regressão em `ascension-s13.test.ts`. |
| A-S13-03 | BAIXA (doc) | `BGO_SESSION_SECRET` documentada no `.env.example` como variável de auth, mas **nenhum código a lê** (grep em `apps packages scripts`: 0 usos). Sessões usam token aleatório de 256 bits armazenado só como hash SHA-256 no servidor — não há assinatura que exigisse segredo. Risco: operador acreditar que trocar a variável invalida sessões (não invalida). | **CORRIGIDO.** Comentário no `.env.example` declarando a variável RESERVADA e não lida, com a explicação do mecanismo real. Teste de regressão em `ascension-s13.test.ts`. |
| A-S13-04 | INFO | Cookie de sessão `bgo_session` sem flag `secure` (`apps/api/src/app.ts`, login). Aceitável: a API só escuta loopback http (`127.0.0.1:4181`); `secure` quebraria o login local em http. `httpOnly` + `sameSite: "lax"` presentes. Sem ação. | Nenhuma. |
| A-S13-05 | INFO | `tests/api/api.test.ts` contém senhas literais (`senha-teste-123`, `errada-errada`, `qualquer123`) — são **fixtures sintéticas de teste**, usadas só contra store em memória nos testes; não há seed de produção com essas senhas. Sem ação. | Nenhuma. |

## Verificado sem achado crítico

- **Auth:** scrypt N=16384, salt aleatório, `timingSafeEqual`, dummy-hash contra
  enumeração de usuário (`packages/commercial/src/auth.ts`); login com
  rate-limit 5/IP/5 min; sessão 12 h, token 256 bits, só hash SHA-256
  persistido; logout revoga; senha inicial aleatória em arquivo 0600
  (`var/bgo-admin-initial-password.txt`, conferido: modo `600`); modo
  memória sem `BGO_SEED_OWNER_PASSWORD` desabilita login (fail-closed).
- **Autorização:** `preHandler` global em `apps/api/src/app.ts:396` exige
  autenticação em TODAS as rotas `/api/*` exceto health/login/logout/capture
  (pública por desenho, com honeypot + rate-limit 10/IP/h); rotas anteriores
  ao hook (backup/restore) usam `requireAuth` explícito + papel `owner`.
  RBAC: backup/restore só `owner`; decisão de aprovação só `owner`/`approver`;
  auditor não solicita ações operacionais. Confusão inicial da varredura
  (rotas sem `requireAuth` visível) foi desfeita pela leitura do hook —
  a cobertura é completa.
- **Policy engine:** `channel.send` negado mesmo COM aprovação + opt-in +
  canal permitido (W00, modo simulação); L4 `alwaysBlocked` para
  `payment.*`, `contract.*`, `campaign.mass_send`, `infra.*`, `tenant.*`,
  `policy.*:modify`, autoaprovação e `approval.self`; agente inativo ou
  desconhecido negado; ação sem regra negada por padrão. Cobertura por
  `tests/policies/policy.test.ts` (9 testes) + `tests/rbac/granular.test.ts`.
- **Isolamento:** nenhum `0.0.0.0` em `apps packages scripts infra prisma`;
  API/Web com host default `127.0.0.1` e portas 4180/4181; proxy Vite
  **recusa largada** se `VITE_API_URL` não for loopback; PGlite/Redis
  embutidos em 127.0.0.1:5437/6387; `.env` real ausente da árvore; `var/` e
  `.env` no `.gitignore`.
- **Chamadas externas:** só o gateway de IA faz `fetch` externo
  (OpenAI/Groq/Gemini/OpenRouter/Cloudflare/xAI) e ele é fail-closed:
  `aiModeFromEnv` só retorna `real` com as TRÊS condições
  (`BGO_AI_MODE=real` + `BGO_AI_ENABLED=1` + chave); default `simulated`
  (mock determinístico). Ollama só em loopback. G172 segue **BLOQUEADO**
  (sem credencial — nenhuma chamada real feita). `evidenceUrl` do catálogo
  de oferta são strings de dados internos, não buscadas.
- **Dados sintéticos / OfferClaim:** seed e captura marcam `synthetic`;
  contato exige provenance + consentimento, opt-out → `suppressed`;
  `approvedClaimIds()` é o conjunto usado nos rascunhos e no dossiê;
  `validateDraftClaims` bloqueia claims não aprovados.
- **Eventos/auditoria:** só existem `appendAudit`/`listAudit` (memória e
  Prisma) — nenhuma operação de apagar/alterar auditoria; eventos
  versionados via `packages/contracts` + outbox.
- **Catálogo:** 29 personas impostas por `throw` em `loadCatalog()`;
  6 ativos (`aegis/beacon/meridian/pledge/relay/scout`) — coberto por
  `tests/unit/catalog.test.ts`.

## Pendências da S13

- **S13-P01 — `pnpm audit` NÃO concluído.** A execução de
  `pnpm audit --prod` não retornou resultado utilizável em 60 s (sem saída)
  e a confirmação associada expirou sem resposta — **não foi repetida**.
  Consequência: **não se afirma aqui que não há vulnerabilidades de
  dependências**. Fica como pendência para execução com acesso ao registry
  aprovado (ou para o auditor independente, G4). Não é bloqueio para o
  pacote local, mas deve constar no relatório final como item aberto.
- **S13-P02 — sem CI (B5 herdado).** A auditoria de dependências não tem
  execução automática recorrente; idem para os gates.

## Arquivos alterados pela S13 (fontes; fora evidências)

- `apps/api/src/index.ts` (shutdown gracioso — A-S13-01)
- `apps/web/src/onda13-views.tsx` (labels pt-BR — A-S13-02)
- `.env.example` (comentário BGO_SESSION_SECRET — A-S13-03)
- `tests/ascension/ascension-s13.test.ts` (novo, 6 testes)

## Evidências

- `evidencias/ascension/s13/varredura-segredos.log` — varredura de segredos,
  binds, `.env`, `BGO_SESSION_SECRET` (saída bruta).
- `tests/ascension/ascension-s13.test.ts` — 6/6 PASS (rodada 2026-12-06).
