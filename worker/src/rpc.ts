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

interface RpcEnvelope<T> {
  result?: T;
  error?: { code?: number; message?: string };
}

export async function rpcCall<T>(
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
    const payload = (await res.json()) as RpcEnvelope<T>;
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
    throw new Error("RPC getLatestLedger missing closeTime");
  }
  return {
    sequence: Number(res.sequence),
    closeTime: BigInt(res.closeTime),
  };
}

function parseErrCode(msg: string): number | undefined {
  const m = /Error\(Contract,\s*#(\d+)\)/.exec(msg);
  return m ? Number(m[1]) : undefined;
}

export async function simulateCall(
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
  }>(rpcUrl, "simulateTransaction", { transaction: tx.toXDR() }, fetchImpl);

  if (sim.error) {
    return {
      ok: false,
      errorCode: parseErrCode(sim.error),
      errorRaw: sim.error,
    };
  }
  const retXdr = sim.results?.[0]?.xdr;
  if (!retXdr) return { ok: true, value: undefined };
  return { ok: true, value: scValToNative(xdr.ScVal.fromXDR(retXdr, "base64")) };
}

function enumTag(val: unknown): { tag: string; payload?: unknown } {
  if (typeof val === "string") return { tag: val };
  if (Array.isArray(val) && typeof val[0] === "string") {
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

function bytesToHex(b: unknown): string | null {
  if (b instanceof Uint8Array) {
    return Array.from(b)
      .map((x) => x.toString(16).padStart(2, "0"))
      .join("");
  }
  return null;
}

export async function readGlobalConfig(
  rpcUrl: string,
  src: string,
  guardId: string,
  fetchImpl: typeof fetch = fetch,
) {
  const sim = await simulateCall(rpcUrl, src, guardId, "get_global_config", [], fetchImpl);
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
    maxFutureSkewS: String(v.max_future_skew_s ?? "15"),
  };
}

export async function readAttestation(
  rpcUrl: string,
  src: string,
  guardId: string,
  tokenId: string,
  fetchImpl: typeof fetch = fetch,
) {
  const sim = await simulateCall(
    rpcUrl,
    src,
    guardId,
    "get_attestation",
    [new Address(tokenId).toScVal()],
    fetchImpl,
  );
  if (!sim.ok || !sim.value || typeof sim.value !== "object") return null;
  const v = sim.value as Record<string, unknown>;
  const exec = enumTag(v.executable);
  const overall = enumTag(v.overall_status);
  const checks = Array.isArray(v.checks) ? v.checks : [];
  return {
    executableKind: exec.tag === "StellarAsset" ? ("StellarAsset" as const) : ("Wasm" as const),
    wasmHashHex: exec.tag === "Wasm" ? bytesToHex(exec.payload) : null,
    passed: Boolean(v.passed),
    overallStatus: overall.tag,
    attestedTs: String(v.attested_ts ?? "0"),
    checks: checks.map((cRaw) => {
      const c = cRaw as Record<string, unknown>;
      return {
        fnName: String(c.fn_name),
        testAmount: String(c.test_amount),
        status: enumTag(c.status).tag,
        observedErrCode: Number(c.observed_err_code),
      };
    }),
  };
}

export async function readAssetConfig(
  rpcUrl: string,
  src: string,
  guardId: string,
  tokenId: string,
  fetchImpl: typeof fetch = fetch,
) {
  const sim = await simulateCall(
    rpcUrl,
    src,
    guardId,
    "get_asset_config",
    [new Address(tokenId).toScVal()],
    fetchImpl,
  );
  if (!sim.ok || !sim.value || typeof sim.value !== "object") return null;
  const v = sim.value as Record<string, unknown>;
  return {
    maxSnapshotAgeS: Number(v.max_snapshot_age_s ?? 300),
    minSdexDepthQuote: String(v.min_sdex_depth ?? "0"),
    maxDeviationBps: Number(v.max_deviation_bps ?? 0),
    maxLtvBps: Number(v.max_ltv_bps ?? 0),
    paused: Boolean(v.paused),
    enabled: Boolean(v.enabled),
  };
}

export async function readSnapshots(
  rpcUrl: string,
  src: string,
  guardId: string,
  tokenId: string,
  closeTime: bigint,
  fetchImpl: typeof fetch = fetch,
) {
  const sim = await simulateCall(
    rpcUrl,
    src,
    guardId,
    "get_snapshots",
    [new Address(tokenId).toScVal()],
    fetchImpl,
  );
  if (!sim.ok || !Array.isArray(sim.value)) return [];
  return sim.value.map((raw) => {
    const s = raw as Record<string, unknown>;
    const observed = BigInt((s.observed_ts as bigint | number | string) ?? 0);
    return {
      keeper: String(s.keeper),
      bidDepthQuote: String(s.bid_depth_quote ?? "0"),
      askDepthQuote: String(s.ask_depth_quote ?? "0"),
      spotPrice1e14: String(s.spot_price_1e14 ?? "0"),
      spreadBps: Number(s.spread_bps ?? 0),
      observedTs: observed.toString(),
      ageSeconds: Number(closeTime - observed),
    };
  });
}

export async function readReflectorPrice(
  rpcUrl: string,
  src: string,
  oracleId: string,
  symbol: string,
  fetchImpl: typeof fetch = fetch,
) {
  const assetArg = xdr.ScVal.scvVec([
    xdr.ScVal.scvSymbol("Other"),
    nativeToScVal(symbol, { type: "symbol" }),
  ]);
  const sim = await simulateCall(rpcUrl, src, oracleId, "lastprice", [assetArg], fetchImpl);
  if (!sim.ok || !sim.value || typeof sim.value !== "object") return null;
  const v = sim.value as Record<string, unknown>;
  return {
    price: String(v.price ?? "0"),
    timestamp: String(v.timestamp ?? "0"),
  };
}
