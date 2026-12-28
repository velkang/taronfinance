import { useCallback, useEffect, useState } from "react";
import { fetchMainnet, type MainnetResponse } from "./api";

export function useMainnetPreview() {
  const [data, setData] = useState<MainnetResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setData(await fetchMainnet());
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => void refresh(), [refresh]);

  return { data, error, loading, refresh: () => void refresh() };
}
