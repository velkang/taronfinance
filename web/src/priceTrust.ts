import { wholeDollars, type DepthSnapshotView, type OrderBookResponse, type StatusResponse } from "./api";
import { depthFloor, type Tone } from "./gates";

/** Contract settings for XLM (scripts/deploy_testnet.sh); /api/status doesn't expose these two. */
const MAX_PRICE_GAP_BPS = 500n;
const MAX_PRICE_AGE_S = 3_600;
const DEFAULT_MAX_REPORT_AGE_S = 300;

export interface PriceTrust {
  word: "Yes" | "No" | "Not yet";
  tone: Tone;
  detail: string;
  /** Figures TaronFi would use: lowest buyers and middle price of the fresh reports. */
  buyersQuote: string | null;
  marketPrice1e14: string | null;
  outsidePrice1e14: string | null;
}

export function xlmReports(status: StatusResponse): { reports: DepthSnapshotView[]; maxAge: number } {
  const xlm = status.assets.find((a) => a.key === "nativeXlm");
  return { reports: xlm?.snapshots ?? [], maxAge: xlm?.maxSnapshotAgeS ?? DEFAULT_MAX_REPORT_AGE_S };
}

function median(values: readonly bigint[]): bigint {
  const sorted = [...values].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2n;
}

function recentOutsidePrice(status: StatusResponse): bigint | null {
  const xlm = status.reflector.xlm;
  if (!xlm || Number(status.closeTime) - Number(xlm.timestamp) > MAX_PRICE_AGE_S) return null;
  const price = BigInt(xlm.price);
  return price > 0n ? price : null;
}

function describeProblems(buyers: bigint, floor: bigint, gapTooWide: boolean): string | null {
  const buyerProblem =
    buyers === 0n ? "Nobody is buying near this price" : buyers < floor ? "Too few people are buying near this price" : null;
  if (buyerProblem && gapTooWide) return `${buyerProblem}, and it doesn't match the outside price.`;
  if (buyerProblem) return `${buyerProblem}.`;
  return gapTooWide ? "This price doesn't match the outside price." : null;
}

/** Applies the contract's price rules to the reports it has stored for XLM. */
export function priceTrust(status: StatusResponse, orderbook: OrderBookResponse | null): PriceTrust {
  const { reports, maxAge } = xlmReports(status);
  const fresh = reports.filter((r) => r.ageSeconds <= maxAge);
  const outside = recentOutsidePrice(status);
  const outsidePrice1e14 = outside?.toString() ?? null;

  if (fresh.length < status.globalConfig.quorumK || fresh.length === 0 || outside === null) {
    return {
      word: "Not yet",
      tone: "warn",
      detail: "Waiting for fresh prices. Until then, TaronFi wouldn't allow a loan.",
      buyersQuote: orderbook?.valid ? orderbook.bidDepthQuote : null,
      marketPrice1e14: orderbook?.valid ? orderbook.mid1e14 : null,
      outsidePrice1e14,
    };
  }

  const buyers = fresh.map((r) => BigInt(r.bidDepthQuote)).reduce((min, v) => (v < min ? v : min));
  const market = median(fresh.map((r) => BigInt(r.spotPrice1e14)));
  const gap = market >= outside ? market - outside : outside - market;
  const problem = describeProblems(buyers, depthFloor(status), gap * 10_000n > outside * MAX_PRICE_GAP_BPS);
  const figures = { buyersQuote: buyers.toString(), marketPrice1e14: market.toString(), outsidePrice1e14 };
  return problem
    ? { word: "No", tone: "fail", detail: `${problem} TaronFi would refuse a loan based on it.`, ...figures }
    : { word: "Yes", tone: "pass", detail: "There are enough real buyers, and the price matches the outside one.", ...figures };
}

export function floorInDollars(status: StatusResponse | null): string {
  return wholeDollars(depthFloor(status).toString());
}

export function ageInWords(seconds: number): string {
  const [value, unit] =
    seconds < 60 ? [seconds, "second"] : seconds < 3_600 ? [Math.floor(seconds / 60), "minute"] : [Math.floor(seconds / 3_600), "hour"];
  return `${value} ${unit}${value === 1 ? "" : "s"} ago`;
}
