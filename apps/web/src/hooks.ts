import { useCallback, useEffect, useState } from "react";

export function useAsync<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const reload = useCallback(() => {
    setLoading(true);
    setError(null);
    fn()
      .then((res) => {
        setData(res);
        setLastUpdated(new Date());
      })
      .catch((e) => setError((e as Error).message))
      .finally(() => setLoading(false));
  }, deps);

  useEffect(reload, [reload]);
  return { data, error, loading, lastUpdated, reload };
}
