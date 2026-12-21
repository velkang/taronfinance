import { XLM_USDC_ORDERBOOK_PATH } from "./config.js";
import type { HorizonOrderBook } from "./orderbook.js";

export interface FetchOrderBookOptions {
  horizonUrl: string;
  timeoutMs?: number;
  retries?: number;
  fetchImpl?: typeof fetch;
}

export async function fetchXlmUsdcOrderBook(
  opts: FetchOrderBookOptions,
): Promise<HorizonOrderBook> {
  const url = `${opts.horizonUrl.replace(/\/+$/, "")}${XLM_USDC_ORDERBOOK_PATH}`;
  const timeoutMs = opts.timeoutMs ?? 10_000;
  const retries = opts.retries ?? 2;
  const f = opts.fetchImpl ?? fetch;

  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await f(url, {
        method: "GET",
        headers: { Accept: "application/json" },
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new Error(`Horizon /order_book HTTP ${res.status}: ${res.statusText}`);
      }
      const data = (await res.json()) as HorizonOrderBook;
      if (!Array.isArray(data.bids) || !Array.isArray(data.asks)) {
        throw new Error("Horizon /order_book response missing bids/asks arrays");
      }
      return data;
    } catch (err) {
      lastErr = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
      }
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}
