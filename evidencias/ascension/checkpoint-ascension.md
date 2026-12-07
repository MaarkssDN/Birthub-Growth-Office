# CHECKPOINT ASCENSION — Birthub Growth Office (S13–S16)

Data: 2026-12-06. Coordenador ASCENSION (chat dedicado "Birthub Growth Office").
Árvore: `~/workspace/Birthub-Growth-Office/Birthub-Growth-Office-evoluido/`.

## Lock

- Original: `~/workspace/Birthub-Growth-Office/Birthub-Growth-Office-main/` —
  **intocado, verificado ao fim da ASCENSION**: 434/434 SHA-256 idênticos ao
  manifesto da G01 (`evidencias/genesis/g01/manifesto-original-sha256.txt`),
  re-conferido em 2026-12-06 (`evidencias/ascension/s16/original-434-check.log`).
  Nenhum arquivo do original foi apagado ou alterado.
- Cópia de trabalho: `~/workspace/Birthub-Growth-Office/Birthub-Growth-Office-evoluido/`
- Pacote final: `~/workspace/BIRTHUB-GROWTH-OFFICE-FINAL.zip` (pasta única
  `Birthub-Growth-Office/` na raiz do ZIP). SHA-256 e tamanho no sidecar
  `~/workspace/BIRTHUB-GROWTH-OFFICE-FINAL.zip.sha256` e no relatório de
  entrega do coordenador. Manifesto da árvore empacotada:
  `evidencias/ascension/s16/manifesto-final-sha256.txt` (dentro do pacote).
- Arquivos alterados pela ASCENSION (fontes; fora evidências/scripts):
  `apps/api/src/index.ts` (shutdown gracioso — S13/A-S13-01; inicializador
  `= undefined` — S15/D-S15-01),
  `apps/web/src/onda13-views.tsx` (labels pt-BR — S13/A-S13-02),
  `.env.example` (BGO_SESSION_SECRET documentada como reservada — S13/A-S13-03),
  `scripts/bgo-start.sh` + `scripts/bgo-start.ps1` (topologia Redis embutido — S14/A-S14-01),
  `scripts/bgo-common.ps1` + `scripts/bgo-status.ps1` (portas por env — S14/A-S14-02),
  `README.md` (reescrito — S16),
  `RELATORIO-TECNICO-FINAL.md` (novo — S16),
  `tests/ascension/ascension-s13.test.ts` (novo, 6 testes).

## Gates finais (logs em `evidencias/ascension/s15/`)

| Gate | Resultado |
|---|---|
| typecheck | exit 0 (`typecheck.log`) |
| lint | exit 0, 0 errors, 100 linhas "warning" — idêntico ao baseline GENESIS/AURORA/NEXUS (`lint.log`) |
| testes (vitest, com `REDISMS_SYSTEM_BINARY`) | **215 passed, 0 failed, 0 skipped — 43 arquivos** (`test.log`); baseline NEXUS 209/209 em 42 arquivos; +6 novos (S13) |
| build | exit 0 (`build.log`) |
| Regressão visual Playwright (Chromium headless) | **23/23 PASS** (`pw-aurora.log`); 5 screenshots em `s15/*.png` |
| E2E Playwright (Chromium headless) | **21/21 PASS** (`pw-nexus.log`); 7 screenshots em `s15/*.png` |
| Extração limpa Linux (S14, 2ª rodada) | install → generate offline → build → migrate (4/4) → start produção → health → login owner + /me → worker vivo (2/2 jobs) → stop; **PASS integral** (`clean-extract-master.log`) |
| Smoke SIGTERM do bundle da API (A-S13-01) | **PASS — exit 0 em 171 ms** (`06-sigterm.log`) |
| Validação do pacote ZIP (S16) | manifesto confere, typecheck/build exit 0, testes 215/215 (`validate-zip.log`) |

## Status por onda

- **S13 Auditoria interna — CONCLUÍDA (8/8).** NÃO é auditoria independente
  (G4 segue pendente). Varredura de segredos (só fixtures sintéticas de
  teste), auth/RBAC/preHandler, policy engine (L4/channel.send), isolamento
  loopback, dados sintéticos/OfferClaim/auditoria append-only — sem achado
  crítico. Corrigidos: O-N12-01 (API ignorava SIGTERM), O-N12-03 (badge
  `pending` em inglês), BGO_SESSION_SECRET documentada como usada sem ser
  lida. Testes de regressão 6/6. **Pendência: `pnpm audit` não concluído
  (S13-P01)** — sem afirmação sobre vulnerabilidades de dependências.
- **S14 Homologação Windows e extração limpa — CONCLUÍDA (8/8).** Scripts
  `.ps1`/`.sh` revisados; corrigidos: topologia do Redis embutido (a API
  tentaria um segundo Redis na porta 6387 — A-S14-01, provado na extração)
  e porta fixa 4181 nos health-checks PS1 (A-S14-02). **Windows BLOQUEADO
  (B2)** — sem Windows real aqui; checklist escrita
  (`s14/checklist-windows.md`). Extração limpa Linux PASS integral.
- **S15 E2E final e regressão — CONCLUÍDA (8/8).** Gates verdes (tabela
  acima); regressão visual 23/23 e E2E 21/21, sem regressão contra
  209/209, 23/23 e 21/21. Corrigida regressão de lint introduzida pela
  própria S13 (D-S15-01, `prefer-const` em `apiApp`).
- **S16 Ativação local e entrega — CONCLUÍDA (8/8).** README reescrito,
  `RELATORIO-TECNICO-FINAL.md` na raiz, manifesto SHA-256, pacote
  `BIRTHUB-GROWTH-OFFICE-FINAL.zip` gerado e validado a partir de extração
  limpa do próprio ZIP, original 434/434 re-verificado.

## Defeitos encontrados e corrigidos (resumo)

| # | Defeito | Onda |
|---|---------|------|
| A-S13-01 | API ignorava SIGTERM (O-N12-01 herdado): handler só fechava a fila; sem `app.close()` nem `process.exit()` — só morria com SIGKILL | S13 (prova comportamental na S14) |
| A-S13-02 | Badge de aprovação exibia `pending` em inglês (O-N12-03 herdado) | S13 |
| A-S13-03 | `BGO_SESSION_SECRET` documentada como variável de auth sem que nenhum código a lesse | S13 |
| A-S14-01 | `bgo-start.sh --worker` / `bgo-start.ps1 -Worker` com `BGO_REDIS_EMBEDDED=1` fariam a API subir um segundo Redis embutido (bind 6387 em conflito; enqueue → 503) | S14 |
| A-S14-02 | Health-checks PS1 com porta da API fixa em 4181, ignorando `BGO_API_PORT` | S14 |
| D-S15-01 | Regressão de lint da S13: `let apiApp` sem inicializador (`prefer-const`, error, lint exit 1) | S15 |

## Bloqueios (com evidência; nada simulado)

- **B1 (herdado):** `prisma migrate deploy/validate` bloqueado neste VM (P1001) — sem alteração.
- **B2 (herdado):** Windows real não homologado — sem alteração; checklist escrita, execução pendente no Windows do Marcelo.
- **B3/G172:** inferência real bloqueada por credencial — re-confirmado na S13/S14/S15 (`/api/ops/health` declara `g172: BLOQUEADO`). Nenhuma chamada real foi feita.
- **B4 (herdado):** sem Docker/auditor independente/credenciais externas — sem alteração. **G4/G7 seguem pendentes** (auditor independente e aprovação humana do Marcelo).
- **B5 (herdado):** sem CI — sem alteração.
- **B6 (GAP CENTRAL): FECHADO na N10** — sem alteração na ASCENSION; re-provado nos smokes S14/S15 (2/2 jobs).

## Incidentes de ambiente durante a ASCENSION (registro)

- **I-S13-01 (PATH):** `pnpm` sumiu do PATH novamente após restart do runtime
  (mesmo incidente da N12). Recuperado com `npm install -g pnpm@12.18.0`
  (versão pinada do `packageManager`). Nenhum arquivo do projeto alterado.
- **I-S13-02 (aprovação):** `pnpm audit --prod` não retornou resultado
  utilizável em 60 s e a confirmação associada expirou sem resposta — NÃO
  foi repetido (ver S13-P01). Nenhuma afirmação sobre vulnerabilidades.
- **I-S14-01 (driver):** a 1ª rodada da extração limpa declarou "jobs NÃO
  concluídos" por BUG DO DRIVER (lia `.completed` no topo do `queue/status`;
  o formato real é `counts.main.completed`) — o worker já tinha concluído.
  Driver corrigido e extração **re-executada integralmente**; logs vigentes
  são os da 2ª rodada.
- **I-S15-01 (pkill):** `pkill -f` com padrão presente na própria linha de
  comando matou o shell de execução ao parar a API dev (a API morreu como
  pretendido). Paradas posteriores usaram `fuser -k <porta>/tcp`.

## Riscos residuais e pendências (para o Marcelo)

- **P-01 — Decisão pendente do Marcelo: tema claro.** App dark-only; proposta
  com 23 pares AA em `scripts/aurora-contrast.mjs`. Nada implementado.
- **P-02 — S13-P01:** `pnpm audit` não concluído (ver I-S13-02).
- **P-03 — P-A07-01 a P-A07-04** (acessibilidade, herdado da AURORA).
- **P-04 — P-A06-01/02** (GLBs sem rig; sem `useGLTF.preload`).
- **P-05 — R-N12-03:** modo memória não compartilha estado entre processos.
- **P-06 — S14-O01/O02:** instalação limpa exige fallback `--ignore-scripts`
  sem acesso ao CDN; mensagem de fallback do `bgo-setup.ps1` circular.
- **P-07 — S15-O01:** parada de servidores dev pode deixar wrapper `tsx watch` vivo.
- **P-08:** docs das ondas 11/12 citam 110/128 testes (desatualizado); a suíte tem 215.

## Handoff (pós-ASCENSION)

1. **G4/G7 pendentes:** auditor independente + aprovação humana do Marcelo —
   nada na ASCENSION substitui isso. O pacote é uma entrega LOCAL para uso
   do Marcelo, não uma homologação de produção.
2. **Próximos passos sugeridos:** G7 (aprovação) → G4 (auditoria independente,
   inclui P-02) → B2 (homologação Windows com o checklist S14) → P-01 (tema
   claro) → roadmap N09 (ondas 16/17/19/20/21/22).
3. **Operação local:** topologia Redis documentada em
   `RELATORIO-TECNICO-FINAL.md` §7.4 (worker dono do embutido; API via
   `BGO_REDIS_URL`); drivers reutilizáveis: `s14/clean-extract.sh`
   (extração limpa) e `s16/validate-zip.sh` (validação do pacote).
4. **Senha de teste:** as senhas usadas nas validações foram geradas por
   execução, só via env, e apagadas ao fim — nenhuma está em log ou no pacote.

## Evidências

- `evidencias/ascension/s13/` — `relatorio-s13.md`, `varredura-segredos.log`.
- `evidencias/ascension/s14/` — `relatorio-s14.md`, `checklist-windows.md`,
  `clean-extract.sh`, `clean-extract-master.log`, `00-windows-bloqueado.log`,
  `01-copia.log` … `08-stop.log`, `06-sigterm.log`, `06-sigterm-api.log`.
- `evidencias/ascension/s15/` — `relatorio-s15.md`, `typecheck.log`,
  `lint.log`, `test.log`, `build.log`, `pw-aurora.log`, `pw-nexus.log`,
  `pw-aurora-s15.mjs`, `pw-nexus-s15.mjs`, `*.png` (12 screenshots).
- `evidencias/ascension/s16/` — `relatorio-s16.md`,
  `manifesto-final-sha256.txt`, `validate-zip.sh`, `validate-zip.log`,
  `validate-zip-*.log`, `original-434-check.log`.
- `RELATORIO-TECNICO-FINAL.md` (raiz da cópia evoluída), `README.md`.
- Testes: `tests/ascension/ascension-s13.test.ts` (6).
