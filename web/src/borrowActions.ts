import { Address, Contract, Networks, TransactionBuilder, nativeToScVal, rpc } from "@stellar/stellar-sdk";
import type { StatusResponse } from "./api";
import { decodeTaronError } from "./errors";

export interface BorrowResult {
  kind: "pass" | "fail";
  title: string;
  detail: string;
  /** TaronError code, when the guard refused the loan. */
  code?: number;
  txUrl?: string;
}

const UNIT = 10_000_000n;

/** Whole-token string → 7-decimal i128 units; null when not a finite number ≥ min. */
export function toUnits(raw: string, min: number): bigint | null {
  const n = Number(raw);
  if (raw.trim() === "" || !Number.isFinite(n) || n < min) return null;
  return BigInt(Math.floor(n)) * UNIT;
}

function errorResult(err: unknown, fallbackTitle: string): BorrowResult {
  const dec = decodeTaronError(err instanceof Error ? err.message : String(err));
  return {
    kind: "fail",
    title: dec.code ? `REVERT #${dec.code} (${dec.name})` : `${fallbackTitle} (${dec.name})`,
    detail: dec.message,
    code: dec.code ?? undefined,
  };
}

export async function simulateCheckBorrow(
  status: StatusResponse,
  source: string,
  token: string,
  collateral: bigint,
  debt: bigint,
): Promise<BorrowResult> {
  try {
    const server = new rpc.Server(status.rpcUrl);
    const account = await server.getAccount(source);
    const guard = new Contract(status.contracts.taronGuard);
    const tx = new TransactionBuilder(account, { fee: "100", networkPassphrase: Networks.TESTNET })
      .addOperation(
        guard.call(
          "check_borrow",
          new Address(source).toScVal(),
          new Address(token).toScVal(),
          nativeToScVal(collateral, { type: "i128" }),
          nativeToScVal(debt, { type: "i128" }),
        ),
      )
      .setTimeout(30)
      .build();
    const sim = await server.simulateTransaction(tx);
    if (rpc.Api.isSimulationError(sim)) {
      const dec = decodeTaronError(sim.error);
      return { kind: "fail", title: `REVERT #${dec.code ?? "?"} (${dec.name})`, detail: `${dec.message} No balances moved.`, code: dec.code ?? undefined };
    }
    return {
      kind: "pass",
      title: "check_borrow APPROVED (read-only simulation)",
      detail: "All Gate 1 and Gate 2 safety checks passed for these amounts.",
    };
  } catch (err) {
    return errorResult(err, "Simulation failed");
  }
}

export async function submitDemoBorrow(
  status: StatusResponse,
  walletAddress: string,
  collateral: bigint,
  debt: bigint,
): Promise<BorrowResult> {
  try {
    const server = new rpc.Server(status.rpcUrl);
    const account = await server.getAccount(walletAddress);
    const lender = new Contract(status.contracts.demoLender);
    const tx = new TransactionBuilder(account, { fee: "10000", networkPassphrase: Networks.TESTNET })
      .addOperation(
        lender.call(
          "borrow",
          new Address(walletAddress).toScVal(),
          nativeToScVal(collateral, { type: "i128" }),
          nativeToScVal(debt, { type: "i128" }),
        ),
      )
      .setTimeout(60)
      .build();
    const prepared = await server.prepareTransaction(tx);
    // signTestnetXdr re-checks the wallet passphrase and throws on any non-Testnet network.
    const { signTestnetXdr } = await import("./wallet");
    const signedXdr = await signTestnetXdr(prepared.toXDR(), walletAddress);
    const sent = await server.sendTransaction(TransactionBuilder.fromXDR(signedXdr, Networks.TESTNET));
    if (sent.status === "ERROR") {
      const dec = decodeTaronError(JSON.stringify(sent.errorResult ?? sent));
      return { kind: "fail", title: `Rejected (${dec.name})`, detail: `${dec.message} Balances remain unchanged.` };
    }
    return {
      kind: "pass",
      title: "Submitted to Stellar Testnet",
      detail: `Transaction hash: ${sent.hash}`,
      txUrl: `${status.explorerBase}/${sent.hash}`,
    };
  } catch (err) {
    return errorResult(err, "Borrow blocked or cancelled");
  }
}
