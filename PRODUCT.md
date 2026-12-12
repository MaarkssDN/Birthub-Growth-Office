<!-- impeccable:product-schema 1 -->

# Birthub Growth Office — PRODUCT

## Platform

web

## Users

- **Usuário primário agora:** o supervisor humano (Marcelo) acompanhando a operação interna de agentes do Birthub. O protótipo é usado nessa operação para validar distribuição de trabalho, acompanhamento de entregas, aprovações e auditoria.
- **Situação de uso:** uma central de comando que ele abre várias vezes ao dia para ver o que os agentes propuseram, o que espera decisão dele e o que já foi feito, com trilha para conferir depois.
- **Futuro (não é escopo desta entrega):** o Growth Office será comercializado como módulo do Birthub 360 depois que os fluxos internos amadurecerem. A oferta comercial fica para depois da validação interna.

## Product Purpose

Centro de crescimento operado por agentes de IA com autonomia supervisionada. Os agentes analisam, propõem, preparam e simulam; o humano decide tudo que tem efeito fora do sistema. O sucesso é o supervisor conseguir distribuir trabalho, acompanhar entregas, decidir aprovações com contexto suficiente e auditar o que aconteceu, sem precisar abrir código ou logs.

## Positioning

Autonomia supervisionada com trilha de decisão completa: qualquer envio, publicação ou ação com efeito externo exige aprovação humana explícita, e a trilha registra a proposta do agente, quem decidiu, a justificativa escrita por quem decidiu e o resultado. A interface nunca apresenta como real o que é simulado.

## Operating Context

- Operação interna do Birthub, com o supervisor humano no comando.
- Fluxos principais: distribuição de trabalho entre agentes, acompanhamento de entregas, Central de Aprovações, auditoria e linha do tempo.
- Uso em desktop e celular; temas claro e escuro.

## Capabilities and Constraints

- Monorepo pnpm: `apps/web` (React 18 + Vite, CSS puro com tokens), `apps/api` (Fastify), `apps/worker`, pacotes em `packages/*`.
- Dados sintéticos apenas; estados de honestidade sempre visíveis: IMPLEMENTADO, SIMULADO, PLANEJADO, BLOQUEADO, PENDENTE_DE_VALIDACAO.
- O catálogo de personas e a contagem de agentes vêm dos dados reais da API. A interface diferencia **agentes cadastrados** de **agentes ativos naquele momento**; nenhum número é fixo no código.
- Aprovações: a decisão exige confirmação e justificativa escrita pelo aprovador (sem motivo preenchido automaticamente), mostrando a ação proposta, o destino e o efeito esperado.
- Códigos internos (G136, Onda 13 e similares) não aparecem como rótulo principal; a interface usa rótulos que explicam o trabalho e mantém os códigos nos detalhes para rastreabilidade.
- A interface não depende de nomes, equipes ou permissões fixas da estrutura interna, para o módulo poder atender outras organizações no futuro.
- Push, merge e deploy só com autorização explícita.

## Brand Commitments

- Paleta neon da identidade do repositório: ciano `#00D4FF`, rosa `#FF2D9B` e dourado `#FFC107` sobre fundo escuro `#0D0D0D`; no tema claro, variantes escurecidas que cumprem contraste AA.
- Tipografia: Sora (display), Inter (interface) e IBM Plex Mono (dados e códigos).
- Fonte da verdade dos tokens: `apps/web/src/styles/official-identity.css`.

## Evidence on Hand

- Dados sintéticos do seed e das APIs locais. Não existem métricas reais de clientes, depoimentos ou receita: não inventar.
- Reuniões realizadas e envios externos reais são zero até haver evidência; a interface mostra isso como está.

## Product Principles

1. O humano decide o que sai do sistema; a interface torna cada decisão informada e registrada.
2. Honestidade de estado acima de aparência: simulado nunca se passa por real.
3. Rastreabilidade sem ruído: o rótulo explica o trabalho, o código fica nos detalhes.
4. Genérico para outras organizações: nada de estrutura interna fixa na interface.

## Accessibility & Inclusion

WCAG 2.2 AA nos dois temas, navegação completa por teclado e respeito a `prefers-reduced-motion`.
