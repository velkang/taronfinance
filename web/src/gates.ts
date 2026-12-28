import { fmtScaled, type OrderBookResponse, type StatusResponse } from "./api";

/** The contract's $25,000 buyer minimum, in 7-decimal quote units. Used until live settings load. */
export const DEFAULT_DEPTH_FLOOR_QUOTE = 250_000_000_000n;

export type Tone = "pass" | "warn" | "fail" | "pending";

export interface GateState {
  tone: Tone;
  label: string;
  detail: string;
}

export interface GateSummary {
  gate1: GateState;
  gate2: GateState;
  borrow: GateState;
  verdict: { answer: "YES" | "NO" | "CHECKING"; tone: Tone; detail: string };
  bidDepthQuote: bigint;
  bidDepthDisplay: string;
  spreadBps: number | null;
}

function parseQuote(raw: string | undefined): bigint {
  if (!raw) return 0n;
  try {
    return BigInt(raw);
  } catch {
    return 0n;
  }
}

/** Buyer minimum the contract enforces for XLM. */
export function depthFloor(status: StatusResponse | null): bigint {
  const live = parseQuote(status?.assets.find((a) => a.key === "nativeXlm")?.minSdexDepthQuote);
  return live > 0n ? live : DEFAULT_DEPTH_FLOOR_QUOTE;
}

function gate1State(status: StatusResponse | null): GateState {
  if (!status) return { tone: "pending", label: "SYNCING", detail: "Reading attestation…" };
  const usdc = status.assets.find((a) => a.key === "circleUsdc");
  const ok = Boolean(usdc?.attestation?.passed && usdc.assertAttestedOk);
  return ok
    ? { tone: "pass", label: "6/6 PASS", detail: "USDC SAC rejects negative amounts (#8)" }
    : { tone: "fail", label: "FAIL", detail: "USDC SAC attestation not confirmed" };
}

function gate2State(orderbook: OrderBookResponse | null, depth: bigint, floor: bigint, shown: string): GateState {
  if (!orderbook) return { tone: "pending", label: "SYNCING", detail: "Reading Horizon order book…" };
  const deep = depth >= floor;
  return {
    tone: deep ? "pass" : "warn",
    label: deep ? "DEEP" : "THIN",
    detail: `±2% bid depth $${shown} · ${orderbook.spreadBps} bps`,
  };
}

function borrowState(status: StatusResponse | null): GateState {
  const yusdc = status?.assets.find((a) => a.key === "yusdcFixture");
  if (!status || yusdc?.checkBorrowOk === undefined) {
    return { tone: "pending", label: "SYNCING", detail: "Simulating check_borrow…" };
  }
  if (yusdc.checkBorrowOk) {
    return { tone: "pass", label: "ALLOW", detail: "All gates clear — transfers execute atomically" };
  }
  const code = yusdc.checkBorrowErrorCode ?? "?";
  const name = yusdc.checkBorrowErrorName ?? "Reverted";
  return { tone: "fail", label: `#${code} BLOCKED`, detail: `${name} — zero balance drift` };
}

export function deriveGates(
  status: StatusResponse | null,
  orderbook: OrderBookResponse | null,
): GateSummary {
  const bidDepthQuote = parseQuote(orderbook?.bidDepthQuote);
  const bidDepthDisplay = orderbook ? fmtScaled(bidDepthQuote.toString(), 7, 2) : "—";
  const borrow = borrowState(status);
  const answer = borrow.tone === "pending" ? "CHECKING" : borrow.tone === "pass" ? "YES" : "NO";
  return {
    gate1: gate1State(status),
    gate2: gate2State(orderbook, bidDepthQuote, depthFloor(status), bidDepthDisplay),
    borrow,
    verdict: { answer, tone: borrow.tone, detail: borrow.detail },
    bidDepthQuote,
    bidDepthDisplay,
    spreadBps: orderbook?.spreadBps ?? null,
  };
}
