# PARECER DE AUDITORIA INDEPENDENTE (G4) — Missão ABSOLUTE do Birthub Growth Office

- **Auditor:** Agente 09 — Silas (auditoria independente; não é autor de nenhum trabalho auditado aqui)
- **Data:** 2026-12-07 (auditoria executada 07:14Z–07:30Z)
- **Alvo:** `~/workspace/BIRTHUB-GROWTH-OFFICE-ABSOLUTE.zip`
- **SHA-256 do alvo (conferido por mim):** `af6ec808cef656112e4c676b977beda8d7c0f2bc7a8907396cefed04df431f3a`
- **Tamanho (conferido):** 45.008.269 bytes
- **Sidecar SHA (conferido):** `~/workspace/BIRTHUB-GROWTH-OFFICE-ABSOLUTE.zip.sha256` — conteúdo idêntico ao SHA acima
- **Base de comparação:** `~/workspace/BIRTHUB-GROWTH-OFFICE-FINAL.zip`, SHA-256 `9d9066929b17e6b4e3f892cbc1c9b63f3704f6d399a8352dbe6541d9d6939855`, 37.285.647 bytes (conferido antes e depois; intacto)

## Veredito: APROVADO COM RESSALVAS — com 1 achado P0 bloqueando a liberação

O conteúdo técnico do pacote foi verificado por medição independente e está
sólido: manifesto íntegro, gates re-medidos, extração limpa funcional,
comparativo conferido por amostragem, governança conferida, originais
preservados. **Porém o artefato entregue contém uma contradição interna
(P0-01): as matrizes dentro do ZIP dizem que as tarefas de empacotamento
(ABS08-T06) e de checkpoint (ABS08-T08) ainda estão PENDENTE, enquanto o
relatório final dentro do mesmo ZIP afirma 0 PENDENTE.** O ZIP, como
entregue, não pode ser liberado como "final" — ele afirma duas coisas
opostas sobre o próprio estado de conclusão.

**O P0-01 deve ser resolvido antes de qualquer liberação:** re-empacotar
com as matrizes e o `LOCK.json` atualizados (os da árvore de trabalho),
gerar novo SHA e submeter o delta a re-auditoria. A correção é mecânica
(2 linhas em 2 CSVs + 1 entrada de lock; nenhum código muda), mas o novo
SHA exige verificação do delta — não basta trocar o número.

**Isto NÃO é GO.** G4 é este parecer; G7 é decisão do Marcelo. Homologação
Windows, integração real (G172), ondas 29/30 e os demais bloqueios seguem
pendentes, como o relatório final declara honestamente.

---

## 1. Integridade do pacote (verificado por mim)

| verificação | resultado |
|---|---|
| SHA-256 do ZIP | `af6ec808…f431f3a` — **confere** com o declarado |
| Tamanho | 45.008.269 bytes — **confere** |
| Entradas | 1219 (1019 arquivos em disco + 200 diretórios; o manifesto lista 1018 arquivos e o 1019º é o próprio manifesto) — **confere** |
| `unzip -l` | 1219 entradas, pasta única `Birthub-Growth-Office/` — **confere** |
| Manifesto `evidencias/ABSOLUTE/ABS08/manifesto-absolute-sha256.txt` | **1018/1018 SHA-256 OK** — verificado duas vezes, em duas extrações independentes (`sha256sum -c`: 1018 OK, 0 divergências). O manifesto não lista a si mesmo (única exceção admitida, como na S16) |
| SHA ≠ FINAL | `af6ec808…` ≠ `9d906692…` — **confere** (não é re-entrega do FINAL) |
| Arquivos proibidos no ZIP | 0 `.bak`, 0 `.sqlite`, 0 `.db`, 0 `.env`, 0 `node_modules/`, 0 `dist/` — **confere** |
| Varredura de segredos (amostra) | nenhum padrão de chave/API/PEM e nenhuma senha em claro fora de testes — **nada encontrado** |
| Sidecar `.sha256` | existe ao lado do ZIP, conteúdo idêntico ao SHA medido — **confere** |

Comandos (exemplos): `sha256sum BIRTHUB-GROWTH-OFFICE-ABSOLUTE.zip`,
`unzip -q` em pasta limpa, `sha256sum -c evidencias/ABSOLUTE/ABS08/manifesto-absolute-sha256.txt`
(1018 OK nas extrações `/tmp/silas-abs/abs-clean` e `/home/hatch/.silas-abs/abs-clean`).

## 2. Gates re-rodados por mim na extração limpa (disco persistente)

Extração limpa em `/home/hatch/.silas-abs/abs-clean/` (disco; `/tmp` é
tmpfs de 512 MB — ver observação O-01). Infra usada: Postgres 17.5 em
127.0.0.1:5437 + Redis 7.4.0 em 127.0.0.1:6387 (os mesmos da infra de
validação), `REDISMS_SYSTEM_BINARY` apontado, `pnpm install
--ignore-scripts` + `pnpm db:generate:offline` com o cache de engines
Linux. Comandos: `./scripts/bgo-gates.sh` (run 20261207T071557Z) e
re-execuções `pnpm test` / `pnpm coverage`.

| verificação | declarado pelo executor | **re-medido por mim** |
|---|---|---|
| typecheck | PASS | **PASS** (52 s) |
| lint | 0 erros / 0 warnings | **PASS — 0 erros / 0 warnings** (22 s) |
| testes | 458/458, 75/75 arquivos | **458 passed / 0 failed, 75/75 arquivos** (re-meditado após O-01; primeira tentativa 456/1/1 por falta de espaço em disco — ver O-01) |
| build | PASS | **PASS** (44 s) |
| audit (`pnpm audit`) | 0 vulnerabilities | **PASS — 0 vulnerabilities** (1 s) |
| cobertura linhas | 80,21% (4841/6035) | **80,21% (4841/6035)** — idêntico |
| cobertura branches | 61,41% (3636/5920) | **61,41% (3636/5920)** — idêntico |
| cobertura functions / statements | 71,04% / 76,04% | **71,04% / 76,04%** — idêntico |
| testes originais (43 arquivos) | 215/215 | **215 passed (215), 43 arquivos, exit 0** — re-rodado por mim a partir de `ABS08-T07/original-215-test-files.txt` |

Cobertura acima dos pisos (80%/61%) com margem estreita (+0,21 / +0,41
p.p.) e **abaixo da meta aspiracional (90%/80%)** — o relatório final
declara isso honestamente; não é achado, é fato registrado.

### O-01 — Observação: minha primeira tentativa de gates falhou por falta de espaço em `/tmp`

O run 20261207T071557Z deu OVERALL FAIL com 2 suítes falhando por
`No space left on device` (`tests/worker/abs07-channels-worker.test.ts` e
`tests/unit/pglite-persistence.test.ts`; o PGlite usa o tmpdir). Causa:
`/tmp` é tmpfs de 512 MB e estava 100% cheio — a mesma armadilha que o
executor documentou na ABS08-T05 tentativa 1. Após mover a extração para
disco persistente e apontar `TMPDIR` para disco, **os mesmos gates
passaram integralmente (458/458)**. As 2 falhas foram ambientais, não do
produto. Registro aqui para que o número FAIL do meu primeiro run não
seja lido fora de contexto: logs em `/home/hatch/.silas-abs/gates/`.

## 3. Validação de extração limpa funcional (por mim, no ZIP extraído)

Fluxo adaptado de `ABS08-T05/validate-clean.sh`, apontado para a minha
extração limpa (`/home/hatch/.silas-abs/abs-clean/Birthub-Growth-Office`,
2026-12-07 07:25:36Z–07:25:55Z; log em `/home/hatch/.silas-abs/validate.log`):

| passo | resultado |
|---|---|
| `pnpm db:migrate:pglite` | exit 0 |
| parar Postgres real 5437 | porta 5437 livre |
| `./scripts/bgo-start.sh` | exit 0 |
| health `http://127.0.0.1:4181/api/health` | `{"ok":true,"mode":"postgres","aiMode":"simulated","simulated":true,"persistence":"postgres","workspace":"birthub-growth"}` |
| arquivo de senha | existe, modo 0600, 33 bytes |
| login `owner@bgo.local` | exit 0, token presente |
| `/api/auth/me` | `{"email":"owner@bgo.local","name":"Proprietário BGO","role":"owner"}` |
| web `http://127.0.0.1:4180/` | HTTP 200 |
| `./scripts/bgo-stop.sh` | exit 0; API parada após o stop |
| religar Postgres 5437 | de volta (`pg_isready` OK) |

**OVERALL: PASS.** A senha do login não foi registrada em nenhum log
(só a existência do arquivo e o e-mail/role).

## 4. As 2 correções somente-teste da ABS08-T01 (verificado por diff FINAL × ABSOLUTE)

1. **`tests/unit/pglite-persistence.test.ts` — porta 5446 → 5442.**
   Diff confirma: só a constante `PORT` mudou (mais comentário explicativo).
   O arquivo existe no FINAL (porta 5446) e no ABSOLUTE (5442). **Somente teste.**
2. **`tests/queue/abs03-cadence-restart.test.ts` — `waitFor` no contador BullMQ.**
   O `counts.main.completed >= 1` passou a ser aguardado com o `waitFor` já
   existente no arquivo (até 15 s); a asserção não mudou e a execução do job
   continua provada antes pela timeline + estado `pending`. **Somente teste.**
   Nota: este arquivo **não existe no FINAL** — foi adicionado na ABS03; o
   comparativo o classifica corretamente como `adicionado` (ver P2-02).

As demais mudanças da ABS08-T01 (código de produto, documentadas no
relatório da T01) foram conferidas por diff e correspondem ao descrito:
`packages/db/src/store.ts` (seed não grava o arquivo de senha em runtime
de teste — correção I-ABS07-PW), `scripts/bgo-start.ps1` e
`scripts/bgo-start.sh` (remoção do `--` e repasse de `--port/--host`),
`README.md` (nota da armadilha). O `.ps1` registra por escrito que a
correção foi **por leitura e NÃO executada em Windows real (B-WIN)** —
declaração honesta. Nada disso foi escondido como "somente teste".

## 5. Comparativo FINAL × ABSOLUTE (conferido por amostragem real)

Base FINAL re-extraída em pasta limpa (653 arquivos — confere). Reconciliação:

| classe | declarado | **conferido por mim** |
|---|---|---|
| Arquivos no FINAL | 653 | **653** |
| Arquivos no ABSOLUTE (regra de empacotamento) | 1014 | **1014** (= 594 + 361 + 59; os 4 restantes até 1018 são os logs de empacotamento da T06, documentados no relatório da T06) |
| Idênticos | 594 | **594** (amostra aleatória de 8: 8/8 hash idêntico) |
| Alterados | 59 | **59** (amostra de 5: 5/5 com hash diferente; CSV com 59 `alterado`) |
| Adicionados | 361 | **361** (amostra de 5: 5/5 ausentes no FINAL e presentes no ABSOLUTE; CSV com 361 `adicionado`) |
| Removidos | 0 | **0** (nenhum arquivo do FINAL ausente no ABSOLUTE) |

CSV `COMPARATIVO-FINAL-ABSOLUTE.csv`: 420 linhas = 361 + 59 — confere.
Higiene do delta re-verificada na minha extração: nenhum `.bak` /
`.sqlite` / `.db` / `.env` / segredo. O comparativo está correto; a
diferença 1014 vs 1018 está explicada (e não é erro de contagem).

## 6. Governança (conferido por mim)

- **Catálogo:** `packages/agents/data/catalog-29.json` — **29 personas,
  29 IDs únicos, 6 com `mvp=true`: aegis, beacon, meridian, pledge,
  relay, scout.** 6 GLBs em `apps/web/public/assets/characters/glb/`
  (mesmos 6 IDs). `loadCatalog()` lança erro se o total for diferente de
  29 (`packages/agents/src/catalog.ts:82`). **Confere.**
- **Matriz 128** (`MATRIZ-128-REVERIFICADA.csv`, idêntica no ZIP e na
  árvore): 128 linhas — **122 VALIDADA / 3 PARCIAL / 2 REABERTA /
  1 BLOQUEADA. Confere.** Resíduo: PARCIAL G04-T02, G04-T07 (Windows),
  N09-T06 (tema claro); REABERTA N11-T01 (G172), S14-T02 (Windows);
  BLOQUEADA A06-T01 (rig GLB).
- **Ondas 16–30** (`MATRIZ-ONDAS-16-30.csv`): 15 linhas — **11 VALIDADA /
  2 PARCIAL (18, 23) / 2 PENDENTE (29, 30). Confere.** Sem
  `docs/onda-29/` nem `docs/onda-30/` — confere com PENDENTE.
- **Matriz 64 — ver P0-01.** Na **árvore de trabalho** (pós-T08):
  66 linhas — 59 VALIDADA / 6 CONCLUÍDA / 1 BLOQUEADA / 0 PENDENTE.
  No **ZIP**: 58 VALIDADA / 5 CONCLUÍDA / **2 PENDENTE** / 1 BLOQUEADA.
- **Originais:** `Birthub-Growth-Office-main/` verificado por mim contra
  o manifesto G01 (`evidencias/genesis/g01/manifesto-original-sha256.txt`):
  **434/434 SHA-256 OK, 0 divergências.** Nenhum arquivo do original
  modificado após 2026-12-06 12:00 UTC. Base FINAL intacta (SHA conferido
  antes e depois). **Confere.**

## 7. Bloqueios e pendências — honestidade das declarações

Verifiquei cada bloqueio/pendência do relatório final (§5) contra a
evidência citada. Todos estão declarados como bloqueios/pendências, nunca
como aprovados:

- Windows real / Docker / CI: declarados ausentes; `.ps1` corrigido por
  leitura, nunca executado em Windows. **Honesto.**
- G172 / inferência real: `activeProviderId=mock`, health declara
  `simulated:true` (re-medi por mim no health acima). **Honesto.**
- Ondas 29 e 30: PENDENTE, sem docs. **Honesto.**
- Cobertura abaixo da meta 90%/80%: declarado com os números exatos.
  **Honesto.**
- Rig GLB (A06-T01 BLOQUEADA, 0/6 com skin/joints): declarado como
  inviável sem refazer os modelos. **Honesto.**
- Onda 18 (piloto real) e onda 23 (ingestão CNPJ, 404 na fonte):
  declaradas PARCIAL com o bloqueio. **Honesto.**
- ABS01-T03 (reconciliação feat/onda-16): BLOQUEADA, sem `.git`.
  **Honesto.**
- `pnpm audit` (P-02 do relatório FINAL): resolvido — 0 vulnerabilidades
  re-medidas por mim no gate (ver §2); o relatório de vulnerabilidades da
  ABS08-T07 registra o histórico 36 → 0 com logs. **Honesto.**
- README desatualizado ("4 migrations", hoje 8 diretórios): o próprio
  relatório da T05 registra como cosmético. **Auto-declarado.**
- Nenhuma alegação de "GO", aprovação simulada ou teste simulado foi
  encontrada. O veredito do coordenador ("candidato verificado
  localmente, NÃO é GO") é coerente com as evidências.

---

## Achados

### P0 — deve ser resolvido antes de liberar

**P0-01 — As matrizes e o lock DENTRO DO ZIP estão desatualizados e
contradizem o relatório final do mesmo ZIP.**

- No ZIP, `evidencias/ABSOLUTE/ABS08/MATRIZ-64-CONSOLIDADA.csv` e
  `evidencias/ABSOLUTE/MATRIZ-64.csv` contam **58 VALIDADA / 5 CONCLUÍDA /
  2 PENDENTE / 1 BLOQUEADA** (PENDENTE: ABS08-T06 e ABS08-T08). Na árvore
  de trabalho (pós-T08), as mesmas matrizes contam **59 VALIDADA /
  6 CONCLUÍDA / 1 BLOQUEADA / 0 PENDENTE**.
- O relatório final dentro do ZIP
  (`ABS08-T07/RELATORIO-FINAL-ABSOLUTE.md`, §1 e §4) afirma
  "59 VALIDADA / 6 CONCLUÍDA / 1 BLOQUEADA / 0 PENDENTE" — **diretamente
  contradito pelas matrizes do mesmo artefato**.
- O `LOCK.json` dentro do ZIP mostra o lock ABS08 como `"estado":
  "ativo"` (sem `fim`); na árvore ele está `"liberado"`, `fim:
  "2026-12-07"`.
- Causa (identificada, não presumida): o empacotamento (T06,
  07:10:14Z) ocorreu **antes** de a T08 atualizar matrizes e lock
  (07:11Z). O relatório da T06 declara que o checkpoint e o relatório
  T06 ficam fora do ZIP — correto — mas as matrizes e o lock, que
  estavam dentro, ficaram com o estado pré-T08.
- Agravante: as matrizes do ZIP citam `CHECKPOINT-ABS08.md` como
  evidência de T06/T08, e esse arquivo **não está no ZIP**.
- **Exigência:** re-empacotar com matrizes e lock atualizados, gerar
  novo SHA e submeter o delta à re-auditoria. Nenhum código muda; a
  correção é mecânica, mas o SHA muda e o delta precisa ser verificado.

### P1

**P1-01 — A "versão anterior" (`Birthub-Growth-Office-evoluido/`) difere
do seu manifesto G01 em 35 de 482 arquivos.**

- Verificação por mim: `sha256sum -c
  evidencias/genesis/manifesto-evoluido-sha256.txt` no diretório evoluido:
  **35 FAILED** (ex.: `README.md`, `apps/api/src/app.ts`,
  `apps/web/src/styles.css`, `pnpm-lock.yaml`, `scripts/bgo-start.sh`,
  os 6 GLBs). O manifesto foi gerado em 2026-12-06 04:47 UTC; os 35
  arquivos têm mtime entre 04:53 e 07:02 UTC do mesmo dia.
- **Não foi causado pela ABSOLUTE:** nenhum arquivo do evoluido (nem do
  original) foi modificado após 2026-12-06 12:00 UTC — 0 arquivos nesse
  período. As 35 divergências são da finalização do FINAL (manhã de
  2026-12-06), herdadas pela ABSOLUTE.
- Impacto: a afirmação do relatório final (§7) de que a "versão
  anterior" está "intacta e não editada" não se sustenta contra o
  manifesto G01 — vale para o período ABSOLUTE, não para a história
  completa. Exigência: registrar no checkpoint/parecer que o evoluido
  difere do manifesto G01 em 35 arquivos desde a manhã de 2026-12-06
  (pré-ABSOLUTE). Não exige correção de código; exige correção do
  registro. O original (`-main/`) está intacto — 434/434, sem ressalva.

### P2

**P2-01 — Rótulo "64 tarefas" vs 66 linhas na matriz.**
A missão é descrita como "64 tarefas (8 ondas × 8)", mas a matriz tem
66 linhas (ABS02 executou 2 tarefas extras, T09/T10 da Onda 28 — fato
documentado no relatório da ABS08-T03). Os números 59/6/1 somam 66, não
64. O relatório da T08 ainda traz, numa frase, "59 VALIDADA /
**5 CONCLUÍDA** / 1 BLOQUEADA (66 linhas)" — 5 em vez de 6, contradizendo
a frase seguinte do mesmo relatório e o CSV. Corrigir o rótulo/typo no
re-empacotamento (P0-01).

**P2-02 — Erro factual no adendo do relatório da ABS08-T04.**
"As duas correções de robustez de teste da ABS08-T01; ambas existiam no
FINAL" — falso para `tests/queue/abs03-cadence-restart.test.ts`, que
**não existe no FINAL** (o CSV o classifica corretamente como
`adicionado`). As contagens 361/59 não são afetadas. Corrigir a frase.

**P2-03 — Imprecisão no relatório da ABS08-T06.**
Afirma que os logs da T05 "estão na árvore, não no pacote" — mas 5
arquivos `ABS08-T05/` **estão** no manifesto/ZIP (RELATORIO.md,
validate-clean*.log, validate-clean.sh). Corrigir a frase; nada a mudar
no pacote.

**P2-04 — `CHECKPOINT-ABS08.md` fora do ZIP, matrizes dentro referenciando-o.**
Consequência do P0-01: mesmo após o re-empacotamento, as matrizes
referenciarão um checkpoint que não está no artefato. Aceitável se
declarado (o relatório da T06 já declara a impossibilidade lógica), mas
o parecer recomenda incluir no ZIP um apontamento explícito de que o
checkpoint é sidecar, ou aceitar a referência externa como documentada.

## 8. O que NÃO foi verificado (limites desta auditoria)

- **Windows real:** sem Windows nesta VM; `.ps1` verificado só por
  leitura (mesmo limite do executor). B-WIN segue pendente.
- **Docker / CI:** inexistentes aqui; gates manuais, como declarado.
- **Inferência real / credenciais externas:** bloqueada (G172); nenhum
  teste com provedor real foi (nem pode ser) executado.
- **Playwright visual/E2E (23/23 e 21/21 da S15):** não re-executados
  por mim; aceitei os logs da S15/ABS07 como evidência histórica. Os
  testes Vitest (458) e a validação funcional cobrem o comportamento;
  a regressão visual não foi re-medida.
- **Conteúdo completo das 128 tarefas originais:** conferi as contagens
  e o resíduo (6 tarefas) contra os CSVs; não re-auditei cada evidência
  individual das ondas GENESIS–ASCENSION.
- **Migrações Prisma contra Postgres real:** a validação funcional usou
  PGlite (caminho documentado); `migrate deploy` contra PG 17.5 real foi
  homologado na ABS06, não re-executado aqui.

## 9. Conclusão

O pacote ABSOLUTE é tecnicamente sólido e todos os números centrais
foram re-medidos por mim com resultado idêntico ao declarado — com uma
única exceção material: **o artefato entregue contradiz a si mesmo
sobre a conclusão da missão (P0-01)**. Resolvido o P0-01 por
re-empacotamento + re-auditoria do delta, e registradas as ressalvas
P1/P2, o pacote estará em condições de ir a G7.

**Veredito: APROVADO COM RESSALVAS, com P0-01 bloqueando a liberação
até o re-empacotamento. Não é GO (G7 do Marcelo pendente).**

---

## Anexo — comandos executados (resumo)

```
sha256sum ~/workspace/BIRTHUB-GROWTH-OFFICE-ABSOLUTE.zip
  -> af6ec808cef656112e4c676b977beda8d7c0f2bc7a8907396cefed04df431f3a
sha256sum ~/workspace/BIRTHUB-GROWTH-OFFICE-FINAL.zip
  -> 9d9066929b17e6b4e3f892cbc1c9b63f3704f6d399a8352dbe6541d9d6939855
unzip -q BIRTHUB-GROWTH-OFFICE-ABSOLUTE.zip   (2 extrações limpas)
sha256sum -c evidencias/ABSOLUTE/ABS08/manifesto-absolute-sha256.txt
  -> 1018 OK (2x); único arquivo fora do manifesto: o próprio manifesto
find . -name '*.bak'/'*.sqlite'/'*.db'/'.env' + node_modules/dist -> 0
pnpm install --ignore-scripts; pnpm db:generate:offline
./scripts/bgo-gates.sh  (20261207T071557Z: typecheck PASS, lint 0/0 PASS,
  testes FAIL por ENOSPC em /tmp, build PASS, audit 0 vuln PASS,
  cobertura FAIL por ENOSPC — ver O-01)
pnpm test     (TMPDIR em disco) -> 458 passed / 0 failed, 75/75 arquivos
pnpm coverage (TMPDIR em disco) -> linhas 80,21% (4841/6035),
  branches 61,41% (3636/5920), functions 71,04%, statements 76,04%
pnpm vitest run <43 arquivos originais> -> 215 passed (215), exit 0
pnpm db:migrate:pglite; ./scripts/bgo-start.sh; curl /api/health;
  login owner@bgo.local; curl /api/auth/me; curl :4180/ (200);
  ./scripts/bgo-stop.sh; religar PG 5437 -> todos PASS
diff FINAL x ABSOLUTE: pglite-persistence.test.ts (5446->5442),
  bgo-start.ps1/.sh, packages/db/src/store.ts, README.md
python3: contagens das matrizes (128: 122/3/2/1; ondas 16-30: 11/2/2;
  matriz 64 ZIP: 58/5/2/1 vs árvore: 59/6/0/1); catálogo 29/29/6;
  comparativo CSV 361/59; amostragem de hashes idênticos/alterados/adicionados
sha256sum -c manifesto-original-sha256.txt (no -main/) -> 434/434 OK
sha256sum -c manifesto-evoluido-sha256.txt (no -evoluido/) -> 35 FAILED / 482
```

- Parecer arquivado como sidecar em:
  `~/workspace/Birthub-Growth-Office-ABSOLUTE-work/Birthub-Growth-Office/evidencias/ABSOLUTE/ABS08/PARECER-SILAS-ABSOLUTE.md`
  (fora do ZIP auditado, por impossibilidade lógica — o SHA do parecer
  não pode estar dentro do artefato que ele audita).
