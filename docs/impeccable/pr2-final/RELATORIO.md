# Growth Office · PR #2 · entrega das deliberações de 12/12/2026

Relatório individual pedido pelo Marcelo. Tudo abaixo foi rodado na nuvem, na branch
`claude/project-thread-6mod7k`. Os arquivos de evidência estão nesta pasta.

## O que foi pedido e o que foi feito

| Pedido | Estado | Evidência |
| --- | --- | --- |
| Confirmação humana e justificativa obrigatória no Scout | IMPLEMENTADO · TESTADO | `final-scout.json`, testes de API onda10/onda11 |
| Confirmação humana e justificativa obrigatória na Ficha Consolidada | IMPLEMENTADO · TESTADO (a tela já tinha; o servidor agora recusa decisão sem motivo) | teste onda13 |
| Servidor recusa decisão sem justificativa (Scout, Ficha, Aprovações, promoção) | IMPLEMENTADO · TESTADO | `tests/api/*` (casos negativos 400) |
| Consentimento por lead | IMPLEMENTADO · TESTADO | `tests/unit/consolidated-dossier.test.ts` (4 casos novos) |
| Foco dos modais | IMPLEMENTADO · TESTADO em jsdom | `final-ux.json` |
| URL própria nas abas | IMPLEMENTADO · TESTADO em jsdom | `final-ux.json` |
| Debounce na busca | IMPLEMENTADO · TESTADO em jsdom | `final-ux.json` |
| Validar o escritório 3D | TESTADO sem WebGL (cena montada no test-renderer) · NÃO VERIFICADO VISUALMENTE | `final-3d.json` |
| Preparar para 130+ agentes e venda como módulo | IMPLEMENTADO · TESTADO com 140 agentes sintéticos | `final-scale.json` |

### Detalhes

- **Scout:** aprovar, rejeitar, arquivar e criar oportunidade, no dossiê e na tabela, abrem
  a mesma confirmação da Central de Aprovações (ação, destino, efeito esperado) com
  justificativa escrita pela pessoa. O botão de confirmar fica desligado até haver texto.
  A justificativa automática "Promoção direta na Central Scout…" foi removida.
- **Consentimento:** a Ficha usa o lead ligado à oportunidade (pela origem) ou, se a empresa
  tiver um único lead, esse lead. Dois leads da mesma empresa não emprestam consentimento um
  ao outro. Sem consentimento, a Ficha diz que nenhum contato deve ser feito. E-mail,
  telefone e versão do aviso não são mais inventados quando faltam.
- **Foco:** modais do ICP, da Comunicação e das Alegações, modal de captação, gaveta do menu
  no celular e paleta de comandos prendem o foco (Tab e Shift+Tab circulam dentro), Esc
  fecha e o foco volta ao botão que abriu.
- **URL:** `#/scout`, `#/pipeline/<oportunidade>` etc. Voltar e avançar do navegador trocam de
  aba, o título da janela acompanha a aba, e um link aberto sem sessão leva à aba pedida
  depois do login. Usei hash para funcionar em qualquer hospedagem estática.
- **Busca:** Scout e Pipeline esperam 300 ms depois da última tecla. Quatro teclas rápidas
  geraram uma requisição.
- **130+ agentes:** Catálogo e Agentes ativos ganharam busca, filtros com contagem e rótulos
  em português, estado vazio e contagem anunciada para leitor de tela. As camadas vêm do
  próprio catálogo, então uma camada nova aparece sem mudar código. O título do catálogo não
  mostra mais "29" fixo enquanto carrega.
- **3D:** a cena monta sem erro, os 6 modelos GLB oficiais carregam, clicar numa estação
  seleciona o agente e 30 quadros de animação rodam, também com movimento reduzido. A cena
  ganhou nome acessível que aponta a lista de agentes como alternativa. O palco 3D continua
  escuro também no tema claro (decisão de cena, não de tema).

## Gates

| Comando | Resultado |
| --- | --- |
| `pnpm typecheck` | 0 erros |
| `pnpm lint` | 0 erros (avisos pré-existentes; web 53) |
| `pnpm build` | ok (aviso pré-existente de pedaço grande do three.js) |
| `pnpm test` com PostgreSQL 16 local | **166 de 166** |

Os 2 testes de PostgreSQL que antes ficavam de fora agora rodaram contra um PostgreSQL 16
local descartável (`birthub_growth_office_test`, migrações aplicadas com `prisma migrate deploy`).

## Auditoria final Impeccable

- Detector: 54 avisos consultivos, os mesmos da Onda 06 (27 cor fora do DESIGN.md, 25
  tamanho de fonte fora da escala, 2 Inter). Nenhum vem do código desta entrega.
- Varredura das 19 abas (tema escuro, jsdom): nenhum campo sem rótulo, nenhum código cru em
  título, nenhum estado de erro. Restam 5 classes-marcador sem CSS próprio (sem efeito visual).
- Achados resolvidos nesta entrega, do critique da Onda 06: foco preso nos diálogos, URL por
  aba, justificativa sem preenchimento automático em todas as decisões, filtros com códigos
  crus no catálogo.

## Não executado

- **Validação em navegador real** (desktop, tablet e celular; temas claro e escuro):
  NÃO EXECUTADO. A nuvem não tem navegador: o download do Chromium é bloqueado e o navegador
  remoto não abre endereços locais. Publicar o app para testar seria um deploy, que precisa
  de autorização.
- **Capturas antes e depois:** NÃO EXECUTADO, pelo mesmo motivo.
- **Cena 3D com WebGL real:** NÃO VERIFICADO VISUALMENTE.
- `scripts/pw-onda11.mjs` foi atualizado para o novo fluxo de confirmação, mas NÃO EXECUTADO
  (precisa de Playwright com navegador).

Por isso o PR #2 continua em rascunho: o critério de validação em navegador real não foi cumprido.
