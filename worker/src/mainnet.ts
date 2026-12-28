/**
 * Read-only mainnet preview: applies TaronGuard's rules off-chain to real market data.
 * Nothing is signed or sent, and no mainnet contract enforces the result.
 */
import { Address, nativeToScVal, xdr } from "@stellar/stellar-sdk";
import { computeOrderBookDepth, type HorizonOrderBook } from "../../watcher-cli/src/orderbook";
import { getLedgerClock, readReflectorPrice, simulateCall, type SimulationResult } from "./rpc";

const HORIZON_URL = "https://horizon.stellar.org";
const RPC_URLS = ["https://mainnet.sorobanrpc.com", "https://rpc.lightsail.network"] as const;
/** Reflector mainnet oracles: developers.stellar.org/docs/data/oracles/oracle-providers */
const REFLECTOR_EXTERNAL = "CAFJZQWSED6YAWZU3GWRTOCNPPCGBN32L7QV43XX5LZLFTK6JLN34DLN";
const REFLECTOR_STELLAR_DEX = "CALI2BYU2JE6WVRUFYTS6MSBNEHGJ35P4AVCZYF3B6QOE3QKOB2PLE6M";
const USDC_ISSUER = "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN";
/** Existing public accounts used only as simulation arguments. */
const TEST_FROM = USDC_ISSUER;
const TEST_TO = "GBNZILSTVQZ4R7IKQDGHYGY2QXL5QOFJYQMXPKWRRM5PAV7Y4M67AQUA";

/** Same limits as the testnet demo market (scripts/deploy_testnet.sh). */
export const LIMITS = {
  minBuyersQuote: 25_000_0000000n,
  maxPriceGapBps: 500n,
  maxPriceAgeS: 3_600n,
  bandBps: 200,
} as const;

const MAX_FUTURE_SKEW_S = 60n;
const CONCURRENCY = 3;
const NEGATIVE_AMOUNT_ERROR = 8;
const TEST_AMOUNTS = [-1n, -(2n ** 127n)] as const;
const HORIZON_TIMEOUT_MS = 10_000;

export interface MainnetToken {
  code: string;
  issuer: string | null;
  contract: string;
  /** True when Reflector prices the token from outside Stellar's own exchange. */
  independentPrice: boolean;
}

export const MAINNET_TOKENS: readonly MainnetToken[] = [
  { code: "XLM", issuer: null, contract: "CAS3J7GYLGXMF6TDJBBYYSE3HQ6BBSMLNUQ34T6TZMYMW2EVH34XOWMA", independentPrice: true },
  { code: "EURC", issuer: "GDHU6WRG4IEQXM5NZ4BMPKOXHW76MZM4Y2IEMFDVXBSDP6SJY4ITNPP2", contract: "CDTKPWPLOURQA2SGTKTUQOWRCBZEORB4BWBOMJ3D3ZTQQSGE5F6JBQLV", independentPrice: true },
  { code: "USTRY", issuer: "GCRYUGD5NVARGXT56XEZI5CIFCQETYHAPQQTHO2O3IQZTHDH4LATMYWC", contract: "CBLV4ATSIWU67CFSQU2NVRKINQIKUZ2ODSZBUJTJ43VJVRSBTZYOPNUR", independentPrice: false },
  { code: "AQUA", issuer: "GBNZILSTVQZ4R7IKQDGHYGY2QXL5QOFJYQMXPKWRRM5PAV7Y4M67AQUA", contract: "CAUIKL3IYGMERDRUN6YSCLWVAKIFG5Q4YJHUKM4S4NJZQIA3BAS6OJPK", independentPrice: false },
  { code: "USPC", issuer: "GARSY67GO23LDNMWLB5CWW7E6AGHGPU5TCDZF4EYO5UMBV4V4R5FRBO2", contract: "CCIMELDVXPSNVYLMZB3YA7X52IIETA63PLHBVQJGQW3WSGEKHUC3EAPC", independentPrice: false },
];

export type TokenTest = "passed" | "failed" | "unknown";
export type MainnetVerdict = "yes" | "partial" | "no" | "unavailable";
export type MainnetReason =
  | "ok" | "same_source" | "token_unsafe" | "no_buyers" | "thin" | "price_mismatch"
  | "token_unknown" | "book_missing" | "price_missing";

export interface TokenEvidence {
  tokenTest: TokenTest;
  /** Value of real buy orders near the market price, 7 decimals. Null when it couldn't be read. */
  buyersQuote: bigint | null;
  marketPrice1e14: bigint | null;
  referencePrice1e14: bigint | null;
  independentPrice: boolean;
}

function priceGapTooWide(market: bigint, reference: bigint): boolean {
  const diff = market >= reference ? market - reference : reference - market;
  return diff * 10_000n > reference * LIMITS.maxPriceGapBps;
}

/** A definite failure wins over missing data; missing data is never approved. */
export function judgeToken(e: TokenEvidence): { verdict: MainnetVerdict; reason: MainnetReason } {
  if (e.tokenTest === "failed") return { verdict: "no", reason: "token_unsafe" };
  if (e.buyersQuote === 0n) return { verdict: "no", reason: "no_buyers" };
  if (e.buyersQuote !== null && e.buyersQuote < LIMITS.minBuyersQuote) return { verdict: "no", reason: "thin" };
  if (e.marketPrice1e14 !== null && e.referencePrice1e14 !== null && priceGapTooWide(e.marketPrice1e14, e.referencePrice1e14)) {
    return { verdict: "no", reason: "price_mismatch" };
  }
  if (e.tokenTest === "unknown") return { verdict: "unavailable", reason: "token_unknown" };
  if (e.buyersQuote === null || e.marketPrice1e14 === null) return { verdict: "unavailable", reason: "book_missing" };
  if (e.referencePrice1e14 === null) return { verdict: "unavailable", reason: "price_missing" };
  return e.independentPrice ? { verdict: "yes", reason: "ok" } : { verdict: "partial", reason: "same_source" };
}

export function probeResult(sim: SimulationResult): TokenTest {
  if (sim.ok) return "failed";
  if (sim.errorCode === undefined) return "unknown";
  return sim.errorCode === NEGATIVE_AMOUNT_ERROR ? "passed" : "failed";
}

export type MainnetRpc = <T>(call: (url: string) => Promise<T>) => Promise<T>;

/**
 * Moves to the next provider on failure and stays there for the rest of the request. Once all
 * have failed it stops calling, which keeps a request under Cloudflare's 50-subrequest limit.
 */
export function createMainnetRpc(urls: readonly string[] = RPC_URLS): MainnetRpc {
  let current = 0;
  return async (call) => {
    let lastError: unknown = new Error("No mainnet provider available");
    while (current < urls.length) {
      const used = current;
      try {
        return await call(urls[used]);
      } catch (error) {
        lastError = error;
        if (current === used) current = used + 1;
      }
    }
    throw lastError;
  };
}

/** Runs tasks a few at a time: public providers reject large bursts. */
async function runLimited<T>(tasks: ReadonlyArray<() => Promise<T>>, limit = CONCURRENCY): Promise<T[]> {
  const results = new Array<T>(tasks.length);
  let next = 0;
  const worker = async () => {
    while (next < tasks.length) {
      const index = next++;
      results[index] = await tasks[index]();
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, worker));
  return results;
}

/** The six invalid transfers TaronGuard tries, as [method, arguments]. */
function invalidTransfers(ledgerSequence: number): Array<[string, xdr.ScVal[]]> {
  const from = new Address(TEST_FROM).toScVal();
  const to = new Address(TEST_TO).toScVal();
  const expiry = nativeToScVal(ledgerSequence + 100, { type: "u32" });
  return TEST_AMOUNTS.flatMap((value): Array<[string, xdr.ScVal[]]> => {
    const amount = nativeToScVal(value, { type: "i128" });
    return [
      ["transfer", [from, to, amount]],
      ["transfer_from", [from, from, to, amount]],
      ["approve", [from, to, amount, expiry]],
    ];
  });
}

function combineTests(results: readonly TokenTest[]): TokenTest {
  if (results.includes("failed")) return "failed";
  return results.every((r) => r === "passed") ? "passed" : "unknown";
}

async function readReferencePrice(token: MainnetToken, now: bigint, rpc: MainnetRpc, fetchImpl: typeof fetch): Promise<bigint | null> {
  const price = await rpc((url) =>
    token.independentPrice
      ? readReflectorPrice(url, TEST_FROM, REFLECTOR_EXTERNAL, token.code, fetchImpl)
      : readDexPrice(url, token.contract, fetchImpl),
  );
  if (!price) return null;
  const value = BigInt(price.price);
  const age = now - BigInt(price.timestamp);
  return value > 0n && age <= LIMITS.maxPriceAgeS && age >= -MAX_FUTURE_SKEW_S ? value : null;
}

async function readDexPrice(url: string, contract: string, fetchImpl: typeof fetch) {
  const asset = nativeToScVal(["Stellar", new Address(contract)], { type: ["symbol", "address"] });
  const sim = await simulateCall(url, TEST_FROM, REFLECTOR_STELLAR_DEX, "lastprice", [asset], fetchImpl);
  if (!sim.ok || !sim.value || typeof sim.value !== "object") return null;
  const value = sim.value as Record<string, unknown>;
  return { price: String(value.price ?? "0"), timestamp: String(value.timestamp ?? "0") };
}

function orderBookUrl({ code, issuer }: MainnetToken): string {
  const type = code.length <= 4 ? "credit_alphanum4" : "credit_alphanum12";
  const selling: Record<string, string> = issuer
    ? { selling_asset_type: type, selling_asset_code: code, selling_asset_issuer: issuer }
    : { selling_asset_type: "native" };
  const query = new URLSearchParams({
    ...selling,
    buying_asset_type: "credit_alphanum4",
    buying_asset_code: "USDC",
    buying_asset_issuer: USDC_ISSUER,
    limit: "200",
  });
  return `${HORIZON_URL}/order_book?${query}`;
}

async function readMarket(token: MainnetToken, fetchImpl: typeof fetch) {
  const res = await fetchImpl(orderBookUrl(token), {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(HORIZON_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Horizon /order_book HTTP ${res.status}`);
  const depth = computeOrderBookDepth((await res.json()) as HorizonOrderBook, { bandBps: LIMITS.bandBps });
  if (depth.nonDustBidCount === 0) return { buyersQuote: 0n, marketPrice1e14: null };
  // Buyers but no sellers (or a crossed book) leaves no market price to measure against.
  if (!depth.valid || depth.crossed) return { buyersQuote: null, marketPrice1e14: null };
  return { buyersQuote: depth.bidDepthQuote, marketPrice1e14: depth.spotPrice1e14 };
}

/** One failed read makes that value unknown; it must not hide the other tokens. */
async function orElse<T>(label: string, read: Promise<T>, fallback: T): Promise<T> {
  try {
    return await read;
  } catch (error) {
    console.error("mainnet_preview_read_failed", label, error instanceof Error ? error.message : String(error));
    return fallback;
  }
}

export async function buildMainnetPreview(fetchImpl: typeof fetch = fetch) {
  const rpc = createMainnetRpc();
  const clock = await rpc((url) => getLedgerClock(url, fetchImpl));
  const transfers = invalidTransfers(clock.sequence);

  const [markets, prices, tests] = await Promise.all([
    Promise.all(MAINNET_TOKENS.map((t) =>
      orElse(`${t.code} market`, readMarket(t, fetchImpl), { buyersQuote: null, marketPrice1e14: null }))),
    runLimited(MAINNET_TOKENS.map((t) => () =>
      orElse(`${t.code} price`, readReferencePrice(t, clock.closeTime, rpc, fetchImpl), null)), 1),
    runLimited(MAINNET_TOKENS.flatMap((t) => transfers.map(([method, args]) => () =>
      orElse<TokenTest>(
        `${t.code} ${method}`,
        rpc((url) => simulateCall(url, TEST_FROM, t.contract, method, args, fetchImpl)).then(probeResult),
        "unknown",
      ))), CONCURRENCY - 1),
  ]);

  const tokens = MAINNET_TOKENS.map((token, i) => {
    const evidence: TokenEvidence = {
      ...markets[i],
      referencePrice1e14: prices[i],
      independentPrice: token.independentPrice,
      tokenTest: combineTests(tests.slice(i * transfers.length, (i + 1) * transfers.length)),
    };
    return {
      code: token.code,
      issuer: token.issuer,
      contract: token.contract,
      ...judgeToken(evidence),
      tokenTest: evidence.tokenTest,
      buyersQuote: evidence.buyersQuote?.toString() ?? null,
      marketPrice1e14: evidence.marketPrice1e14?.toString() ?? null,
      referencePrice1e14: evidence.referencePrice1e14?.toString() ?? null,
      independentPrice: token.independentPrice,
    };
  });

  return {
    network: "mainnet" as const,
    preview: true as const,
    checkedAt: new Date().toISOString(),
    limits: {
      minBuyersQuote: LIMITS.minBuyersQuote.toString(),
      maxPriceGapBps: Number(LIMITS.maxPriceGapBps),
      bandBps: LIMITS.bandBps,
    },
    tokens,
  };
}
