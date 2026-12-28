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
import { getLedgerClock, readReflectorPrice } from "./rpc";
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

export interface SnapshotUpdate {
  label: "xlm" | "yusdc-demo";
  token: string;
  bidDepthQuote: bigint;
  askDepthQuote: bigint;
  spotPrice1e14: bigint;
  spreadBps: number;
  observedTs: bigint;
}

export type SubmitSnapshot = (rpcUrl: string, secret: string, update: SnapshotUpdate) => Promise<string>;

/** SYNTHETIC: a fixed $60,000 of buyers, so visitors can try a loan with the yUSDC demo token. */
const DEMO_DEPTH_QUOTE = 600_000_000_000n;
const DEMO_SPREAD_BPS = 40;
/** At most 4 transactions x (3 + 8) requests, which stays under the 50 allowed per run. */
const CONFIRM_ATTEMPTS = 8;
const CONFIRM_INTERVAL_MS = 1_500;

/** Sends one snapshot and waits for it, because an account can only have one pending transaction. */
const submitAndConfirm: SubmitSnapshot = async (rpcUrl, secret, update) => {
  const kp = Keypair.fromSecret(secret);
  const server = new rpc.Server(rpcUrl);
  const account = await server.getAccount(kp.publicKey());

  const tx = new TransactionBuilder(account, {
    fee: "10000",
    networkPassphrase: Networks.TESTNET,
  })
    .addOperation(
      new Contract(DEPLOYMENT.contracts.taronGuard).call(
        "submit_depth_snapshot",
        new Address(kp.publicKey()).toScVal(),
        new Address(update.token).toScVal(),
        nativeToScVal(update.bidDepthQuote, { type: "i128" }),
        nativeToScVal(update.askDepthQuote, { type: "i128" }),
        nativeToScVal(update.spotPrice1e14, { type: "i128" }),
        nativeToScVal(update.spreadBps, { type: "u32" }),
        nativeToScVal(update.observedTs, { type: "u64" }),
      ),
    )
    .setTimeout(30)
    .build();

  const prepared = await server.prepareTransaction(tx);
  prepared.sign(kp);
  const who = `${update.label} by ${kp.publicKey().slice(0, 8)}…`;
  const sent = await server.sendTransaction(prepared);
  if (sent.status === "ERROR" || sent.status === "TRY_AGAIN_LATER") {
    throw new Error(`${who} rejected (${sent.status})`);
  }
  const final = await server.pollTransaction(sent.hash, {
    attempts: CONFIRM_ATTEMPTS,
    sleepStrategy: () => CONFIRM_INTERVAL_MS,
  });
  if (final.status !== rpc.Api.GetTransactionStatus.SUCCESS) {
    throw new Error(`${who} not confirmed (${final.status})`);
  }
  return sent.hash;
};

async function demoUpdate(rpcUrl: string, observedTs: bigint, fetchImpl: typeof fetch): Promise<SnapshotUpdate | null> {
  const { reflectorCexDex, yusdcFixture } = DEPLOYMENT.contracts;
  const usdc = await readReflectorPrice(rpcUrl, DEPLOYMENT.accounts.borrower, reflectorCexDex, "USDC", fetchImpl);
  if (!usdc || BigInt(usdc.price) <= 0n) return null;
  return {
    label: "yusdc-demo",
    token: yusdcFixture,
    bidDepthQuote: DEMO_DEPTH_QUOTE,
    askDepthQuote: DEMO_DEPTH_QUOTE,
    spotPrice1e14: BigInt(usdc.price),
    spreadBps: DEMO_SPREAD_BPS,
    observedTs,
  };
}

/** Sends each token's reports in turn. One failure never stops the others. */
async function submitAll(rpcUrl: string, secrets: string[], updates: SnapshotUpdate[], submit: SubmitSnapshot) {
  let txHashes: string[] = [];
  let errors: string[] = [];
  for (const update of updates) {
    const results = await Promise.allSettled(secrets.map((secret) => submit(rpcUrl, secret, update)));
    txHashes = [...txHashes, ...results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []))];
    errors = [
      ...errors,
      ...results.flatMap((r) => (r.status === "rejected" ? [r.reason instanceof Error ? r.reason.message : String(r.reason)] : [])),
    ];
  }
  return { txHashes, errors };
}

/**
 * Scheduled Cloudflare Worker handler (every 2 minutes).
 * Uses RPC `getLatestLedger.result.closeTime` (never `Date.now()`).
 * Never logs secret keys.
 */
export async function runCronTick(
  env: CronEnv,
  fetchImpl: typeof fetch = fetch,
  submit: SubmitSnapshot = submitAndConfirm,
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

    const xlm: SnapshotUpdate | null =
      depth.valid && depth.spotPrice1e14 > 0n
        ? {
            label: "xlm",
            token: DEPLOYMENT.contracts.nativeXlmSac,
            bidDepthQuote: depth.bidDepthQuote,
            askDepthQuote: depth.askDepthQuote,
            spotPrice1e14: depth.spotPrice1e14,
            spreadBps: depth.spreadBps,
            observedTs: clock.closeTime,
          }
        : null;
    const demo = await demoUpdate(rpcUrl, clock.closeTime, fetchImpl);
    const updates = [xlm, demo].filter((u): u is SnapshotUpdate => u !== null);
    const { txHashes, errors } = await submitAll(rpcUrl, secrets, updates, submit);
    const notes = [...(xlm ? [] : ["XLM order book empty or invalid"]), ...(demo ? [] : ["no USDC price"]), ...errors];

    return {
      mode: txHashes.length > 0 ? "submitted" : "error",
      ledgerSeq: clock.sequence,
      closeTime: clock.closeTime.toString(),
      spreadBps: depth.spreadBps,
      bidDepthQuote: depth.bidDepthQuote.toString(),
      txHashes,
      ...(notes.length > 0 ? { reason: notes.join("; ") } : {}),
    };
  } catch (err) {
    return {
      mode: "error",
      reason: err instanceof Error ? err.message : String(err),
    };
  }
}
