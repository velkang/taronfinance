import { Address, nativeToScVal } from "@stellar/stellar-sdk";
import { computeOrderBookDepth, type HorizonOrderBook } from "../../watcher-cli/src/orderbook";
import { runCronTick, type CronEnv } from "./cron";
import { buildMainnetPreview } from "./mainnet";
import {
  TARON_ERROR_NAMES,
  getLedgerClock,
  readAssetConfig,
  readAttestation,
  readGlobalConfig,
  readReflectorPrice,
  readSnapshots,
  simulateCall,
} from "./rpc";
import {
  DEPLOYMENT,
  EXPLORER_TX_BASE,
  HORIZON_TESTNET_URL,
  XLM_USDC_ORDERBOOK_PATH,
  buildScenariosManifest,
} from "./scenarios";

export interface WorkerEnv extends CronEnv {
  ASSETS?: Fetcher;
  TARON_NETWORK?: string;
}

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

function jsonResponse(body: unknown, status = 200, maxAgeS = 12): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": `public, max-age=${maxAgeS}`,
      ...CORS_HEADERS,
    },
  });
}

async function handleStatus(env: WorkerEnv, fetchImpl: typeof fetch): Promise<Response> {
  const rpcUrl = env.TARON_RPC_URL ?? DEPLOYMENT.rpcUrl;
  const src = DEPLOYMENT.accounts.borrower;
  const g = DEPLOYMENT.contracts.taronGuard;

  const [clock, globalCfg, xlmPrice, usdcPrice] = await Promise.all([
    getLedgerClock(rpcUrl, fetchImpl),
    readGlobalConfig(rpcUrl, src, g, fetchImpl),
    readReflectorPrice(rpcUrl, src, DEPLOYMENT.contracts.reflectorCexDex, "XLM", fetchImpl),
    readReflectorPrice(rpcUrl, src, DEPLOYMENT.contracts.reflectorCexDex, "USDC", fetchImpl),
  ]);

  const trackedAssets = [
    { key: "circleUsdc", label: "Circle Testnet USDC SAC", token: DEPLOYMENT.contracts.circleUsdcSac },
    { key: "yusdcFixture", label: "yUSDC Fixture (v2)", token: DEPLOYMENT.contracts.yusdcFixture },
    { key: "authFirstFixture", label: "Auth-First Fixture", token: DEPLOYMENT.contracts.authFirstFixture },
    { key: "nativeXlm", label: "Native XLM SAC", token: DEPLOYMENT.contracts.nativeXlmSac },
  ];

  const assets = await Promise.all(
    trackedAssets.map(async (item) => {
      const [attestation, assertSim, cfg, snapshots] = await Promise.all([
        readAttestation(rpcUrl, src, g, item.token, fetchImpl),
        simulateCall(rpcUrl, src, g, "assert_attested", [new Address(item.token).toScVal()], fetchImpl),
        readAssetConfig(rpcUrl, src, g, item.token, fetchImpl),
        readSnapshots(rpcUrl, src, g, item.token, clock.closeTime, fetchImpl),
      ]);

      let checkBorrowOk: boolean | undefined;
      let checkBorrowErrorCode: number | undefined;
      let checkBorrowErrorName: string | undefined;

      if (item.key === "yusdcFixture" || item.key === "nativeXlm") {
        const debtAmt = item.key === "yusdcFixture" ? 5_000_000_000n : 1_000_000n;
        const cb = await simulateCall(
          rpcUrl,
          src,
          g,
          "check_borrow",
          [
            new Address(src).toScVal(),
            new Address(item.token).toScVal(),
            nativeToScVal(10_000_000_000n, { type: "i128" }),
            nativeToScVal(debtAmt, { type: "i128" }),
          ],
          fetchImpl,
        );
        checkBorrowOk = cb.ok;
        checkBorrowErrorCode = cb.errorCode;
        checkBorrowErrorName = cb.errorCode ? TARON_ERROR_NAMES[cb.errorCode] : undefined;
      }

      return {
        ...item,
        attestation,
        assertAttestedOk: assertSim.ok,
        assertAttestedErrorCode: assertSim.errorCode,
        assertAttestedErrorName: assertSim.errorCode ? TARON_ERROR_NAMES[assertSim.errorCode] : undefined,
        snapshots,
        checkBorrowOk,
        checkBorrowErrorCode,
        checkBorrowErrorName,
        maxSnapshotAgeS: cfg?.maxSnapshotAgeS,
        minSdexDepthQuote: cfg?.minSdexDepthQuote,
      };
    }),
  );

  const cronStatus =
    env.TARON_SIGNING_PATH === "C"
      ? "manual_cli_fallback"
      : env.KEEPER_1_SECRET
        ? "active"
        : "awaiting_secret";

  return jsonResponse({
    network: DEPLOYMENT.network,
    rpcUrl,
    ledgerSeq: clock.sequence,
    closeTime: clock.closeTime.toString(),
    fetchedAt: new Date().toISOString(),
    cronStatus,
    contracts: DEPLOYMENT.contracts,
    wasmHashes: DEPLOYMENT.wasmHashes,
    globalConfig: globalCfg,
    reflector: {
      xlm: xlmPrice,
      usdc: usdcPrice,
    },
    assets,
    explorerBase: EXPLORER_TX_BASE,
  });
}

async function handleOrderBook(env: WorkerEnv, fetchImpl: typeof fetch): Promise<Response> {
  const horizonUrl = (env.TARON_HORIZON_URL ?? HORIZON_TESTNET_URL).replace(/\/+$/, "");
  const res = await fetchImpl(`${horizonUrl}${XLM_USDC_ORDERBOOK_PATH}`, {
    headers: { Accept: "application/json" },
  });
  if (!res.ok) {
    return jsonResponse({ error: `Horizon /order_book HTTP ${res.status}` }, 502, 0);
  }
  const book = (await res.json()) as HorizonOrderBook;
  const depth = computeOrderBookDepth(book, { bandBps: 200, minOrderQuote: 1_000_000n });

  return jsonResponse({
    fetchedAt: new Date().toISOString(),
    valid: depth.valid,
    crossed: depth.crossed,
    bandBps: depth.bandBps,
    spreadBps: depth.spreadBps,
    bestBid1e14: depth.bestBid1e14.toString(),
    bestAsk1e14: depth.bestAsk1e14.toString(),
    mid1e14: depth.spotPrice1e14.toString(),
    bidDepthQuote: depth.bidDepthQuote.toString(),
    askDepthQuote: depth.askDepthQuote.toString(),
    filteredDustLevels: depth.filteredDustLevels,
    includedBidLevels: depth.includedBidLevels,
    includedAskLevels: depth.includedAskLevels,
    bids: (book.bids ?? []).slice(0, 20).map((b) => ({ price: b.price, amount: b.amount })),
    asks: (book.asks ?? []).slice(0, 20).map((a) => ({ price: a.price, amount: a.amount })),
    off_chain_keeper_input: true,
  });
}

async function handleMainnet(fetchImpl: typeof fetch): Promise<Response> {
  try {
    const preview = await buildMainnetPreview(fetchImpl);
    const complete = preview.tokens.every((t) => t.verdict !== "unavailable");
    return jsonResponse(preview, 200, complete ? 60 : 10);
  } catch (error) {
    console.error("mainnet_preview_failed", error instanceof Error ? error.message : String(error));
    return jsonResponse({ error: "Mainnet data is unavailable right now." }, 502, 0);
  }
}

export async function handleApiRequest(
  request: Request,
  env: WorkerEnv,
  fetchImpl: typeof fetch = fetch,
): Promise<Response | null> {
  const url = new URL(request.url);
  if (!url.pathname.startsWith("/api/")) return null;

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (request.method !== "GET") {
    return jsonResponse({ error: "Method not allowed" }, 405, 0);
  }

  try {
    if (url.pathname === "/api/status") {
      return await handleStatus(env, fetchImpl);
    }
    if (url.pathname === "/api/orderbook") {
      return await handleOrderBook(env, fetchImpl);
    }
    if (url.pathname === "/api/mainnet") {
      return await handleMainnet(fetchImpl);
    }
    if (url.pathname === "/api/scenarios") {
      return jsonResponse(buildScenariosManifest(), 200, 60);
    }
    return jsonResponse({ error: "Not found" }, 404, 0);
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : String(err) },
      502,
      0,
    );
  }
}

export default {
  async fetch(request: Request, env: WorkerEnv, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      // No route reads query parameters, so ignore them: "?x=1" must not bypass the cache.
      const cacheKey = new Request(`${url.origin}${url.pathname}`, { method: "GET" });
      const cache = typeof caches !== "undefined" ? caches.default : null;
      if (cache && request.method === "GET") {
        const hit = await cache.match(cacheKey);
        if (hit) return hit;
      }
      const res = await handleApiRequest(request, env);
      if (res && cache && request.method === "GET" && res.status === 200) {
        ctx.waitUntil(cache.put(cacheKey, res.clone()));
      }
      if (res) return res;
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response("TaronFi Worker API online. Static assets not attached.", { status: 200 });
  },

  async scheduled(_controller: ScheduledController, env: WorkerEnv, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(
      runCronTick(env).then((result) => {
        console.log("taronfi_cron_tick", JSON.stringify(result));
      }),
    );
  },
} satisfies ExportedHandler<WorkerEnv>;
