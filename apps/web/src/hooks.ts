import { useCallback, useEffect, useRef, useState } from "react";

export function useAsync<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  // Só a requisição mais recente pode escrever no estado: evita que uma resposta antiga
  // (ex.: filtro anterior) sobrescreva a atual, e ignora respostas após desmontar.
  const requestSeq = useRef(0);

  const reload = useCallback(() => {
    const seq = ++requestSeq.current;
    setLoading(true);
    setError(null);
    fn()
      .then((res) => {
        if (seq !== requestSeq.current) return;
        setData(res);
        setLastUpdated(new Date());
      })
      .catch((e) => {
        if (seq !== requestSeq.current) return;
        setError((e as Error).message);
      })
      .finally(() => {
        if (seq === requestSeq.current) setLoading(false);
      });
  }, deps);

  useEffect(() => {
    reload();
    return () => {
      requestSeq.current++;
    };
  }, [reload]);
  return { data, error, loading, lastUpdated, reload };
}

/**
 * Atrasa um valor até a pessoa parar de digitar por `delayMs`. Usado nas buscas para não
 * disparar uma requisição a cada tecla quando a lista cresce (centenas de empresas e agentes).
 */
export function useDebouncedValue<T>(value: T, delayMs = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(t);
  }, [value, delayMs]);
  return debounced;
}
