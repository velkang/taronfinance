import { useCallback, useEffect, useState } from "react";
import { Account, Address, Contract, Networks, TransactionBuilder, rpc, scValToNative } from "@stellar/stellar-sdk";
import { fmtScaled, type StatusResponse } from "./api";

/** Raw 7-decimal amounts. null means the read failed, never zero. */
export interface WalletBalances {
  yusdc: bigint | null;
  xlm: bigint | null;
}

/** Stellar's built-in asset contract answers #6 for a wallet that was never funded. */
export function isMissingAccount(error: string): boolean {
  return /Error\(Contract,\s*#6\)/.test(error);
}

/** Read-only: works for wallets that aren't funded yet, and needs no signature. */
export async function readTokenBalance(server: rpc.Server, wallet: string, token: string): Promise<bigint> {
  const tx = new TransactionBuilder(new Account(wallet, "0"), { fee: "100", networkPassphrase: Networks.TESTNET })
    .addOperation(new Contract(token).call("balance", new Address(wallet).toScVal()))
    .setTimeout(30)
    .build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) {
    if (isMissingAccount(sim.error)) return 0n;
    throw new Error("Couldn't read the balance. Please try again.");
  }
  if (!sim.result) throw new Error("Couldn't read the balance. Please try again.");
  return BigInt(scValToNative(sim.result.retval));
}

/** Rounded down to 2 decimals, so a balance is never overstated. */
export function fmtBalance(raw: bigint): string {
  if (raw > 0n && raw < 100_000n) return "less than 0.01";
  return fmtScaled(raw.toString(), 7, 2).replace(/\.?0+$/, "");
}

export function useWalletBalances(status: StatusResponse, wallet: string | null) {
  const { rpcUrl } = status;
  const { yusdcFixture, nativeXlmSac } = status.contracts;
  const [loaded, setLoaded] = useState<{ wallet: string; balances: WalletBalances } | null>(null);
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    if (!wallet) return;
    let current = true;
    const server = new rpc.Server(rpcUrl);
    const read = (token: string) => readTokenBalance(server, wallet, token).catch(() => null);
    void Promise.all([read(yusdcFixture), read(nativeXlmSac)]).then(([yusdc, xlm]) => {
      if (current) setLoaded({ wallet, balances: { yusdc, xlm } });
    });
    return () => {
      current = false;
    };
  }, [wallet, rpcUrl, yusdcFixture, nativeXlmSac, version]);

  // Someone may fund the wallet in another tab and come back.
  useEffect(() => {
    if (!wallet) return;
    window.addEventListener("focus", reload);
    return () => window.removeEventListener("focus", reload);
  }, [wallet, reload]);

  return { balances: loaded && loaded.wallet === wallet ? loaded.balances : null, reload };
}
