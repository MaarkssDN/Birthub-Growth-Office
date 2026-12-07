# ABS01-T05 — Auditoria de dependências (baseline)

Data: 2026-12-06. Executor-coordenador ABS01. Log bruto: `pnpm-audit-full.log`.

## Resultado — AUDIT CONCLUÍDO (fecha a S13-P01)

`pnpm audit` (todas as dependências, sem `--prod`) retornou resultado
utilizável nesta onda, após duas tentativas frustradas:

- 1ª tentativa (`pnpm audit --prod`, timeout 120 s): **sem saída, exit 124**
  (timeout; log `pnpm-audit-prod.log` vazio — 0 bytes).
- 2ª tentativa (`npm audit --omit=dev`): **falhou imediatamente, exit 1,
  `ENOLOCK`** — o projeto usa pnpm (`pnpm-lock.yaml`); não existe
  `package-lock.json` e nenhum foi criado (criá-lo poluiria a árvore).
- 3ª tentativa (`pnpm audit`, timeout 300 s, em background): **SUCESSO**.

## Números reais

**36 vulnerabilidades: 3 critical, 25 high, 8 moderate, 0 low.**

| Pacote | Advisories | Severidade máx. | Notas |
|---|---|---|---|
| tar (node-tar) | 21 | high | Maioria symlink/PAX; quase todas `<8.0.0`. Transitiva (dev). |
| cross-spawn | 3 | **critical** | Injeção de comando no Windows (>=7.0.0 <7.1.0; >=7.0.4 <7.1.0; >=7.0.0 <7.1.1). Relevante p/ B2/Windows. |
| tinypool | 2 | **critical** | Prototype pollution → RCE (<=2.1.0; <2.1.2). Via Vitest. |
| zod | 1 | high | Exaustão de memória em coleções grandes (<4.6.6). **Dependência de runtime.** |
| effect | 1 | high | ReDoS em Schema.TemplateLiteral (<=3.22.0). |
| deepmerge-ts | 1 | high | Stack exhaustion (<8.0.0). |
| vitest | 1 | moderate | Path traversal via @vitest/mocker (>=2.1.0 <4.1.11). Dev. |
| @vitest/mocker | 2 | moderate | Path traversal + code injection em mock manual. Dev. |
| esbuild | 1 | moderate | Dev server aceita requisições de qualquer site (<=0.24.2). Dev; loopback mitiga. |
| uuid | 1 | moderate | Bounds check v3/v5/v6 (<11.1.1). |
| minimatch | 2 | moderate | DoS globparts + escape(). |

GHSA de referência (críticas): GHSA-5gmw-xhrv-c9v3, GHSA-85c8-ppgw-ccpr
(tinypool), GHSA-ghv9-86vm-4v8m (cross-spawn). Lista completa com GHSA,
versões vulneráveis e títulos no `pnpm-audit-full.log` (568 linhas, 36 blocos).

## Avaliação de exposição (honesta, não é parecer de segurança)

- Uso **local, loopback, sem deploy, sem dados reais**: a superfície de
  exploração é mínima; nenhuma das 36 é explorável por rede externa neste uso.
- As 3 críticas são transitivas de ferramentas de dev/teste (Vitest) e de
  spawn no Windows — nenhuma em rota HTTP da API em produção local.
- Exceção de atenção: `zod` (high) é dependência de runtime usada na validação
  de payloads; e `cross-spawn` (critical) afeta diretamente o cenário Windows
  (B2) quando homologado.
- **Nenhuma correção foi aplicada nesta onda** (remediação exige atualizar
  dependências e re-rodar todos os gates — escopo da ABS06).

## Veredito T05

**VALIDADA.** A auditoria que a S13 deixou pendente (S13-P01) foi concluída
com resultado real. A remediação das 36 vulnerabilidades é backlog da ABS06.
