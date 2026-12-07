# S16 — Ativação local e entrega (ASCENSION)

Data: 2026-12-06. Coordenador ASCENSION (chat dedicado "Birthub Growth Office").
Árvore: `~/workspace/Birthub-Growth-Office/Birthub-Growth-Office-evoluido/`.

## Tarefas (8/8)

| # | Tarefa | Status |
|---|--------|--------|
| S16-T01 | README da cópia evoluída atualizado (estado final, install/operação Linux+Windows, Prisma no Windows) | Feita |
| S16-T02 | Relatório técnico final `RELATORIO-TECNICO-FINAL.md` na raiz da cópia | Feita |
| S16-T03 | Manifesto SHA-256 da árvore final | Feita — `s16/manifesto-final-sha256.txt` |
| S16-T04 | Pacote final `~/workspace/BIRTHUB-GROWTH-OFFICE-FINAL.zip` | Feita — ver sidecar `.sha256` |
| S16-T05 | Validação do ZIP a partir de extração limpa (manifesto + typecheck + build + testes) | Feita — `s16/validate-zip.log` |
| S16-T06 | Verificação do original 434/434 | Feita — `s16/original-434-check.log` |
| S16-T07 | Checkpoint ASCENSION | Feita — `evidencias/ascension/checkpoint-ascension.md` |
| S16-T08 | Relatório de entrega ao Orquestrador Humano (G7) | Feita — relatório final do coordenador |

## Pacote

- **Arquivo:** `~/workspace/BIRTHUB-GROWTH-OFFICE-FINAL.zip`
- **SHA-256 e tamanho:** no sidecar `~/workspace/BIRTHUB-GROWTH-OFFICE-FINAL.zip.sha256`
  (mesmo diretório do ZIP) e no relatório de entrega do coordenador.
  O hash do ZIP **não** consta dentro do próprio ZIP (impossibilidade
  lógica: qualquer arquivo dentro dele alteraria o hash).
- **Estrutura interna:** pasta única `Birthub-Growth-Office/` na raiz do ZIP.
- **Incluído:** fontes, docs, evidências (GENESIS/AURORA/NEXUS/ASCENSION),
  scripts `.sh`/`.ps1`, README, `RELATORIO-TECNICO-FINAL.md`, manifesto SHA-256.
- **Excluído:** `node_modules/`, `dist/`, `var/` (dados locais, inclui a
  senha inicial gerada), `.env` real, binários Prisma, `coverage/`, `.git/`.
- **Manifesto:** `evidencias/ascension/s16/manifesto-final-sha256.txt`
  (dentro do pacote). O próprio manifesto não está listado nele; na
  verificação, ele é a única exceção admitida como "arquivo extra".

## Validação do ZIP (extração limpa — `s16/validate-zip.sh`)

Cópia descartável a partir do ZIP (não da árvore): manifesto conferido
(`sha256sum -c`, 0 divergências), `pnpm install` (fallback
`--ignore-scripts`, como na S14), `pnpm db:generate:offline`,
`pnpm typecheck` exit 0, `pnpm build` exit 0, `pnpm test` 215/215.
Ver `s16/validate-zip.log` (log-mestre) e `s16/validate-zip-*.log`
(logs por etapa). Nota: o log da validação foi gerado APÓS o
empacotamento e por isso NÃO está dentro do pacote — ele é evidência
sobre o pacote, não parte dele.

## Arquivos alterados pela S16 (fontes; fora evidências)

- `README.md` (reescrito — estado final)
- `RELATORIO-TECNICO-FINAL.md` (novo, na raiz da cópia evoluída)
- `evidencias/ascension/s16/validate-zip.sh` (novo, driver reutilizável)

## Evidências

- `evidencias/ascension/s16/manifesto-final-sha256.txt` — manifesto do pacote.
- `evidencias/ascension/s16/validate-zip.sh`, `validate-zip.log`, `validate-zip-*.log`
- `evidencias/ascension/s16/original-434-check.log` — original 434/434.
- `evidencias/ascension/checkpoint-ascension.md` — checkpoint da missão.
- Sidecar: `~/workspace/BIRTHUB-GROWTH-OFFICE-FINAL.zip.sha256` (fora da árvore).
