# ABS06-T07 — Homologação Windows (por leitura — NÃO homologado)

- **Estado: BLOQUEADA (B-WIN) — sem Windows real; nada declarado homologado**
- **Data:** 2026-12-06 (noite, -03)
- **Scripts revisados por leitura:** `scripts/bgo-setup.ps1`,
  `scripts/bgo-start.ps1`, `scripts/bgo-status.ps1`,
  `scripts/bgo-stop.ps1`, `scripts/bgo-common.ps1` e
  `scripts/bgo-gates.ps1` (novo na T06)
- **Checklist atualizado:** `evidencias/ascension/s14/checklist-windows.md`

## Bloqueio B-WIN (evidência)

- PowerShell **ausente** neste ambiente: `which pwsh powershell` →
  exit 1 (2026-12-06). Nenhum interpretador PowerShell foi instalado
  (fora de escopo; R$ 0,00). **Não houve teste de sintaxe com o
  interpretador real e nenhuma execução Windows.**
- A única checagem executável aqui foi o balanceamento estrutural
  (`{}`, `()`, `[]` fora de strings/comentários, via tokenizador
  PowerShell simplificado): **6/6 arquivos OK**. Isso NÃO é homologação
  de sintaxe — é só a garantia de que não há chave/parêntese órfão
  visível por leitura.

## Correções por leitura (2)

1. **S14-O01 — mensagem circular do `bgo-setup.ps1` (corrigida):** o
   fallback do `pnpm install` dizia para rodar `pnpm db:generate`
   quando o generate falhava pelo mesmo motivo (download dos engines).
   A mensagem agora explica que repetir o comando não resolve e lista
   as três saídas: liberar `https://binaries.prisma.sh` no
   proxy/firewall; `PRISMA_ENGINES_MIRROR`; engines pré-baixados no
   cache local do Prisma.
2. **S14-O04 (novo) — porta do Web não era honrada (corrigida):** o
   `vite.config.ts` e os scripts `dev`/`preview` fixam `--port 4180`;
   `BGO_WEB_PORT` não existe no código do Web. Com `BGO_WEB_PORT`
   customizado, o start checava a porta customizada mas subia o Web
   na 4180, e o status reportava a porta customizada como "livre".
   Corrigido em `bgo-start.ps1`: a porta é repassada ao vite
   (`pnpm ... run preview -- --port $webPort --host 127.0.0.1`, idem
   para `dev`). A precedência do último `--port` foi **verificada no
   Linux** com o vite real: `vite preview --port 4180 --port 4185`
   sobe na 4185. Ainda precisa de validação no Windows.

## Verificado por leitura (sem alteração)

- **S14-O02 — porta da API:** `apps/api/src/index.ts` honra
  `BGO_API_PORT`/`BGO_API_HOST` (default 4181/127.0.0.1); `/api/health`
  devolve exatamente `{ok, mode, aiMode, simulated, persistence,
  workspace, time}` — os campos que `bgo-start.ps1` e
  `bgo-status.ps1` imprimem. O `Wait-BgoHealth -Port $apiPort` e o
  status com `BGO_API_PORT`/`BGO_WEB_PORT` estão coerentes com o
  código. Os scripts `dev`/`start:prod`/`preview` existem nos
  `package.json` de `apps/api`, `apps/web` e `apps/worker`; os
  artefatos `dist` checados pelo start (`apps/api/dist/index.cjs`,
  `apps/worker/dist/index.cjs`, `apps/web/dist/index.html`)
  correspondem aos builds (`esbuild`/`vite build`).
- **`bgo-stop.ps1`:** `MustContain` (`bgo/api`, `bgo/web`,
  `bgo/worker`) casa com a linha de comando do pnpm
  (`--filter @bgo/api` contém `bgo/api`); `taskkill /T` encerra a
  árvore (pnpm + node filho) — coerente com o comentário.
- **`bgo-common.ps1`:** `Assert-BgoNode` (≥ 20), `Assert-BgoPnpm`,
  `Import-BgoEnv` (não imprime valores), `Assert-BgoLoopback`
  (recusa bind externo) e `Get-BgoPortListener` (loopback) conferem
  por leitura.

## Observações registradas (não corrigidas nesta onda)

- **S14-O05:** `scripts/bgo-gates.ps1` nunca foi executado (mesmo
  B-WIN). Rodar uma vez com `-SkipCoverage` no Windows antes de
  confiar; o `.sh` é a referência canônica (`docs/gates.md`).
- **S14-O06:** o espelho Linux `scripts/bgo-start.sh` tem o mesmo
  problema da porta do Web (checa `BGO_WEB_PORT`, lança `preview` na
  4180 fixa). Fora do escopo desta tarefa (só .ps1); corrigir numa
  onda futura junto com a validação Windows.
- **S14-O03:** `bgo-backup.ps1` segue pendente de validação no Windows
  (wrapper de `bgo-backup.mjs`; recusa com API viva).
