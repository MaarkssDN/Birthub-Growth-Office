# Onda 03 — distill, clarify, adapt, animate, delight

Feita a partir das respostas do supervisor (uso interno primeiro, autonomia supervisionada,
Central de Aprovações no Hub, rótulos no lugar de códigos).

## O que mudou
- **Central de Aprovações no Hub Central** (`navigation.ts`), logo abaixo do Cockpit, com contador de
  pendências na barra lateral (`Sidebar.tsx`, prop `counts`). O contador vem da API
  (`/approvals?status=pending`), atualiza ao trocar de aba, depois de decidir e depois do fluxo demo.
  O leitor de tela ouve "Central de Aprovações, N pendentes".
- **Decisão com confirmação** (`App.tsx`, `ApprovalDecisionPanel`): "Aprovar…"/"Rejeitar…" abrem um
  painel que mostra **ação proposta**, **destino** e **efeito esperado**, com justificativa escrita
  obrigatória (campo rotulado e focado ao abrir). O botão de confirmar fica desabilitado até haver
  texto. Erros da API aparecem no painel.
- **Motivo automático removido**: antes, se o campo ficava vazio, o app enviava "Autorizado na Central
  de Aprovações…" ou "rejeitado via UI". Agora só vai o texto que o aprovador escreveu.
- **Rótulos no lugar de códigos**: título "Central de Aprovações" (antes "(Fase 05 / G136)"); títulos do
  pipeline sem "G116 / Onda 11", "G133", "G134", "G135", "G136"; selo do portal "Ambiente local
  isolado" (antes "ONDA 14 · ISOLAMENTO 127.0.0.1"); aviso do sandbox sem "na Onda 12". Os códigos
  continuam em `<details>` "Rastreabilidade"/"Códigos" ou no `title`.
- **Rótulos para todos os tipos de proposta** que a API cria (inclui `draft.review`,
  `opportunity.outreach_review`, `icp.activate`, `offer.approve`, `dossier.approve_preparation`).
- **Agentes cadastrados x ativos**: o Cockpit troca o KPI "Leads / Missões" (que continua na linha de
  estado logo abaixo) por "Agentes ativos agora", com "de N cadastrados no catálogo". A tela de agentes
  mostra "Agentes ativos: X de Y cadastrados". Números vêm da API; nada fixo no código.
- **Honestidade de estado**: o selo "simulado" da tela de agentes só aparece quando a API diz
  `simulated: true` (antes era fixo).
- **Faixas laterais removidas** dos avisos do sandbox (borda inteira tingida no lugar).
- **Movimento reduzido**: rolagem suave só sem `prefers-reduced-motion`; no escritório 3D o holograma
  giratório, o anel pulsante e a esfera flutuante param quando o sistema pede menos movimento.

## Verificação
| Verificação | Resultado |
|---|---|
| `pnpm typecheck` | exit 0 |
| `pnpm lint` | exit 0, 83 avisos (sem aumento) |
| `pnpm build` | exit 0 |
| `pnpm test` | 160/162; as 2 falhas são as pré-existentes de PostgreSQL |
| Fluxo de aprovação no app inteiro em jsdom, com API local real (`onda-03-aprovacao.json`) | contador 4 → 3, painel com ação/destino/efeito, confirmar bloqueado sem texto, justificativa gravada igual ao digitado |
| Mesmo fluxo para rejeição (`onda-03-rejeicao.json`) | status `rejected`, justificativa gravada igual ao digitado |
| 3 telas restauradas em jsdom | sem classes indefinidas, sem inputs sem rótulo, sem códigos nos títulos |
| Detector Impeccable | só os 2 avisos de "Inter" (fonte da marca) |
| Navegador real, temas claro/escuro, teclado, 3D com movimento reduzido | NÃO EXECUTADO (sem navegador na nuvem) |

Observação do harness: a API em memória não tem usuário semeado, então o script simula só a resposta
de `/auth/me`; todas as outras chamadas vão para a API real no modo dev-auth com papel `approver`.
Os scripts estão em `docs/impeccable/harness/`.
