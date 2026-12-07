# ABS08-T06 — Empacotamento BIRTHUB-GROWTH-OFFICE-ABSOLUTE.zip — RELATÓRIO

- Driver: `package.sh` (nesta pasta; log-mestre `package.log`).
- Data: 2026-12-07 07:10:14Z (tentativa 2; tentativa 1 preservada em
  `package-tentativa1.log` e `manifesto-check-tentativa1.txt`).

## Entrega

| item | valor |
|---|---|
| Arquivo | `~/workspace/BIRTHUB-GROWTH-OFFICE-ABSOLUTE.zip` |
| SHA-256 | `af6ec808cef656112e4c676b977beda8d7c0f2bc7a8907396cefed04df431f3a` |
| Tamanho | 45.008.269 bytes |
| Entradas no ZIP | 1219 (1018 arquivos + 201 diretórios; pasta única `Birthub-Growth-Office/`) |
| Sidecar | `~/workspace/BIRTHUB-GROWTH-OFFICE-ABSOLUTE.zip.sha256` |
| Base FINAL (para comparação) | SHA-256 `9d9066929b17e6b4e3f892cbc1c9b63f3704f6d399a8352dbe6541d9d6939855`, 37.285.647 bytes |

**SHA diferente do FINAL: confirmado.** Se fosse igual, a entrega estaria errada.

## Verificações (todas PASS)

| verificação | resultado |
|---|---|
| SHA ≠ FINAL | PASS (`af6ec808…` ≠ `9d906692…`) |
| `unzip -t` (integridade) | PASS — sem erros |
| Manifesto vs. conteúdo do ZIP | PASS — **0 divergências** em 1018 entradas (`manifesto-check.txt`) |
| Arquivos no ZIP fora do manifesto | 1 — o próprio manifesto (exceção admitida, como na S16) |
| Higiene | PASS — nenhum `.bak`, `.sqlite`, `.db`, `.env`, `.pem`, `.key`, `password.txt` no ZIP |
| Exclusões S16 | `node_modules/`, `dist/`, `var/`, `coverage/`, `.git/`, `.env` real — fora do pacote |

## Conteúdo

- Manifesto: `evidencias/ABSOLUTE/ABS08/manifesto-absolute-sha256.txt`
  (1018 entradas; o próprio manifesto não está listado nele).
- Incluídos: fontes, docs, evidências (GENESIS/AURORA/NEXUS/ASCENSION/ABSOLUTE),
  scripts `.sh`/`.ps1`, README, `RELATORIO-TECNICO-FINAL.md`,
  `evidencias/ABSOLUTE/ABS08/ABS08-T07/RELATORIO-FINAL-ABSOLUTE.md`,
  comparativo FINAL × ABSOLUTE, matrizes, relatório de vulnerabilidades.
- Contagem no empacotamento: 1018 arquivos (o comparativo re-rodado às 07:09Z
  contava 1014; os 4 a mais são a própria evidência do empacotamento —
  `package.log`, `package-tentativa1.log`, `manifesto-check.txt`,
  `manifesto-check-tentativa1.txt` — gerados pelo driver durante o T06).

## Tentativa 1 — FAIL (07:09:45Z)

Manifesto com 1 divergência: o manifesto listava a si mesmo com o hash do
arquivo vazio — o redirect `> "$MANIFESTO"` criava o arquivo dentro do stage
antes do `find` enumerá-lo. Correção: gerar o manifesto fora do stage
(`$OUTDIR/manifesto-absolute-sha256.txt`) e copiá-lo para dentro. Tentativa 2:
0 divergências.

## O que NÃO está dentro do ZIP (por impossibilidade lógica, como na S16)

- O SHA-256 do próprio ZIP (sidecar `.sha256` ao lado do ZIP).
- O parecer do Silas (Agente 09): ele audita o ZIP **por hash**; o parecer
  sobre um hash não pode estar dentro do artefato com esse hash. Sidecar em
  `evidencias/ABSOLUTE/ABS08/PARECER-SILAS-*.md` após a auditoria.
- O checkpoint final (`CHECKPOINT-ABS08.md`, com SHA + parecer) e este
  relatório T06 (que contém o SHA): ficam na árvore, fora do pacote.
- Os logs da validação de extração limpa da T05 estão na árvore
  (`ABS08-T05/`) **e no pacote** — 5 arquivos no manifesto: `RELATORIO.md`,
  `validate-clean.log`, `validate-clean-tentativa1.log`,
  `validate-clean-tentativa2.log`, `validate-clean.sh`. O que ficou fora do
  pacote foi apenas o stage descartável da validação, não um arquivo
  versionado.

> **Correção P2-03 (2026-12-07, re-empacotamento P0-01):** a frase original
> deste item dizia que os logs da T05 estavam "na árvore, não no pacote" —
> falso: os 5 arquivos acima **estão** no manifesto/ZIP (conferido no
> parecer G4 do Silas). Nada muda no pacote; só o registro estava errado.

## Status

ABS08-T06 **VALIDADA**. Zip pronto para a auditoria independente do Silas
(sobre o hash exato `af6ec808…`).

## Adendo — re-empacotamento P0-01 (2026-12-07)

O parecer G4 do Silas (APROVADO COM RESSALVAS, 2026-12-07 07:14–07:30Z)
bloqueou a liberação com o achado P0-01: as matrizes e o `LOCK.json`
**dentro do ZIP** `af6ec808…` estavam desatualizados (58 VALIDADA / 5
CONCLUÍDA / 2 PENDENTE — ABS08-T06 e ABS08-T08) e contradiziam o relatório
final do mesmo ZIP (59/6/1/0 PENDENTE); o `LOCK.json` do ZIP mostrava o
lock ABS08 "ativo"; e as matrizes citavam `CHECKPOINT-ABS08.md`, que não
estava no ZIP. Causa: o empacotamento (07:10:14Z) ocorreu antes de a T08
atualizar matrizes e lock (07:11Z) e antes de o checkpoint existir.

Correção (mecânica, nenhum código do produto mudou):

- Matrizes na árvore já estavam no estado final (59 VALIDADA / 6 CONCLUÍDA /
  1 BLOQUEADA / 0 PENDENTE, 66 linhas) — conferidas, sem alteração.
- `LOCK.json` na árvore já estava liberado (ABS08, fim 2026-12-07) —
  conferido, sem alteração.
- `package.sh` corrigido: pré-voo que falha sem empacotar se o checkpoint
  não existir, se alguma matriz tiver PENDENTE, ou se o lock ABS08 não
  estiver liberado; exclusão explícita do parecer do Silas do stage;
  manifesto temporário gerado fora da árvore empacotada.
- O checkpoint e este relatório passam a ir **dentro** do pacote — a frase
  acima ("ficam na árvore, fora do pacote") valia para o primeiro
  empacotamento e fica como registro histórico; no re-empacotamento ambos
  estão no ZIP. Fora do pacote seguem apenas o SHA (sidecar `.sha256`) e o
  parecer do Silas (sidecar).
- O ZIP `af6ec808…` (45.008.269 bytes) foi preservado como
  `~/workspace/BIRTHUB-GROWTH-OFFICE-ABSOLUTE-af6ec808.zip`.
- Novo SHA, tamanho e horário exato do re-empacotamento: no sidecar
  `BIRTHUB-GROWTH-OFFICE-ABSOLUTE.zip.sha256` e no adendo sidecar
  `BIRTHUB-GROWTH-OFFICE-ABSOLUTE-REEMPACOTAMENTO-P0-01.md` (o SHA do
  próprio ZIP não pode constar dentro dele — mesma impossibilidade lógica
  registrada na S16 e no cabeçalho do relatório final).
- **Gates não re-rodados:** nenhuma linha de código mudou — só matrizes,
  lock, checkpoint, relatórios e o script de empacotamento. Os números de
  testes (458/458) e cobertura (80,21%/61,41%) seguem os medidos na
  ABS08-T01 e re-medidos pelo Silas na G4; nada foi re-medido aqui.
- Novo pacote: manifesto com 1022 entradas (1023 arquivos em disco no
  stage, incluindo o manifesto), 1223 entradas no ZIP; comparativo
  re-rodado: 653 (FINAL) → 1023 (árvore), 370 adicionados / 59 alterados /
  0 removidos / 594 idênticos (ver ABS08-T04/RELATORIO.md).
