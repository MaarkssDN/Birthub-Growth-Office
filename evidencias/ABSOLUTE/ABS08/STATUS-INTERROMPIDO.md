# ABS08 — STATUS DE INTERRUPÇÃO (não é o checkpoint final)

- Data: 2026-12-06 ~23:06 (-03)
- Coordenador: ABS08-coordenador (lock ATIVO em `evidencias/ABSOLUTE/LOCK.json`)
- Motivo da interrupção: aviso de segurança do sistema — o conteúdo de script
  do projeto lido durante a T04 (`evidencias/ascension/s16/validate-zip.sh`,
  via leitura de arquivo) falhou numa verificação de risco de execução. A
  orientação recebida proíbe extrair, instalar, compilar, testar ou executar
  esse conteúdo sem exceções por conta própria, e exige perguntar ao usuário
  (Marcelo) se deve prosseguir. Como subagente, não falo com o usuário
  diretamente: o bloqueio vai ao Agente 00 / orquestrador para confirmar com
  o Marcelo.
- NADA foi apagado: todas as edições abaixo estão salvas em disco na árvore
  de trabalho, NÃO commitadas (nenhum commit desta onda foi feito).

## O que foi concluído (com evidência em disco)

### ABS08-T01 — Correção I-ABS07-PW + `.ps1` (código pronto; gates NÃO concluídos)
- `packages/db/src/store.ts` — `seedStaticData()`: em runtime de teste
  (`VITEST=true` ou `NODE_ENV=test`) o seed gera a senha e cria o owner no
  banco efêmero, mas NÃO grava `var/bgo-admin-initial-password.txt`; caminho
  explícito via `BGO_ADMIN_PASSWORD_FILE` prevalece (intenção do operador).
- `scripts/bgo-start.ps1` — removido o `'--'` das 2 invocações do web (dev e
  preview); comentário corrigido registrando que o `--` era o mesmo padrão do
  bug do `bgo-start.sh` (a "verificação" citada no comentário original não
  continha `--`, portanto não cobria o código) e que NÃO foi executado em
  Windows real (B-WIN).
- `scripts/bgo-start.sh` — comentário atualizado (fix do `.ps1` por leitura).
- `README.md` — nota da armadilha atualizada (corrigida na ABS08-T01).
- `tests/unit/abs08-seed-password-file.test.ts` (novo, porta 5449) — **2/2
  PASS** em execução isolada (27,11 s): (1) init contra PGlite efêmero não
  toca o arquivo do repo e cria o owner no banco efêmero; (2)
  `BGO_ADMIN_PASSWORD_FILE` explícito continua gravando e a senha gravada
  verifica contra o hash (`verifyPassword` true).
- Arquivo de senha do owner: SHA-256 `97dff8ae955e1ae278409874a6018724fb6b5e4ac687cb86a99d7bbc74b7b6cb`
  ANTES e DEPOIS do teste isolado — inalterado.
- Gates completos (`scripts/bgo-gates.sh`, relatório em
  `evidencias/ABSOLUTE/ABS08/ABS08-T01/gates/`, log bruto em
  `evidencias/ABSOLUTE/ABS08/ABS08-T01/gates-full.log`): INICIADO 23:04:37Z,
  **INTERROMPIDO durante o typecheck** pelo bloqueio acima (processo
  encerrado com SIGTERM; log para no início do typecheck). Sem resultado de
  testes/build/lint/audit/cobertura desta onda. A prova "rodar a suíte não
  invalida mais a senha do owner" está PENDENTE do gates completo + login.
- `evidencias/ABSOLUTE/ABS08/ABS08-T01/pass-before-gates.sha256` existe;
  `pass-after-gates.sha256` NÃO foi gerado (gates interrompido).

### ABS08-T02 — Matriz final das 128 + ondas 16–30 (CONCLUÍDA)
- `evidencias/ABSOLUTE/ABS01/MATRIZ-128-REVERIFICADA.csv` atualizada:
  **122 VALIDADA / 3 PARCIAL / 2 REABERTA / 1 BLOQUEADA** (13 linhas tocadas;
  detalhe em `evidencias/ABSOLUTE/ABS08/ABS08-T02/RELATORIO.md`).
- `evidencias/ABSOLUTE/ABS08/MATRIZ-ONDAS-16-30.csv` (novo, 15 linhas):
  11 VALIDADA, 2 PARCIAL (18, 23), 2 PENDENTE (29, 30).

### ABS08-T03 — Matriz consolidada das 64 (CONCLUÍDA, salvo T04–T08)
- `evidencias/ABSOLUTE/ABS08/MATRIZ-64-CONSOLIDADA.csv` (novo, 66 linhas:
  55 VALIDADA / 5 CONCLUIDA / 5 PENDENTE / 1 BLOQUEADA; divergência das 2
  tarefas extras da Onda 28 registrada).
- `evidencias/ABSOLUTE/MATRIZ-64.csv` atualizada (ABS01-T03 → BLOQUEADA,
  ABS01-T04 → VALIDADA, ABS06-T05 → VALIDADA, títulos ABS08 do despacho).
- ABS08-T04…T08 marcadas PENDENTE na consolidada; atualização final
  prevista na T08.

## O que NÃO foi feito (bloqueado pelo aviso de segurança)

- **ABS08-T04 (comparativo FINAL × ABSOLUTE):** NÃO iniciado. O zip base foi
  apenas verificado por hash (SHA-256 `9d9066929b17e6b4e3f892cbc1c9b63f3704f6d399a8352dbe6541d9d6939855`,
  confere) e listado (`unzip -l`: 762 arquivos, pasta única
  `Birthub-Growth-Office/`, manifesto `evidencias/ascension/s16/manifesto-final-sha256.txt`
  DENTRO do zip). A extração para comparação NÃO foi feita.
- **ABS08-T05 (validação de extração limpa):** NÃO iniciada (exige install →
  generate → build → typecheck → lint → testes → start → login → stop).
- **ABS08-T06 (empacotamento):** NÃO iniciado. Nenhum
  `BIRTHUB-GROWTH-OFFICE-ABSOLUTE.zip` foi gerado; nenhum SHA novo existe.
- **ABS08-T07 (relatório final + audit):** NÃO iniciado (audit re-rodado
  pendente).
- **ABS08-T08 (checkpoint + handoff):** NÃO iniciado (este arquivo NÃO é o
  checkpoint; o checkpoint final continua pendente).

## Estado do git / arquivos

- `git status` (árvore de trabalho): modificados `README.md`,
  `evidencias/ABSOLUTE/ABS01/MATRIZ-128-REVERIFICADA.csv`,
  `evidencias/ABSOLUTE/LOCK.json`, `evidencias/ABSOLUTE/MATRIZ-64.csv`,
  `packages/db/src/store.ts`, `scripts/bgo-start.ps1`, `scripts/bgo-start.sh`;
  novos `evidencias/ABSOLUTE/ABS08/` e
  `tests/unit/abs08-seed-password-file.test.ts`. Nenhum commit desta onda.
- Infra no momento da interrupção: Postgres 17.5 em 127.0.0.1:5437 aceitando
  conexões; Redis 7.4.0 em 127.0.0.1:6387 respondendo PONG.
- Processos vitest de `Birth-Voices-360` visíveis no `ps` NÃO são desta onda
  e NÃO foram tocados.

## Próximo passo necessário

Confirmar com o Marcelo (via Agente 00) se a execução pode prosseguir apesar
do aviso — isto é, autorizar explicitamente: extrair o zip base, rodar
install/build/testes/gates sobre o conteúdo do projeto e empacotar o zip
final. Sem essa confirmação, T04–T08 permanecem BLOQUEADAS. Se autorizado,
retomar a partir da T04 (o gates da T01 deve ser re-rodado do zero) e depois
completar T05–T08 normalmente; nada do que foi feito precisa ser refeito,
salvo re-rodar os gates.
