# PREFLIGHT GERAL — ABS01-T01 (Birthub Growth Office ABSOLUTE)

Data: 2026-12-06. Executor-coordenador ABS01. Árvore de trabalho:
`~/workspace/Birthub-Growth-Office-ABSOLUTE-work/Birthub-Growth-Office/`
(não foram editados o original, o evoluído nem o zip base).

## 1. Zip base

- Arquivo: `~/workspace/BIRTHUB-GROWTH-OFFICE-FINAL.zip`
- Tamanho: 37.285.647 bytes
- SHA-256 medido nesta onda: `9d9066929b17e6b4e3f892cbc1c9b63f3704f6d399a8352dbe6541d9d6939855`
- Esperado (Agente 00): `9d9066929b17e6b4e3f892cbc1c9b63f3704f6d399a8352dbe6541d9d6939855`
- **Resultado: CONFERE.**
- `unzip -t`: exit 0 — "No errors detected in compressed data" (log bruto:
  `evidencias/ABSOLUTE/ABS01/ABS01-T01/unzip-t.log`, copiado de `/tmp/abs01-unzip-t.log`).

## 2. Contagem de arquivos — reconciliação (653 vs 762)

| Método | Resultado |
|---|---|
| `find . -type f` na extração limpa do zip (`/tmp/abs01-verify/zipcheck`) | **653 arquivos** |
| `find . -type d` na mesma extração | 110 (inclui o `.` raiz → **109 diretórios** abaixo da raiz) |
| `unzip -l` do zip base | **762 entradas**, 41.243.862 bytes descompactados |
| Reconciliação | 653 arquivos + 109 diretórios = **762 entradas**. Exato. |
| `find -type f` na árvore de trabalho ABS01 | **653 arquivos** (antes das evidências ABS01; as evidências desta onda somam-se a partir daqui) |

O Marcelo contou 653 arquivos: correto — são os arquivos. O 762 do `unzip -l`
inclui os 109 diretórios. Não há divergência.

## 3. Manifesto interno (extração limpa do zip)

- Manifesto: `evidencias/ascension/s16/manifesto-final-sha256.txt` — **652 entradas**
  (653 arquivos − o próprio manifesto, que não se auto-lista).
- Verificação por SHA-256 em extração limpa (`/tmp/abs01-verify/zipcheck/Birthub-Growth-Office/`):
  **652 OK, 0 ausentes, 0 divergentes.**
- Log bruto: `evidencias/ABSOLUTE/ABS01/ABS01-T01/manifesto-check.log`.

## 4. Original preservado (434/434)

- Manifesto: `evidencias/genesis/g01/manifesto-original-sha256.txt` — 434 entradas.
- Verificação contra `~/workspace/Birthub-Growth-Office/Birthub-Growth-Office-main/`:
  **434 OK, 0 ausentes, 0 divergentes.**
- Log bruto: `evidencias/ABSOLUTE/ABS01/ABS01-T01/original-434-check.log`.

## 5. Ambiente

- Node v24.22.1, npm 10.9.4, pnpm 12.18.0 (global, via `npm i -g`).
- psql (PostgreSQL) 16.15; redis-server 7.4.0 em
  `~/workspace/Birthub-Growth-Office/redis-linux/redis-server`.
- Sem Docker; sem Windows real; sem credenciais externas.
- `node_modules` ausente na extração limpa (esperado): instalado nesta onda
  (ABS01-T04, `pnpm install --ignore-scripts`, log em `ABS01-T04/pnpm-install.log`).

## 6. Veredito T01

**VALIDADA.** Base íntegra, contagens reconciliadas, manifesto e original conferidos
por SHA-256 em extração limpa.
