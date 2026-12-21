import {
  Address,
  Contract,
  Keypair,
  Networks,
  TransactionBuilder,
  nativeToScVal,
  rpc,
} from "@stellar/stellar-sdk";
import { computeOrderBookDepth, type HorizonOrderBook } from "../../watcher-cli/src/orderbook";
import { getLedgerClock } from "./rpc";
import { DEPLOYMENT, HORIZON_TESTNET_URL, XLM_USDC_ORDERBOOK_PATH } from "./scenarios";

export interface CronEnv {
  KEEPER_1_SECRET?: string;
  KEEPER_2_SECRET?: string;
  TARON_SIGNING_PATH?: string;
  TARON_RPC_URL?: string;
  TARON_HORIZON_URL?: string;
}

export interface CronTickResult {
  mode: "submitted" | "skipped_no_secret" | "manual_cli_fallback" | "error";
  ledgerSeq?: number;
  closeTime?: string;
  spreadBps?: number;
  bidDepthQuote?: string;
  txHashes?: string[];
  reason?: string;
}

async function submitSingleKeeper(
  rpcUrl: string,
  guardId: string,
  tokenId: string,
  secret: string,
  bidDepthQuote: bigint,
  askDepthQuote: bigint,
  spotPrice1e14: bigint,
  spreadBps: number,
  observedTs: bigint,
): Promise<string> {
  const kp = Keypair.fromSecret(secret);
  const server = new rpc.Server(rpcUrl);
  const account = await server.getAccount(kp.publicKey());
  const contract = new Contract(guardId);

  const tx = new TransactionBuilder(account, {
    fee: "10000",
    networkPassphrase: Networks.TESTNET,
  })
    .addOperation(
      contract.call(
        "submit_depth_snapshot",
        new Address(kp.publicKey()).toScVal(),
        new Address(tokenId).toScVal(),
        nativeToScVal(bidDepthQuote, { type: "i128" }),
        nativeToScVal(askDepthQuote, { type: "i128" }),
        nativeToScVal(spotPrice1e14, { type: "i128" }),
        nativeToScVal(spreadBps, { type: "u32" }),
        nativeToScVal(observedTs, { type: "u64" }),
      ),
    )
    .setTimeout(30)
    .build();

  const prepared = await server.prepareTransaction(tx);
  prepared.sign(kp);
  const sent = await server.sendTransaction(prepared);
  if (sent.status === "ERROR") {
    throw new Error(`sendTransaction rejected for keeper ${kp.publicKey().slice(0, 8)}…`);
  }
  return sent.hash;
}

/**
 * Scheduled Cloudflare Worker handler (every 2 minutes).
 * Uses RPC `getLatestLedger.result.closeTime` (never `Date.now()`).
 * Never logs secret keys.
 */
export async function runCronTick(
  env: CronEnv,
  fetchImpl: typeof fetch = fetch,
): Promise<CronTickResult> {
  const rpcUrl = env.TARON_RPC_URL ?? DEPLOYMENT.rpcUrl;
  const horizonUrl = (env.TARON_HORIZON_URL ?? HORIZON_TESTNET_URL).replace(/\/+$/, "");

  try {
    const [clock, bookRes] = await Promise.all([
      getLedgerClock(rpcUrl, fetchImpl),
      fetchImpl(`${horizonUrl}${XLM_USDC_ORDERBOOK_PATH}`, {
        headers: { Accept: "application/json" },
      }),
    ]);

    if (!bookRes.ok) {
      throw new Error(`Horizon HTTP ${bookRes.status}`);
    }
    const book = (await bookRes.json()) as HorizonOrderBook;
    const depth = computeOrderBookDepth(book, { bandBps: 200, minOrderQuote: 1_000_000n });

    if (env.TARON_SIGNING_PATH === "C") {
      return {
        mode: "manual_cli_fallback",
        ledgerSeq: clock.sequence,
        closeTime: clock.closeTime.toString(),
        spreadBps: depth.spreadBps,
        bidDepthQuote: depth.bidDepthQuote.toString(),
        reason: "Cron signing disabled (Path C fallback); use watcher-cli --submit.",
      };
    }

    const secrets = [env.KEEPER_1_SECRET, env.KEEPER_2_SECRET].filter(
      (s): s is string => Boolean(s && s.trim().length > 0),
    );
    if (secrets.length === 0) {
      return {
        mode: "skipped_no_secret",
        ledgerSeq: clock.sequence,
        closeTime: clock.closeTime.toString(),
        spreadBps: depth.spreadBps,
        bidDepthQuote: depth.bidDepthQuote.toString(),
        reason: "KEEPER_1_SECRET not configured; skipping onchain snapshot submission.",
      };
    }

    if (!depth.valid || depth.spotPrice1e14 <= 0n) {
      return {
        mode: "skipped_no_secret",
        ledgerSeq: clock.sequence,
        closeTime: clock.closeTime.toString(),
        spreadBps: depth.spreadBps,
        bidDepthQuote: "0",
        reason: "Order book empty or invalid; refusing to submit non-positive spot.",
      };
    }

    const txHashes: string[] = [];
    for (const secret of secrets) {
      const hash = await submitSingleKeeper(
        rpcUrl,
        DEPLOYMENT.contracts.taronGuard,
        DEPLOYMENT.contracts.nativeXlmSac,
        secret,
        depth.bidDepthQuote,
        depth.askDepthQuote,
        depth.spotPrice1e14,
        depth.spreadBps,
        clock.closeTime,
      );
      txHashes.push(hash);
    }

    return {
      mode: "submitted",
      ledgerSeq: clock.sequence,
      closeTime: clock.closeTime.toString(),
      spreadBps: depth.spreadBps,
      bidDepthQuote: depth.bidDepthQuote.toString(),
      txHashes,
    };
  } catch (err) {
    return {
      mode: "error",
      reason: err instanceof Error ? err.message : String(err),
    };
  }
}
