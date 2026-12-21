import {
  Address,
  Contract,
  Keypair,
  Networks,
  TransactionBuilder,
  nativeToScVal,
  rpc,
} from "@stellar/stellar-sdk";
import { getLedgerClock } from "./stellar.js";
import type { OrderBookDepthResult } from "./orderbook.js";

export interface SubmitSnapshotParams {
  rpcUrl: string;
  guardId: string;
  tokenId: string;
  keeperSecret: string;
  depth: OrderBookDepthResult;
  observedTs?: bigint;
}

/**
 * Optional keeper transaction submitter.
 * Reads secret strictly from caller-supplied env var; never logs or persists secret keys.
 */
export async function submitDepthSnapshot(
  params: SubmitSnapshotParams,
): Promise<{ txHash: string; ledger: number; observedTs: bigint }> {
  const keypair = Keypair.fromSecret(params.keeperSecret);
  const server = new rpc.Server(params.rpcUrl);
  const clock = await getLedgerClock(params.rpcUrl);
  const observedTs = params.observedTs ?? clock.closeTime;

  const account = await server.getAccount(keypair.publicKey());
  const contract = new Contract(params.guardId);

  const tx = new TransactionBuilder(account, {
    fee: "10000",
    networkPassphrase: Networks.TESTNET,
  })
    .addOperation(
      contract.call(
        "submit_depth_snapshot",
        new Address(keypair.publicKey()).toScVal(),
        new Address(params.tokenId).toScVal(),
        nativeToScVal(params.depth.bidDepthQuote, { type: "i128" }),
        nativeToScVal(params.depth.askDepthQuote, { type: "i128" }),
        nativeToScVal(params.depth.spotPrice1e14, { type: "i128" }),
        nativeToScVal(params.depth.spreadBps, { type: "u32" }),
        nativeToScVal(observedTs, { type: "u64" }),
      ),
    )
    .setTimeout(30)
    .build();

  const prepared = await server.prepareTransaction(tx);
  prepared.sign(keypair);

  const sent = await server.sendTransaction(prepared);
  if (sent.status === "ERROR") {
    throw new Error(`sendTransaction rejected: ${JSON.stringify(sent.errorResult ?? sent)}`);
  }

  for (let i = 0; i < 20; i += 1) {
    const res = await server.getTransaction(sent.hash);
    if (res.status === "SUCCESS") {
      return { txHash: sent.hash, ledger: res.ledger, observedTs };
    }
    if (res.status === "FAILED") {
      throw new Error(`Transaction ${sent.hash} failed onchain`);
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
  throw new Error(`Timed out waiting for transaction ${sent.hash}`);
}
