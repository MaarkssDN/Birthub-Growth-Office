# Gates automatizados de qualidade — BGO

> **Local e manual.** Não há CI externo (bloqueio B5). O gate é executado
> por um humano, localmente, antes de qualquer entrega — nunca como
> substituto da auditoria independente (G4) ou da aprovação humana (G7).

## O que roda

`scripts/bgo-gates.sh` (Linux/macOS; canônico) e `scripts/bgo-gates.ps1`
(Windows; espelho — **não testado aqui**, ver abaixo) rodam, nesta ordem:

| # | Verificação | Comando | Critério de falha |
|---|---|---|---|
| 0 | Pré-requisito | TCP 127.0.0.1:6387 | Redis real inacessível |
| 1 | typecheck | `pnpm typecheck` | exit ≠ 0 |
| 2 | lint | `pnpm lint` | erros > 0 ou warnings > 0 |
| 3 | testes | `pnpm test` | exit ≠ 0 (456 testes) |
| 4 | build | `pnpm build` | exit ≠ 0 |
| 5 | audit | `pnpm audit` | exit ≠ 0 (0 vulnerabilidades, qualquer severidade) |
| 6 | cobertura | `pnpm coverage` | execução falha, ou linhas < 80% ou branches < 61% |

Exit code agregado: **0 somente se todas as verificações bloqueantes
passarem**. Relatórios JSON + Markdown + log em `var/gates/`
(`var/` é gitignored — o relatório de uma execução de referência fica
copiado em `evidencias/ABSOLUTE/ABS07/ABS07-T06/`).

## Uso

```bash
# gate completo (recomendado antes de entregar)
./scripts/bgo-gates.sh

# sem cobertura (mais rápido; ~2 min a menos)
./scripts/bgo-gates.sh --skip-coverage

# tolerar mais warnings temporariamente (justificar no relatório)
./scripts/bgo-gates.sh --max-warnings 100

# relatório em outro diretório
./scripts/bgo-gates.sh --report-dir /tmp/gates
```

```powershell
# Windows (PowerShell 5.1+)
.\scripts\bgo-gates.ps1
.\scripts\bgo-gates.ps1 -SkipCoverage
```

## Limites e por que são esses

- **Lint — 0 warnings:** a ABS07-T05 zerou os warnings (95 → 0, sem nenhum
  `eslint-disable`; `MAX_WARNINGS=0` em `scripts/bgo-gates.sh`). O gate
  bloqueia qualquer warning novo. O teto anterior era 95 (baseline ABS05,
  re-confirmada na ABS06-T05).
- **Cobertura — pisos 80% linhas / 61% branches:** a realidade medida
  na ABS07-T06 (80,15% / 61,37%). O piso impede regressão silenciosa.
  A **meta 90%/80%** continua valendo como alvo, mas NÃO bloqueia o
  gate — a distância é relatada em cada execução (na ABS07-T06:
  9,85 p.p. em linhas, 18,63 p.p. em branches). Fechar a distância
  exige testes novos (UI, entrypoints, stores contra PG real).
- **Audit — 0 vulnerabilidades:** estado atingido na ABS06-T04
  (36 → 0). Qualquer vulnerabilidade nova falha o gate.

## Dependências do ambiente

- `pnpm` no PATH (`~/.local/bin/pnpm` no Linux).
- **Redis real em 127.0.0.1:6387** (o gate verifica antes de rodar).
- `REDISMS_SYSTEM_BINARY`: o script `.sh` exporta sozinho (resolve o
  binário do redis-memory-server); sem ele, as 7 suítes BullMQ falham
  no hook `beforeAll` por timeout (bloqueio B-ABS02-03) e o gate
  falharia por motivo errado. No Windows, a variável precisa apontar
  para um `redis-server.exe` local (não incluído no repo).

## Windows — estado real

O `.ps1` é um espelho por leitura do `.sh` e **não foi executado**:
PowerShell não existe no ambiente Linux desta onda (registrado na
ABS06-T07, bloqueio B-WIN). Antes de confiar no gate no Windows, rodar
uma vez com `-SkipCoverage` e conferir cada passo. O `.sh` é a
referência canônica; divergências resolvem-se a favor dele até a
homologação Windows.

## Execução de referência (ABS07-T06)

- **Data:** 2026-12-06 (noite, -03)
- **Resultado: PASS** — ver `evidencias/ABSOLUTE/ABS07/ABS07-T06/RELATORIO.md`
  e o relatório copiado em `evidencias/ABSOLUTE/ABS07/ABS07-T06/gates-*.md`
  (74 arquivos, 456 testes, 0 falha; cobertura 80,15% / 61,37%; lint 0/0;
  audit 0 vulnerabilidades).
