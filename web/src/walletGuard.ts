/**
 * Pure pre-sign Stellar Testnet network guard (zero browser/wallet deps).
 * Strictly pinned to Stellar Testnet — NEVER falls back to Mainnet.
 */
export const TESTNET_PASSPHRASE = "Test SDF Network ; September 2015";

/**
 * Wallets that can't pass the check below. MetaMask is mainnet-only for Stellar, and the
 * others can't tell a site which network they're on, so offering them is a dead end.
 */
const WALLETS_WITHOUT_TESTNET_CHECK: readonly string[] = ["metamask", "albedo", "xbull", "lobstr", "hana", "rabet", "onekey"];

export function supportsTestnetCheck(wallet: { productId: string }): boolean {
  return !WALLETS_WITHOUT_TESTNET_CHECK.includes(wallet.productId.toLowerCase());
}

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
      reason: "Wallet did not report a network passphrase — switch your wallet to Stellar Testnet.",
    };
  }
  if (normalized !== TESTNET_PASSPHRASE) {
    return {
      ok: false,
      networkPassphrase: normalized,
      mismatch: true,
      reason: "Wrong network — switch your wallet to Stellar Testnet",
    };
  }
  return {
    ok: true,
    networkPassphrase: normalized,
    mismatch: false,
  };
}
