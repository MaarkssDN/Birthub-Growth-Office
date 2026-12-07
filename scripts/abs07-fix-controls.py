#!/usr/bin/env python3
"""ABS07-T01 — aplica nomes acessíveis aos 49 controles (A07 P-A07-01/03).

Estratégia (a mesma sugerida pela A07 §1.3):
- scout.tsx: aria-label com o texto do placeholder / rótulo vizinho.
- onda12/onda13/onda14: associar o <label> irmão visível via id + htmlFor
  (rótulo visível associado é melhor que aria-label); onde não há rótulo
  visível, aria-label.
Cada substituição é verificada (ocorrência única); qualquer desvio aborta.
"""
import sys

def apply(path, pairs):
    src = open(path, encoding="utf-8").read()
    for old, new in pairs:
        n = src.count(old)
        assert n == 1, f"{path}: {n}x encontrado (esperado 1): {old[:80]!r}"
        src = src.replace(old, new)
    open(path, "w", encoding="utf-8").write(src)
    print(f"{path}: {len(pairs)} correções aplicadas")

BASE = "apps/web/src/"

# --- scout.tsx: 25 aria-labels ---
apply(BASE + "scout.tsx", [
    ('<input\n            placeholder="Observação / motivo da revisão"',
     '<input\n            aria-label="Observação / motivo da revisão"\n            placeholder="Observação / motivo da revisão"'),
    ('<input\n            data-testid="dossier-opportunity-justification"',
     '<input\n            aria-label="Justificativa comercial para promover ao Pipeline"\n            data-testid="dossier-opportunity-justification"'),
    ('<input\n              placeholder="Fonte/origem da autorização (ex.: csv-licenciado-operador)"',
     '<input\n              aria-label="Fonte/origem da autorização"\n              placeholder="Fonte/origem da autorização (ex.: csv-licenciado-operador)"'),
    ('<textarea\n            rows={5}\n            data-testid="scout-csv-input"',
     '<textarea\n            rows={5}\n            aria-label="CSV de empresas (cnpj, razao_social, nome_fantasia, cnae, porte, situacao, municipio, uf)"\n            data-testid="scout-csv-input"'),
    ('<input\n            placeholder="Buscar razão social / fantasia / CNPJ"',
     '<input\n            aria-label="Buscar razão social / fantasia / CNPJ"\n            placeholder="Buscar razão social / fantasia / CNPJ"'),
    ('<select\n            data-testid="scout-filter-status"',
     '<select\n            aria-label="Filtrar empresas por status de revisão"\n            data-testid="scout-filter-status"'),
    ('<input\n            placeholder="UF"',
     '<input\n            aria-label="Filtrar empresas por UF"\n            placeholder="UF"'),
    ('<input\n            placeholder="score mín."',
     '<input\n            aria-label="Score mínimo"\n            placeholder="score mín."'),
    ('<select\n              data-testid="pipeline-transition-select"',
     '<select\n              aria-label="Etapa comercial de destino"\n              data-testid="pipeline-transition-select"'),
    ('<input\n              data-testid="pipeline-transition-reason"',
     '<input\n              aria-label="Motivo da transição (obrigatório para lost / archived)"\n              data-testid="pipeline-transition-reason"'),
    ('<select\n              data-testid="pipeline-priority-select"',
     '<select\n              aria-label="Prioridade comercial"\n              data-testid="pipeline-priority-select"'),
    ('<input\n              data-testid="pipeline-priority-reason"',
     '<input\n              aria-label="Justificativa da mudança de prioridade"\n              data-testid="pipeline-priority-reason"'),
    ('<input\n            placeholder="Pesquisar empresa, CNPJ, próxima ação…"',
     '<input\n            aria-label="Pesquisar empresa, CNPJ, próxima ação"\n            placeholder="Pesquisar empresa, CNPJ, próxima ação…"'),
    ('<select\n            data-testid="pipeline-filter-stage"',
     '<select\n            aria-label="Filtrar oportunidades por etapa"\n            data-testid="pipeline-filter-stage"'),
    ('<select\n            data-testid="pipeline-filter-agent"',
     '<select\n            aria-label="Filtrar oportunidades por agente"\n            data-testid="pipeline-filter-agent"'),
    ('<select\n            data-testid="pipeline-filter-priority"',
     '<select\n            aria-label="Filtrar oportunidades por prioridade"\n            data-testid="pipeline-filter-priority"'),
    ('<input\n            placeholder="ICP mín."',
     '<input\n            aria-label="ICP mínimo"\n            placeholder="ICP mín."'),
    ('<input\n          placeholder="Filtrar por missionId"',
     '<input\n          aria-label="Filtrar custos por missionId"\n          placeholder="Filtrar por missionId"'),
    ('<select\n          data-testid="costs-filter-agent"',
     '<select\n          aria-label="Filtrar custos por agente"\n          data-testid="costs-filter-agent"'),
    ('<select\n          data-testid="costs-filter-simulated"',
     '<select\n          aria-label="Filtrar custos por tipo (real ou simulado)"\n          data-testid="costs-filter-simulated"'),
    ('<input\n            placeholder="Versão"',
     '<input\n            aria-label="Versão da tarifa"\n            placeholder="Versão"'),
    ('<input\n            placeholder="Provider"',
     '<input\n            aria-label="Provedor da tarifa"\n            placeholder="Provider"'),
    ('<input\n            placeholder="Model"',
     '<input\n            aria-label="Modelo da tarifa"\n            placeholder="Model"'),
    ('<input\n            placeholder="In/1M"',
     '<input\n            aria-label="Preço de entrada por 1 milhão de tokens"\n            placeholder="In/1M"'),
    ('<input\n            placeholder="Out/1M"',
     '<input\n            aria-label="Preço de saída por 1 milhão de tokens"\n            placeholder="Out/1M"'),
])

# --- onda12-views.tsx: 16 (14 id+htmlFor, 2 aria-label) ---
apply(BASE + "onda12-views.tsx", [
    ('<select\n              value={statusFilter}',
     '<select\n              aria-label="Filtrar perfis de ICP por status"\n              value={statusFilter}'),
    ('<label>Nome do Perfil</label>\n                  <input\n                    type="text"\n                    required\n                    value={formName}',
     '<label htmlFor="icp-form-name">Nome do Perfil</label>\n                  <input\n                    id="icp-form-name"\n                    type="text"\n                    required\n                    value={formName}'),
    ('<label>Descrição</label>\n                  <textarea\n                    value={formDesc}',
     '<label htmlFor="icp-form-desc">Descrição</label>\n                  <textarea\n                    id="icp-form-desc"\n                    value={formDesc}'),
    ('<label>CNAEs Prioritários (separados por vírgula)</label>\n              <input\n                type="text"\n                value={formCnaes}',
     '<label htmlFor="icp-form-cnaes">CNAEs Prioritários (separados por vírgula)</label>\n              <input\n                id="icp-form-cnaes"\n                type="text"\n                value={formCnaes}'),
    ('<label>Portes Alvo</label>\n              <input\n                type="text"\n                value={formSizes}',
     '<label htmlFor="icp-form-sizes">Portes Alvo</label>\n              <input\n                id="icp-form-sizes"\n                type="text"\n                value={formSizes}'),
    ('<label>Estados / Regiões (UFs)</label>\n              <input\n                type="text"\n                value={formUfs}',
     '<label htmlFor="icp-form-ufs">Estados / Regiões (UFs)</label>\n              <input\n                id="icp-form-ufs"\n                type="text"\n                value={formUfs}'),
    ('<label>Justificativa da Versão / Regras</label>\n              <input\n                type="text"\n                required\n                value={formChangeReason}',
     '<label htmlFor="icp-form-change-reason">Justificativa da Versão / Regras</label>\n              <input\n                id="icp-form-change-reason"\n                type="text"\n                required\n                value={formChangeReason}'),
    ('<label>Perfil A</label>\n                <select value={compProfileA}',
     '<label htmlFor="icp-compare-a">Perfil A</label>\n                <select id="icp-compare-a" value={compProfileA}'),
    ('<label>Perfil B</label>\n                <select value={compProfileB}',
     '<label htmlFor="icp-compare-b">Perfil B</label>\n                <select id="icp-compare-b" value={compProfileB}'),
    ('<label>Destinatário de Teste (Sintético)</label>\n                <input\n                  type="text"\n                  value={customRecipient}',
     '<label htmlFor="icp-sim-recipient">Destinatário de Teste (Sintético)</label>\n                <input\n                  id="icp-sim-recipient"\n                  type="text"\n                  value={customRecipient}'),
    ('<label>Cenário de Teste / Falha</label>\n                <select value={scenario}',
     '<label htmlFor="icp-sim-scenario">Cenário de Teste / Falha</label>\n                <select id="icp-sim-scenario" value={scenario}'),
    ('<select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="select-input">',
     '<select aria-label="Filtrar itens do catálogo por categoria" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="select-input">'),
    ('<label>Categoria</label>\n              <select value={newCat}',
     '<label htmlFor="claim-new-category">Categoria</label>\n              <select id="claim-new-category" value={newCat}'),
    ('<label>Título da Alegação</label>\n              <input\n                type="text"\n                required\n                value={newTitle}',
     '<label htmlFor="claim-new-title">Título da Alegação</label>\n              <input\n                id="claim-new-title"\n                type="text"\n                required\n                value={newTitle}'),
    ('<label>Conteúdo Exato Autorizado</label>\n              <textarea\n                required\n                value={newContent}',
     '<label htmlFor="claim-new-content">Conteúdo Exato Autorizado</label>\n              <textarea\n                id="claim-new-content"\n                required\n                value={newContent}'),
    ('<label>URL / Documento de Evidência</label>\n              <input\n                type="text"\n                value={newEvidence}',
     '<label htmlFor="claim-new-evidence">URL / Documento de Evidência</label>\n              <input\n                id="claim-new-evidence"\n                type="text"\n                value={newEvidence}'),
])

# --- onda13-views.tsx: 2 ---
apply(BASE + "onda13-views.tsx", [
    ('<label className="text-xs text-slate-400">Oportunidade Alvo:</label>\n            <select\n              value={selectedOppId}',
     '<label htmlFor="review-target-opp" className="text-xs text-slate-400">Oportunidade Alvo:</label>\n            <select\n              id="review-target-opp"\n              value={selectedOppId}'),
    ('<textarea\n                      placeholder="Motivo da rejeição ou orientações de revisão..."',
     '<textarea\n                      aria-label="Motivo da rejeição ou orientações de revisão"\n                      placeholder="Motivo da rejeição ou orientações de revisão..."'),
])

# --- onda14-views.tsx: 6 (id + htmlFor; className="input" fica para T03) ---
L14 = '<label style={{ display: "block", fontSize: "0.82rem", color: "#94a3b8", marginBottom: "0.25rem" }}>'
apply(BASE + "onda14-views.tsx", [
    (L14 + '\n              Nome do Lead / Empresa Alvo\n            </label>\n            <input\n              type="text"\n              className="input"',
     '<label htmlFor="diag-lead-name" style={{ display: "block", fontSize: "0.82rem", color: "#94a3b8", marginBottom: "0.25rem" }}>\n              Nome do Lead / Empresa Alvo\n            </label>\n            <input\n              id="diag-lead-name"\n              type="text"\n              className="input"'),
    (L14 + '\n              Empresa / Razão Social\n            </label>\n            <input\n              type="text"\n              className="input"',
     '<label htmlFor="diag-company" style={{ display: "block", fontSize: "0.82rem", color: "#94a3b8", marginBottom: "0.25rem" }}>\n              Empresa / Razão Social\n            </label>\n            <input\n              id="diag-company"\n              type="text"\n              className="input"'),
    (L14 + '\n              Provedor de IA\n            </label>\n            <select\n              className="input"',
     '<label htmlFor="diag-provider" style={{ display: "block", fontSize: "0.82rem", color: "#94a3b8", marginBottom: "0.25rem" }}>\n              Provedor de IA\n            </label>\n            <select\n              id="diag-provider"\n              className="input"'),
    (L14 + '\n            Sinais de Interesse / Contexto do Negócio\n          </label>\n          <textarea\n            className="input"',
     '<label htmlFor="diag-interest" style={{ display: "block", fontSize: "0.82rem", color: "#94a3b8", marginBottom: "0.25rem" }}>\n            Sinais de Interesse / Contexto do Negócio\n          </label>\n          <textarea\n            id="diag-interest"\n            className="input"'),
    ('<label style={{ display: "block", fontSize: "0.82rem", color: "#94a3b8", marginBottom: "0.25rem" }}>Agente</label>\n            <select\n              className="input"',
     '<label htmlFor="task-agent" style={{ display: "block", fontSize: "0.82rem", color: "#94a3b8", marginBottom: "0.25rem" }}>Agente</label>\n            <select\n              id="task-agent"\n              className="input"'),
    (L14 + '\n            Input (JSON — PII é removida automaticamente antes do modelo)\n          </label>\n          <textarea\n            className="input"',
     '<label htmlFor="task-input" style={{ display: "block", fontSize: "0.82rem", color: "#94a3b8", marginBottom: "0.25rem" }}>\n            Input (JSON — PII é removida automaticamente antes do modelo)\n          </label>\n          <textarea\n            id="task-input"\n            className="input"'),
])

print("OK — todas as substituições aplicadas (ocorrência única cada).")
