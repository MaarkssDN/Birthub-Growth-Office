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
