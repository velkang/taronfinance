/**
 * Pure integer/rational Horizon `/order_book` ±band% executable depth calculator.
 * Zero Node-only imports so Cloudflare Workers (`workerd`) can import this directly.
 *
 * Verified Horizon unit rule (from `evidence/horizon_order_book.json`):
 *  - `bids[].amount` is ALREADY in `counter` (USDC).
 *  - `asks[].amount` is in `base` (XLM); quote value in USDC is `amount * price_r.n / price_r.d`.
 */

export interface HorizonPriceRatio {
  n: number | string;
  d: number | string;
}

export interface HorizonOrderLevel {
  price_r?: HorizonPriceRatio;
  price: string;
  amount: string;
}

export interface HorizonOrderBook {
  bids: HorizonOrderLevel[];
  asks: HorizonOrderLevel[];
  base?: { asset_type: string; asset_code?: string; asset_issuer?: string };
  counter?: { asset_type: string; asset_code?: string; asset_issuer?: string };
}

export interface OrderBookDepthOptions {
  bandBps?: number;
  /** Minimum quote value in 7-decimal integer units (default 1_000_000n = $0.10). */
  minOrderQuote?: bigint;
}

export interface OrderBookDepthResult {
  valid: boolean;
  crossed: boolean;
  bandBps: number;
  minOrderQuote: bigint;
  bestBid1e14: bigint;
  bestAsk1e14: bigint;
  spotPrice1e14: bigint;
  spreadBps: number;
  bidDepthQuote: bigint;
  askDepthQuote: bigint;
  filteredDustLevels: number;
  includedBidLevels: number;
  includedAskLevels: number;
  nonDustBidCount: number;
  nonDustAskCount: number;
  lowerBound1e14: bigint;
  upperBound1e14: bigint;
  off_chain_keeper_input: true;
}

const SCALE_7 = 10_000_000n;
const SCALE_14 = 100_000_000_000_000n;
const BPS_DENOM = 10_000n;

/** Parse a non-negative decimal string into 7-decimal integer units without floats. */
export function parseFixed7(value: string): bigint {
  const trimmed = value.trim();
  if (!/^\d+(\.\d+)?$/.test(trimmed)) {
    throw new Error(`Invalid decimal string: "${value}"`);
  }
  const [intPart, fracRaw = ""] = trimmed.split(".");
  const fracPadded = (fracRaw + "0000000").slice(0, 7);
  return BigInt(intPart) * SCALE_7 + BigInt(fracPadded);
}

/** Parse a Horizon price ratio into exact positive BigInt numerator/denominator. */
export function parsePriceRatio(level: HorizonOrderLevel): { n: bigint; d: bigint } {
  if (level.price_r !== undefined) {
    const n = BigInt(level.price_r.n);
    const d = BigInt(level.price_r.d);
    if (n > 0n && d > 0n) {
      return { n, d };
    }
  }
  const scaled = parseFixed7(level.price);
  if (scaled <= 0n) {
    throw new Error(`Invalid non-positive price: "${level.price}"`);
  }
  return { n: scaled, d: SCALE_7 };
}

/** Compare rational prices a and b: >0 if a>b, <0 if a<b, 0 if equal. */
function compareRational(a: { n: bigint; d: bigint }, b: { n: bigint; d: bigint }): number {
  const left = a.n * b.d;
  const right = b.n * a.d;
  if (left > right) return 1;
  if (left < right) return -1;
  return 0;
}

/** Format a 7-decimal bigint as a human-readable decimal string (e.g. `12.3450000`). */
export function formatFixed(value: bigint, decimals: number): string {
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const factor = 10n ** BigInt(decimals);
  const whole = abs / factor;
  const frac = (abs % factor).toString().padStart(decimals, "0");
  return `${negative ? "-" : ""}${whole.toString()}.${frac}`;
}

export function computeOrderBookDepth(
  book: HorizonOrderBook,
  options: OrderBookDepthOptions = {},
): OrderBookDepthResult {
  const bandBps = options.bandBps ?? 200;
  const minOrderQuote = options.minOrderQuote ?? 1_000_000n;

  if (!Number.isInteger(bandBps) || bandBps < 0 || bandBps >= 10_000) {
    throw new Error(`Invalid bandBps: ${bandBps}`);
  }
  if (minOrderQuote < 0n) {
    throw new Error(`Invalid minOrderQuote: ${minOrderQuote.toString()}`);
  }

  let filteredDustLevels = 0;

  interface ParsedLevel {
    ratio: { n: bigint; d: bigint };
    price1e14: bigint;
    quote7: bigint;
  }

  const bids: ParsedLevel[] = [];
  for (const level of book.bids ?? []) {
    const ratio = parsePriceRatio(level);
    const amount7 = parseFixed7(level.amount);
    // Horizon bids[].amount is already denominated in counter (quote) asset.
    const quote7 = amount7;
    if (quote7 < minOrderQuote) {
      filteredDustLevels += 1;
      continue;
    }
    const price1e14 = (ratio.n * SCALE_14) / ratio.d;
    bids.push({ ratio, price1e14, quote7 });
  }

  const asks: ParsedLevel[] = [];
  for (const level of book.asks ?? []) {
    const ratio = parsePriceRatio(level);
    const amount7 = parseFixed7(level.amount);
    // Horizon asks[].amount is denominated in base asset -> convert to quote via n/d.
    const quote7 = (amount7 * ratio.n) / ratio.d;
    if (quote7 < minOrderQuote) {
      filteredDustLevels += 1;
      continue;
    }
    const price1e14 = (ratio.n * SCALE_14) / ratio.d;
    asks.push({ ratio, price1e14, quote7 });
  }

  if (bids.length === 0 || asks.length === 0) {
    return {
      valid: false,
      crossed: false,
      bandBps,
      minOrderQuote,
      bestBid1e14: 0n,
      bestAsk1e14: 0n,
      spotPrice1e14: 0n,
      spreadBps: 10_000,
      bidDepthQuote: 0n,
      askDepthQuote: 0n,
      filteredDustLevels,
      includedBidLevels: 0,
      includedAskLevels: 0,
      nonDustBidCount: bids.length,
      nonDustAskCount: asks.length,
      lowerBound1e14: 0n,
      upperBound1e14: 0n,
      off_chain_keeper_input: true,
    };
  }

  let bestBid = bids[0];
  for (const b of bids) {
    if (compareRational(b.ratio, bestBid.ratio) > 0) bestBid = b;
  }

  let bestAsk = asks[0];
  for (const a of asks) {
    if (compareRational(a.ratio, bestAsk.ratio) < 0) bestAsk = a;
  }

  const bid1e14 = (bestBid.ratio.n * SCALE_14) / bestBid.ratio.d;
  const ask1e14 = (bestAsk.ratio.n * SCALE_14) / bestAsk.ratio.d;
  const crossed = ask1e14 < bid1e14;
  const mid1e14 = (bid1e14 + ask1e14) / 2n;
  const spreadBps =
    !crossed && mid1e14 > 0n
      ? Number(((ask1e14 - bid1e14) * BPS_DENOM) / mid1e14)
      : 0;

  const lowerBound1e14 = (mid1e14 * BigInt(10_000 - bandBps)) / BPS_DENOM;
  const upperBound1e14 = (mid1e14 * BigInt(10_000 + bandBps)) / BPS_DENOM;

  let bidDepthQuote = 0n;
  let includedBidLevels = 0;
  for (const b of bids) {
    if (b.price1e14 >= lowerBound1e14 && b.price1e14 <= mid1e14) {
      bidDepthQuote += b.quote7;
      includedBidLevels += 1;
    }
  }

  let askDepthQuote = 0n;
  let includedAskLevels = 0;
  for (const a of asks) {
    if (a.price1e14 >= mid1e14 && a.price1e14 <= upperBound1e14) {
      askDepthQuote += a.quote7;
      includedAskLevels += 1;
    }
  }

  return {
    valid: true,
    crossed,
    bandBps,
    minOrderQuote,
    bestBid1e14: bid1e14,
    bestAsk1e14: ask1e14,
    spotPrice1e14: mid1e14,
    spreadBps,
    bidDepthQuote,
    askDepthQuote,
    filteredDustLevels,
    includedBidLevels,
    includedAskLevels,
    nonDustBidCount: bids.length,
    nonDustAskCount: asks.length,
    lowerBound1e14,
    upperBound1e14,
    off_chain_keeper_input: true,
  };
}
