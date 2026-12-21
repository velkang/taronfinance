/**
 * Pure pre-sign Stellar Testnet network guard (zero browser/wallet deps).
 * Strictly pinned to Stellar Testnet — NEVER falls back to Mainnet.
 */
export const TESTNET_PASSPHRASE = "Test SDF Network ; September 2015";

export interface NetworkCheckResult {
  ok: boolean;
  networkPassphrase: string;
  mismatch: boolean;
  reason?: string;
}

export function verifyTestnetPassphrase(
  networkPassphrase: string | null | undefined,
): NetworkCheckResult {
  const normalized = (networkPassphrase ?? "").trim();
  if (!normalized) {
    return {
      ok: false,
      networkPassphrase: "",
      mismatch: true,
      reason: "Wallet did not report a network passphrase — switch Freighter to Stellar Testnet.",
    };
  }
  if (normalized !== TESTNET_PASSPHRASE) {
    return {
      ok: false,
      networkPassphrase: normalized,
      mismatch: true,
      reason: "Wrong network — switch Freighter to Stellar Testnet",
    };
  }
  return {
    ok: true,
    networkPassphrase: normalized,
    mismatch: false,
  };
}
