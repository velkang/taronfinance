import { useCallback, useEffect, useState } from "react";
import {
  fetchOrderBook,
  fetchScenarios,
  fetchStatus,
  type OrderBookResponse,
  type ScenariosResponse,
  type StatusResponse,
} from "./api";

const REFRESH_MS = 30_000;

export interface LiveData {
  status: StatusResponse | null;
  orderbook: OrderBookResponse | null;
  scenarios: ScenariosResponse | null;
  loading: boolean;
  refreshing: boolean;
  lastUpdated: Date | null;
  error: string | null;
  refresh: () => void;
}

export function useLiveData(): LiveData {
  const [status, setStatus] = useState<StatusResponse | null>(null);
  const [orderbook, setOrderbook] = useState<OrderBookResponse | null>(null);
  const [scenarios, setScenarios] = useState<ScenariosResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (manual: boolean, background: boolean) => {
    if (manual) setRefreshing(true);
    try {
      const [s, o, sc] = await Promise.all([fetchStatus(), fetchOrderBook(), fetchScenarios()]);
      setStatus(s);
      setOrderbook(o);
      setScenarios(sc);
      setLastUpdated(new Date());
      setError(null);
    } catch (err) {
      // Background refresh failures keep the last good data on screen silently.
      if (!background) setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load(false, false);
    const timer = window.setInterval(() => void load(false, true), REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [load]);

  const refresh = useCallback(() => void load(true, false), [load]);

  return { status, orderbook, scenarios, loading, refreshing, lastUpdated, error, refresh };
}
