export const TARON_ERRORS: Record<number, { name: string; message: string }> = {
  1: { name: "Unauthorized", message: "Caller is not authorized for this admin or keeper action." },
  2: { name: "NotAttested", message: "Token has no Gate 1 negative-transfer attestation yet." },
  3: { name: "ExecutableMissing", message: "Address is not a deployable WASM or Stellar Asset contract." },
  4: {
    name: "WasmHashMismatch",
    message: "Live contract bytecode hash changed after attestation — re-attestation required before borrowing.",
  },
  5: {
    name: "NegativeTransferAccepted",
    message: "Token accepted a negative transfer/approve amount (R-XLM-013 class failure). Blocked fail-closed.",
  },
  6: { name: "OracleMissingOrStale", message: "Primary Reflector SEP-40 oracle price is missing, zero, or stale." },
  7: { name: "PoolDepthTooLow", message: "Onchain Soroban pool reserve depth is below the minimum threshold." },
  8: { name: "SdexSnapshotMissing", message: "No keeper depth snapshots have been submitted for this asset." },
  9: {
    name: "SdexSnapshotStale",
    message: "All keeper snapshots are older than max_snapshot_age_s (or exceed 15s future skew). Blocked fail-closed.",
  },
  10: {
    name: "SdexDepthTooLow",
    message: "Conservative MIN ±2% SDEX bid depth is below the required threshold.",
  },
  11: {
    name: "PriceDeviationTooHigh",
    message: "Median SDEX spot diverges from Reflector oracle beyond max_deviation_bps.",
  },
  12: { name: "MathOverflow", message: "Checked CAP-82 I256 collateral or LTV math overflowed." },
  13: { name: "InsufficientCollateral", message: "Requested debt exceeds max LTV for the collateral value." },
  14: {
    name: "ProbeInconclusive",
    message: "Token checked require_auth() before rejecting negative amount (auth-first). Fails closed.",
  },
  15: { name: "AssetNotConfigured", message: "Collateral asset is not enabled in TaronGuard." },
  16: { name: "GlobalPaused", message: "TaronGuard is globally paused by admin." },
  17: { name: "AssetPaused", message: "This collateral asset is currently paused." },
  18: { name: "QuorumNotMet", message: "Fewer than quorum_k fresh keeper snapshots are available." },
  19: { name: "InvalidConfig", message: "Invalid guard or asset configuration parameters." },
  20: {
    name: "SecondaryOracleDeviation",
    message: "Secondary SEP-40 oracle diverges from primary Reflector beyond limit.",
  },
  21: {
    name: "WrongErrorCode",
    message: "Token rejected negative amount with a non-#8 error code instead of SAC parity (#8).",
  },
  22: { name: "NoPendingAdmin", message: "No pending two-step admin transfer exists." },
  23: { name: "AlreadyInitialized", message: "Contract has already been initialized." },
  24: { name: "InvalidAmount", message: "Amount must be strictly positive (or non-negative for debt/depth)." },
};

export function decodeTaronError(raw: string | undefined, explicitCode?: number): {
  code?: number;
  name: string;
  message: string;
} {
  let code = explicitCode;
  if (code === undefined && raw) {
    const m = /Error\(Contract,\s*#(\d+)\)/.exec(raw);
    if (m) code = Number(m[1]);
  }
  if (code !== undefined && TARON_ERRORS[code]) {
    return { code, ...TARON_ERRORS[code] };
  }
  return {
    code,
    name: code !== undefined ? `ContractError#${code}` : "SimulationError",
    message: raw ?? "Unknown contract error.",
  };
}
