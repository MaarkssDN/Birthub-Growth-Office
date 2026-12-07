#!/usr/bin/env python3
"""ABS07-T05 (parte 4) — tipa os `any` da onda14 + `output` no teste."""
def apply(path, pairs):
    src = open(path, encoding="utf-8").read()
    for old, new in pairs:
        n = src.count(old)
        assert n == 1, f"{path}: {n}x (esperado 1): {old[:90]!r}"
        src = src.replace(old, new)
    open(path, "w", encoding="utf-8").write(src)
    print(f"{path}: {len(pairs)} correções")

apply("apps/web/src/api.ts", [
    ("""export interface AiProviderTestResult {
  ok: boolean;
  provider?: string;
  model?: string;
  status?: string;
  latencyMs?: number;
  error?: string;
}""",
     """export interface AiProviderTestResult {
  ok: boolean;
  provider?: string;
  model?: string;
  status?: string;
  latencyMs?: number;
  error?: string;
  output?: string;
}"""),
])

apply("apps/web/src/onda14-views.tsx", [
    ('import { useState, useEffect } from "react";\nimport { api } from "./api";',
     'import { useState, useEffect } from "react";\nimport {\n  api,\n  type AgentTaskResult,\n  type AiProviderTestResult,\n  type MeridianDiagnosisResult,\n} from "./api";\nimport type { AiInferenceLog } from "@bgo/contracts";'),
    ("  const [history, setHistory] = useState<any[]>([]);",
     "  const [history, setHistory] = useState<AiInferenceLog[]>([]);"),
    ("  const [testResult, setTestResult] = useState<any | null>(null);",
     "  const [testResult, setTestResult] = useState<({ providerId: string } & AiProviderTestResult) | null>(null);"),
    ("  const [diagResult, setDiagResult] = useState<any | null>(null);",
     "  const [diagResult, setDiagResult] = useState<MeridianDiagnosisResult | null>(null);"),
    ("  const [taskResult, setTaskResult] = useState<any | null>(null);",
     "  const [taskResult, setTaskResult] = useState<AgentTaskResult | null>(null);"),
    ("    } catch (e: any) {\n      setTaskError(e?.message ?? \"falha na tarefa\");",
     "    } catch (e: unknown) {\n      setTaskError(e instanceof Error ? e.message : \"falha na tarefa\");"),
    ("    } catch (e: any) {\n      setFeedback(`Erro ao carregar provedores: ${e.message}`);",
     "    } catch (e: unknown) {\n      setFeedback(`Erro ao carregar provedores: ${e instanceof Error ? e.message : \"erro desconhecido\"}`);"),
    ("    } catch (e: any) {\n      setTestResult({",
     "    } catch (e: unknown) {\n      setTestResult({"),
    ("        error: e.message,",
     "        error: e instanceof Error ? e.message : \"erro desconhecido\","),
    ("    } catch (e: any) {\n      setFeedback(`Erro ao atualizar prioridade: ${e.message}`);",
     "    } catch (e: unknown) {\n      setFeedback(`Erro ao atualizar prioridade: ${e instanceof Error ? e.message : \"erro desconhecido\"}`);"),
    ("    } catch (e: any) {\n      setFeedback(`Erro no diagnóstico: ${e.message}`);",
     "    } catch (e: unknown) {\n      setFeedback(`Erro no diagnóstico: ${e instanceof Error ? e.message : \"erro desconhecido\"}`);"),
    ("                {history.slice(0, 15).map((log: any) => (",
     "                {history.slice(0, 15).map((log: AiInferenceLog) => ("),
])

print("OK — onda14 tipada.")
