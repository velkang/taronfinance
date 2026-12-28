import { Address, Contract, Networks, TransactionBuilder, nativeToScVal, rpc, scValToNative, type Account, type xdr } from "@stellar/stellar-sdk";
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

const CONFIRM_ATTEMPTS = 20;

/** Plain words for problems that aren't TaronFi refusals, or null. */
export function friendlyTxError(raw: string): string | null {
  if (/Error\(Contract,\s*#101\)/.test(raw)) return "You can only do this once a day. Try again tomorrow.";
  if (/Error\(Contract,\s*#102\)/.test(raw)) return "Our test tokens have run out. You can still check loans without them.";
  if (/account not found/i.test(raw)) return "This wallet isn't set up on the test network yet. Fund it with Friendbot in your wallet, then try again.";
  return null;
}

function txError(err: unknown, title: string): BorrowResult {
  const detail = friendlyTxError(err instanceof Error ? err.message : String(err));
  return detail ? { kind: "fail", title, detail } : errorResult(err, title);
}

function buildCall(account: Account, op: xdr.Operation) {
  return new TransactionBuilder(account, { fee: "10000", networkPassphrase: Networks.TESTNET })
    .addOperation(op)
    .setTimeout(60)
    .build();
}

/** Signs in the wallet, sends, and waits until the network confirms the result. */
async function signAndConfirm(server: rpc.Server, status: StatusResponse, wallet: string, op: xdr.Operation) {
  const prepared = await server.prepareTransaction(buildCall(await server.getAccount(wallet), op));
  // signTestnetXdr re-checks the wallet passphrase and throws on any non-Testnet network.
  const { signTestnetXdr } = await import("./wallet");
  const signedXdr = await signTestnetXdr(prepared.toXDR(), wallet);
  const sent = await server.sendTransaction(TransactionBuilder.fromXDR(signedXdr, Networks.TESTNET));
  if (sent.status === "ERROR" || sent.status === "TRY_AGAIN_LATER") {
    throw new Error("The network didn't accept the transaction. Nothing moved. Please try again.");
  }
  const final = await server.pollTransaction(sent.hash, { attempts: CONFIRM_ATTEMPTS });
  return { outcome: final.status, txUrl: `${status.explorerBase}/${sent.hash}` };
}

function outcomeResult(outcome: rpc.Api.GetTransactionStatus, txUrl: string, title: string, detail: string): BorrowResult {
  if (outcome === rpc.Api.GetTransactionStatus.SUCCESS) return { kind: "pass", title, detail, txUrl };
  return outcome === rpc.Api.GetTransactionStatus.FAILED
    ? { kind: "fail", title: "It didn't go through", detail: "The network refused the transaction. No tokens moved.", txUrl }
    : { kind: "fail", title: "Not confirmed yet", detail: "The network is slow right now. Open the link to see the result.", txUrl };
}

async function tokenBalance(server: rpc.Server, wallet: string, token: string): Promise<bigint> {
  const op = new Contract(token).call("balance", new Address(wallet).toScVal());
  const sim = await server.simulateTransaction(buildCall(await server.getAccount(wallet), op));
  if (!rpc.Api.isSimulationSuccess(sim) || !sim.result) throw new Error("Couldn't read your yUSDC balance. Please try again.");
  return BigInt(scValToNative(sim.result.retval));
}

export async function claimTestTokens(status: StatusResponse, wallet: string): Promise<BorrowResult> {
  try {
    if (!status.contracts.testFaucet) throw new Error("Test tokens aren't available yet.");
    const op = new Contract(status.contracts.testFaucet).call("claim", new Address(wallet).toScVal());
    const { outcome, txUrl } = await signAndConfirm(new rpc.Server(status.rpcUrl), status, wallet, op);
    return outcomeResult(outcome, txUrl, "You have 100 more yUSDC", "You can now take the test loan above.");
  } catch (err) {
    return txError(err, "No tokens were sent");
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
    // The token's own "balance too low" error is also #10, so check here instead of misreading it.
    if ((await tokenBalance(server, walletAddress, status.contracts.yusdcFixture)) < collateral) {
      return { kind: "fail", title: "Not enough yUSDC", detail: "Your wallet has less yUSDC than you want to hand over. Nothing was sent." };
    }
    const op = new Contract(status.contracts.demoLender).call(
      "borrow",
      new Address(walletAddress).toScVal(),
      nativeToScVal(collateral, { type: "i128" }),
      nativeToScVal(debt, { type: "i128" }),
    );
    const { outcome, txUrl } = await signAndConfirm(server, status, walletAddress, op);
    return outcomeResult(outcome, txUrl, "Your test loan went through", "The test XLM is in your wallet.");
  } catch (err) {
    return txError(err, "Borrow blocked or cancelled");
  }
}
