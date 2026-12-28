import { StellarWalletsKit } from "@creit.tech/stellar-wallets-kit/sdk";
import { Networks } from "@creit.tech/stellar-wallets-kit/types";
import { defaultModules } from "@creit.tech/stellar-wallets-kit/modules/utils";
import {
  TESTNET_PASSPHRASE,
  supportsTestnetCheck,
  verifyTestnetPassphrase,
  type NetworkCheckResult,
} from "./walletGuard";

export { TESTNET_PASSPHRASE, verifyTestnetPassphrase, type NetworkCheckResult };
export const PINNED_WALLET_NETWORK = Networks.TESTNET;

let initialized = false;

export function ensureWalletKitInit(): void {
  if (!initialized) {
    StellarWalletsKit.init({
      network: PINNED_WALLET_NETWORK,
      modules: defaultModules({ filterBy: supportsTestnetCheck }),
    });
    initialized = true;
  }
}

export async function connectWallet(): Promise<{
  address: string;
  networkCheck: NetworkCheckResult;
}> {
  ensureWalletKitInit();
  const { address } = await StellarWalletsKit.authModal();
  const networkCheck = await recheckWalletNetwork();
  return { address, networkCheck };
}

export async function recheckWalletNetwork(): Promise<NetworkCheckResult> {
  ensureWalletKitInit();
  try {
    const net = await StellarWalletsKit.getNetwork();
    return verifyTestnetPassphrase(net.networkPassphrase);
  } catch {
    return verifyTestnetPassphrase("");
  }
}

export async function signTestnetXdr(xdr: string, address: string): Promise<string> {
  const check = await recheckWalletNetwork();
  if (!check.ok || check.mismatch) {
    throw new Error(check.reason ?? "Wrong network — switch your wallet to Stellar Testnet");
  }
  const { signedTxXdr } = await StellarWalletsKit.signTransaction(xdr, {
    address,
    networkPassphrase: TESTNET_PASSPHRASE,
  });
  return signedTxXdr;
}
