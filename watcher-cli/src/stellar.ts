import {
  Account,
  Address,
  Contract,
  Networks,
  TransactionBuilder,
  nativeToScVal,
  scValToNative,
  xdr,
} from "@stellar/stellar-sdk";

export interface LedgerClock {
  sequence: number;
  closeTime: bigint;
}

export interface GlobalConfigView {
  admin: string;
  pendingAdmin: string | null;
  paused: boolean;
  quorumK: number;
  keepers: string[];
  maxFutureSkewS: bigint;
}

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
  attestedTs: bigint;
}

export interface DepthSnapshotView {
  keeper: string;
  bidDepthQuote: bigint;
  askDepthQuote: bigint;
  spotPrice1e14: bigint;
  spreadBps: number;
  observedTs: bigint;
}

export interface PriceDataView {
  price: bigint;
  timestamp: bigint;
}

export interface SimulationResult<T = unknown> {
  ok: boolean;
  value?: T;
  errorCode?: number;
  errorRaw?: string;
}

export const TARON_ERROR_NAMES: Record<number, string> = {
  1: "Unauthorized",
  2: "NotAttested",
  3: "ExecutableMissing",
  4: "WasmHashMismatch",
  5: "NegativeTransferAccepted",
  6: "OracleMissingOrStale",
  7: "PoolDepthTooLow",
  8: "SdexSnapshotMissing",
  9: "SdexSnapshotStale",
  10: "SdexDepthTooLow",
  11: "PriceDeviationTooHigh",
  12: "MathOverflow",
  13: "InsufficientCollateral",
  14: "ProbeInconclusive",
  15: "AssetNotConfigured",
  16: "GlobalPaused",
  17: "AssetPaused",
  18: "QuorumNotMet",
  19: "InvalidConfig",
  20: "SecondaryOracleDeviation",
  21: "WrongErrorCode",
  22: "NoPendingAdmin",
  23: "AlreadyInitialized",
  24: "InvalidAmount",
};

interface RpcResponse<T> {
  result?: T;
  error?: { code?: number; message?: string };
}

async function rpcCall<T>(
  rpcUrl: string,
  method: string,
  params?: Record<string, unknown>,
  fetchImpl: typeof fetch = fetch,
  timeoutMs = 10_000,
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(rpcUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method,
        ...(params ? { params } : {}),
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`RPC ${method} HTTP ${res.status}: ${res.statusText}`);
    }
    const payload = (await res.json()) as RpcResponse<T>;
    if (payload.error) {
      throw new Error(
        `RPC ${method} error ${payload.error.code ?? "?"}: ${payload.error.message ?? "unknown"}`,
      );
    }
    if (payload.result === undefined) {
      throw new Error(`RPC ${method} missing result`);
    }
    return payload.result;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Always reads authoritative ledger `closeTime` from RPC `getLatestLedger`
 * (never local wall-clock `Date.now()`). Zero `queryEvents` usage.
 */
export async function getLedgerClock(
  rpcUrl: string,
  fetchImpl: typeof fetch = fetch,
): Promise<LedgerClock> {
  const res = await rpcCall<{ sequence: number; closeTime: string | number }>(
    rpcUrl,
    "getLatestLedger",
    undefined,
    fetchImpl,
  );
  if (res.closeTime === undefined || res.closeTime === null) {
    throw new Error("RPC getLatestLedger did not return closeTime");
  }
  return {
    sequence: Number(res.sequence),
    closeTime: BigInt(res.closeTime),
  };
}

function parseContractErrorCode(errorText: string): number | undefined {
  const m = /Error\(Contract,\s*#(\d+)\)/.exec(errorText);
  return m ? Number(m[1]) : undefined;
}

export async function simulateContractCall(
  rpcUrl: string,
  sourceAccount: string,
  contractId: string,
  method: string,
  args: xdr.ScVal[] = [],
  fetchImpl: typeof fetch = fetch,
): Promise<SimulationResult<unknown>> {
  const account = new Account(sourceAccount, "0");
  const contract = new Contract(contractId);
  const tx = new TransactionBuilder(account, {
    fee: "100",
    networkPassphrase: Networks.TESTNET,
  })
    .addOperation(contract.call(method, ...args))
    .setTimeout(30)
    .build();

  const sim = await rpcCall<{
    error?: string;
    results?: Array<{ xdr?: string }>;
  }>(
    rpcUrl,
    "simulateTransaction",
    { transaction: tx.toXDR() },
    fetchImpl,
  );

  if (sim.error) {
    return {
      ok: false,
      errorCode: parseContractErrorCode(sim.error),
      errorRaw: sim.error,
    };
  }

  const retvalXdr = sim.results?.[0]?.xdr;
  if (!retvalXdr) {
    return { ok: true, value: undefined };
  }
  const scVal = xdr.ScVal.fromXDR(retvalXdr, "base64");
  return { ok: true, value: scValToNative(scVal) };
}

function extractEnumTag(val: unknown): { tag: string; payload?: unknown } {
  if (typeof val === "string") return { tag: val };
  if (Array.isArray(val) && val.length > 0 && typeof val[0] === "string") {
    return { tag: val[0], payload: val[1] };
  }
  if (val && typeof val === "object") {
    const keys = Object.keys(val as Record<string, unknown>);
    if (keys.length === 1) {
      return { tag: keys[0], payload: (val as Record<string, unknown>)[keys[0]] };
    }
  }
  return { tag: String(val) };
}

function bytesToHex(bytes: unknown): string | null {
  if (bytes instanceof Uint8Array) {
    return Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  if (typeof bytes === "string" && /^[0-9a-fA-F]{64}$/.test(bytes)) {
    return bytes.toLowerCase();
  }
  return null;
}

export async function readGlobalConfig(
  rpcUrl: string,
  sourceAccount: string,
  guardId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<GlobalConfigView> {
  const sim = await simulateContractCall(
    rpcUrl,
    sourceAccount,
    guardId,
    "get_global_config",
    [],
    fetchImpl,
  );
  if (!sim.ok || !sim.value || typeof sim.value !== "object") {
    throw new Error(`get_global_config failed: ${sim.errorRaw ?? "empty"}`);
  }
  const v = sim.value as Record<string, unknown>;
  return {
    admin: String(v.admin),
    pendingAdmin: v.pending_admin ? String(v.pending_admin) : null,
    paused: Boolean(v.paused),
    quorumK: Number(v.quorum_k),
    keepers: Array.isArray(v.keepers) ? v.keepers.map(String) : [],
    maxFutureSkewS: BigInt((v.max_future_skew_s as bigint | number | string) ?? 15),
  };
}

export async function readAttestation(
  rpcUrl: string,
  sourceAccount: string,
  guardId: string,
  tokenId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<AttestationView | null> {
  const sim = await simulateContractCall(
    rpcUrl,
    sourceAccount,
    guardId,
    "get_attestation",
    [new Address(tokenId).toScVal()],
    fetchImpl,
  );
  if (!sim.ok) {
    throw new Error(`get_attestation(${tokenId}) failed: ${sim.errorRaw}`);
  }
  if (!sim.value || typeof sim.value !== "object") return null;
  const v = sim.value as Record<string, unknown>;
  const exec = extractEnumTag(v.executable);
  const overall = extractEnumTag(v.overall_status);
  const rawChecks = Array.isArray(v.checks) ? v.checks : [];
  return {
    executableKind: exec.tag === "StellarAsset" ? "StellarAsset" : "Wasm",
    wasmHashHex: exec.tag === "Wasm" ? bytesToHex(exec.payload) : null,
    passed: Boolean(v.passed),
    overallStatus: overall.tag,
    attestedTs: BigInt((v.attested_ts as bigint | number | string) ?? 0),
    checks: rawChecks.map((item) => {
      const c = item as Record<string, unknown>;
      const st = extractEnumTag(c.status);
      return {
        fnName: String(c.fn_name),
        testAmount: String(c.test_amount),
        status: st.tag,
        observedErrCode: Number(c.observed_err_code),
      };
    }),
  };
}

export async function readSnapshots(
  rpcUrl: string,
  sourceAccount: string,
  guardId: string,
  tokenId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<DepthSnapshotView[]> {
  const sim = await simulateContractCall(
    rpcUrl,
    sourceAccount,
    guardId,
    "get_snapshots",
    [new Address(tokenId).toScVal()],
    fetchImpl,
  );
  if (!sim.ok) {
    throw new Error(`get_snapshots(${tokenId}) failed: ${sim.errorRaw}`);
  }
  if (!Array.isArray(sim.value)) return [];
  return sim.value.map((item) => {
    const s = item as Record<string, unknown>;
    return {
      keeper: String(s.keeper),
      bidDepthQuote: BigInt((s.bid_depth_quote as bigint | number | string) ?? 0),
      askDepthQuote: BigInt((s.ask_depth_quote as bigint | number | string) ?? 0),
      spotPrice1e14: BigInt((s.spot_price_1e14 as bigint | number | string) ?? 0),
      spreadBps: Number(s.spread_bps ?? 0),
      observedTs: BigInt((s.observed_ts as bigint | number | string) ?? 0),
    };
  });
}

export async function readReflectorPrice(
  rpcUrl: string,
  sourceAccount: string,
  oracleId: string,
  symbol: string,
  fetchImpl: typeof fetch = fetch,
): Promise<PriceDataView | null> {
  // Reflector SEP-40 enum: Asset::Other(Symbol)
  const assetArg = xdr.ScVal.scvVec([
    xdr.ScVal.scvSymbol("Other"),
    nativeToScVal(symbol, { type: "symbol" }),
  ]);
  const sim = await simulateContractCall(
    rpcUrl,
    sourceAccount,
    oracleId,
    "lastprice",
    [assetArg],
    fetchImpl,
  );
  if (!sim.ok || !sim.value || typeof sim.value !== "object") return null;
  const v = sim.value as Record<string, unknown>;
  return {
    price: BigInt((v.price as bigint | number | string) ?? 0),
    timestamp: BigInt((v.timestamp as bigint | number | string) ?? 0),
  };
}

export async function simulateAssertAttested(
  rpcUrl: string,
  sourceAccount: string,
  guardId: string,
  tokenId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<SimulationResult<unknown>> {
  return simulateContractCall(
    rpcUrl,
    sourceAccount,
    guardId,
    "assert_attested",
    [new Address(tokenId).toScVal()],
    fetchImpl,
  );
}

export async function simulateCheckBorrow(
  rpcUrl: string,
  sourceAccount: string,
  guardId: string,
  borrower: string,
  collateralToken: string,
  collateralAmount: bigint,
  debtAmountQuote: bigint,
  fetchImpl: typeof fetch = fetch,
): Promise<SimulationResult<unknown>> {
  return simulateContractCall(
    rpcUrl,
    sourceAccount,
    guardId,
    "check_borrow",
    [
      new Address(borrower).toScVal(),
      new Address(collateralToken).toScVal(),
      nativeToScVal(collateralAmount, { type: "i128" }),
      nativeToScVal(debtAmountQuote, { type: "i128" }),
    ],
    fetchImpl,
  );
}
