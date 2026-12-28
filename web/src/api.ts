export interface ProbeCheckView {
  fnName: string;
  testAmount: string;
  status: string;
  observedErrCode: number;
}

export interface AttestationView {
  executableKind: "StellarAsset" | "Wasm";
  wasmHashHex: string | null;
  passed: boolean;
  overallStatus: string;
  checks: ProbeCheckView[];
  attestedTs: string;
}

export interface DepthSnapshotView {
  keeper: string;
  bidDepthQuote: string;
  askDepthQuote: string;
  spotPrice1e14: string;
  spreadBps: number;
  observedTs: string;
  ageSeconds: number;
}

export interface AssetStatusView {
  key: string;
  label: string;
  token: string;
  attestation: AttestationView | null;
  assertAttestedOk: boolean;
  assertAttestedErrorCode?: number;
  assertAttestedErrorName?: string;
  snapshots: DepthSnapshotView[];
  checkBorrowOk?: boolean;
  checkBorrowErrorCode?: number;
  checkBorrowErrorName?: string;
  maxSnapshotAgeS?: number;
  minSdexDepthQuote?: string;
}

export interface StatusResponse {
  network: string;
  rpcUrl: string;
  ledgerSeq: number;
  closeTime: string;
  fetchedAt: string;
  cronStatus: string;
  contracts: {
    taronGuard: string;
    demoLender: string;
    yusdcFixture: string;
    authFirstFixture: string;
    mockPool: string;
    circleUsdcSac: string;
    nativeXlmSac: string;
    reflectorCexDex: string;
    /** Missing until the faucet contract is deployed. */
    testFaucet?: string;
  };
  wasmHashes: {
    yusdcBad: string;
    yusdcPatched: string;
    yusdcV2: string;
  };
  globalConfig: {
    admin: string;
    pendingAdmin: string | null;
    paused: boolean;
    quorumK: number;
    keepers: string[];
    maxFutureSkewS: string;
  };
  reflector: {
    xlm: { price: string; timestamp: string } | null;
    usdc: { price: string; timestamp: string } | null;
  };
  assets: AssetStatusView[];
  explorerBase: string;
}

export interface OrderBookLevel {
  price: string;
  amount: string;
}

export interface OrderBookResponse {
  fetchedAt: string;
  valid: boolean;
  crossed: boolean;
  bandBps: number;
  spreadBps: number;
  bestBid1e14: string;
  bestAsk1e14: string;
  mid1e14: string;
  bidDepthQuote: string;
  askDepthQuote: string;
  filteredDustLevels: number;
  includedBidLevels: number;
  includedAskLevels: number;
  bids: OrderBookLevel[];
  asks: OrderBookLevel[];
  off_chain_keeper_input: true;
}

export interface ScenarioEntry {
  id: string;
  title: string;
  synthetic: boolean;
  status: string;
  summary: string;
  errorCode?: string;
  txHashes: Array<{ label: string; hash: string; url: string }>;
}

export interface ScenariosResponse {
  network: string;
  explorerBase: string;
  p0Headline: string;
  excludedIncidents: string[];
  scenarios: ScenarioEntry[];
}

export async function fetchStatus(): Promise<StatusResponse> {
  const res = await fetch("/api/status");
  if (!res.ok) throw new Error(`/api/status returned HTTP ${res.status}`);
  return (await res.json()) as StatusResponse;
}

export async function fetchOrderBook(): Promise<OrderBookResponse> {
  const res = await fetch("/api/orderbook");
  if (!res.ok) throw new Error(`/api/orderbook returned HTTP ${res.status}`);
  return (await res.json()) as OrderBookResponse;
}

export async function fetchScenarios(): Promise<ScenariosResponse> {
  const res = await fetch("/api/scenarios");
  if (!res.ok) throw new Error(`/api/scenarios returned HTTP ${res.status}`);
  return (await res.json()) as ScenariosResponse;
}

export type MainnetVerdict = "yes" | "partial" | "no" | "unavailable";
export type MainnetReason =
  | "ok" | "same_source" | "token_unsafe" | "no_buyers" | "thin" | "price_mismatch"
  | "token_unknown" | "book_missing" | "price_missing";

export interface MainnetTokenView {
  code: string;
  verdict: MainnetVerdict;
  reason: MainnetReason;
  /** 7 decimals. Null when it couldn't be read. */
  buyersQuote: string | null;
  marketPrice1e14: string | null;
}

export interface MainnetResponse {
  network: "mainnet";
  preview: true;
  checkedAt: string;
  tokens: MainnetTokenView[];
}

export async function fetchMainnet(): Promise<MainnetResponse> {
  const res = await fetch("/api/mainnet");
  if (!res.ok) throw new Error(`/api/mainnet returned HTTP ${res.status}`);
  return (await res.json()) as MainnetResponse;
}

export function fmtScaled(raw: string | undefined, decimals: number, maxFrac = 6): string {
  if (!raw) return "—";
  try {
    const val = BigInt(raw);
    const neg = val < 0n;
    const abs = neg ? -val : val;
    const factor = 10n ** BigInt(decimals);
    const whole = abs / factor;
    const wholeFmt = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    const frac = (abs % factor).toString().padStart(decimals, "0").slice(0, maxFrac);
    return `${neg ? "-" : ""}${wholeFmt}.${frac}`;
  } catch {
    return raw;
  }
}

/** Whole dollars from a 7-decimal amount, rounded down so buyers are never overstated. */
export function wholeDollars(raw: string): string {
  return `$${fmtScaled(raw, 7, 0).replace(/\.$/, "")}`;
}

export function shortAddr(addr: string, head = 6, tail = 4): string {
  if (!addr || addr.length <= head + tail + 2) return addr;
  return `${addr.slice(0, head)}…${addr.slice(-tail)}`;
}
