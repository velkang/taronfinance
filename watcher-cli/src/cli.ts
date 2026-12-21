import { writeFileSync, mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { loadConfig } from "./config.js";
import { fetchXlmUsdcOrderBook } from "./horizon.js";
import { computeOrderBookDepth, formatFixed } from "./orderbook.js";
import {
  TARON_ERROR_NAMES,
  getLedgerClock,
  readAttestation,
  readGlobalConfig,
  readReflectorPrice,
  readSnapshots,
  simulateAssertAttested,
  simulateCheckBorrow,
} from "./stellar.js";
import { submitDepthSnapshot } from "./submit.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const LAST_RUN_PATH = resolve(__dirname, "../../evidence/last_run.json");

function jsonBigInt(_key: string, value: unknown): unknown {
  return typeof value === "bigint" ? value.toString() : value;
}

function fmtUsd1e14(val: bigint): string {
  return `$${formatFixed(val, 14).slice(0, 8)}`;
}

async function runDemo() {
  const startMs = Date.now();
  const cfg = loadConfig();
  const src = cfg.accounts.borrower;
  const g = cfg.contracts.taronGuard;

  console.log("=== Taron Finance (TaronFi) — Live Testnet Judge Demo (<60s, read-only) ===");
  console.log(`Guard:      ${g}`);
  console.log(`DemoLender: ${cfg.contracts.demoLender}`);

  const [clock, globalCfg, book, xlmPrice, usdcPrice] = await Promise.all([
    getLedgerClock(cfg.rpcUrl),
    readGlobalConfig(cfg.rpcUrl, src, g),
    fetchXlmUsdcOrderBook({ horizonUrl: cfg.horizonUrl }),
    readReflectorPrice(cfg.rpcUrl, src, cfg.contracts.reflectorCexDex, "XLM"),
    readReflectorPrice(cfg.rpcUrl, src, cfg.contracts.reflectorCexDex, "USDC"),
  ]);

  const depth = computeOrderBookDepth(book, { bandBps: 200, minOrderQuote: 1_000_000n });

  const [
    attUsdc,
    attYusdc,
    attAuthFirst,
    attXlm,
    simAuthFirst,
    snapshotsYusdc,
    simCheckYusdc,
    simCheckXlm,
  ] = await Promise.all([
    readAttestation(cfg.rpcUrl, src, g, cfg.contracts.circleUsdcSac),
    readAttestation(cfg.rpcUrl, src, g, cfg.contracts.yusdcFixture),
    readAttestation(cfg.rpcUrl, src, g, cfg.contracts.authFirstFixture),
    readAttestation(cfg.rpcUrl, src, g, cfg.contracts.nativeXlmSac),
    simulateAssertAttested(cfg.rpcUrl, src, g, cfg.contracts.authFirstFixture),
    readSnapshots(cfg.rpcUrl, src, g, cfg.contracts.yusdcFixture),
    simulateCheckBorrow(
      cfg.rpcUrl,
      src,
      g,
      cfg.accounts.borrower,
      cfg.contracts.yusdcFixture,
      10_000_000_000n,
      5_000_000_000n,
    ),
    simulateCheckBorrow(
      cfg.rpcUrl,
      src,
      g,
      cfg.accounts.borrower,
      cfg.contracts.nativeXlmSac,
      10_000_000_000n,
      1_000_000n,
    ),
  ]);

  const report = {
    generatedAt: new Date().toISOString(),
    durationMs: Date.now() - startMs,
    network: cfg.network,
    ledger: {
      sequence: clock.sequence,
      closeTime: clock.closeTime,
    },
    contracts: cfg.contracts,
    globalConfig: globalCfg,
    scenario1_circleUsdcSac: {
      token: cfg.contracts.circleUsdcSac,
      attestation: attUsdc,
    },
    scenario2_yusdcAndAuthFirst: {
      yusdcFixture: { token: cfg.contracts.yusdcFixture, attestation: attYusdc },
      authFirstFixture: {
        token: cfg.contracts.authFirstFixture,
        attestation: attAuthFirst,
        assertAttestedSim: {
          ok: simAuthFirst.ok,
          errorCode: simAuthFirst.errorCode,
          errorName: simAuthFirst.errorCode ? TARON_ERROR_NAMES[simAuthFirst.errorCode] : null,
        },
      },
    },
    scenario3_liveXlmUsdcDepth: {
      off_chain_keeper_input: true,
      nativeXlmSacAttestation: attXlm,
      reflectorXlm: xlmPrice,
      reflectorUsdc: usdcPrice,
      orderbookDepth: depth,
      checkBorrowSim: {
        ok: simCheckXlm.ok,
        errorCode: simCheckXlm.errorCode,
        errorName: simCheckXlm.errorCode ? TARON_ERROR_NAMES[simCheckXlm.errorCode] : null,
      },
    },
    scenario4_syntheticReplayState: {
      synthetic: true,
      note: "Snapshots for yusdc_fixture are synthetic testnet replays of R-XLM-001 (USTRY/USDC). Single-org demo keepers in P0; R-XLM-012 CometDEX excluded from P0.",
      snapshots: snapshotsYusdc.map((s) => ({
        ...s,
        ageSeconds: Number(clock.closeTime - s.observedTs),
      })),
      checkBorrowNowSim: {
        ok: simCheckYusdc.ok,
        errorCode: simCheckYusdc.errorCode,
        errorName: simCheckYusdc.errorCode ? TARON_ERROR_NAMES[simCheckYusdc.errorCode] : null,
        decision: simCheckYusdc.value ?? null,
      },
    },
    caveats: [
      "Address::executable() does NOT guarantee prior storage written before an upgrade (soroban-sdk v30.1.0 address.rs:334-354).",
      "Classic SDEX /order_book depth is an off-chain keeper snapshot (not a trustless onchain read).",
      "R-XLM-012 CometDEX is excluded from the P0 loss headline (~$10.12M-$11.09M).",
    ],
  };

  mkdirSync(dirname(LAST_RUN_PATH), { recursive: true });
  writeFileSync(LAST_RUN_PATH, JSON.stringify(report, jsonBigInt, 2) + "\n", "utf8");

  console.log(`\nLedger: #${clock.sequence} (closeTime=${clock.closeTime.toString()})`);
  console.log(
    `Global: paused=${globalCfg.paused}, quorum=${globalCfg.quorumK}-of-${globalCfg.keepers.length}, maxFutureSkew=${globalCfg.maxFutureSkewS.toString()}s`,
  );
  console.log(
    `\n[Scenario 1] Circle USDC SAC: ${attUsdc?.executableKind} | passed=${attUsdc?.passed} | status=${attUsdc?.overallStatus} | checks=${attUsdc?.checks.length ?? 0}/6`,
  );
  console.log(
    `[Scenario 2] yUSDC (v2):      ${attYusdc?.executableKind} | passed=${attYusdc?.passed} | hash=${attYusdc?.wasmHashHex?.slice(0, 12)}...`,
  );
  console.log(
    `[Scenario 2] auth_first:      ${attAuthFirst?.executableKind} | passed=${attAuthFirst?.passed} | status=${attAuthFirst?.overallStatus} | assert_attested=#${simAuthFirst.errorCode ?? "ok"} (${simAuthFirst.errorCode ? TARON_ERROR_NAMES[simAuthFirst.errorCode] : "ok"})`,
  );
  console.log(
    `[Scenario 3] Native XLM SAC:  ${attXlm?.executableKind} | passed=${attXlm?.passed} | Reflector XLM=${xlmPrice ? fmtUsd1e14(xlmPrice.price) : "missing"} | USDC=${usdcPrice ? fmtUsd1e14(usdcPrice.price) : "missing"}`,
  );
  console.log(
    `[Scenario 3] Horizon ±2% SDEX (off-chain keeper input): spread=${depth.spreadBps} bps | mid=${fmtUsd1e14(depth.spotPrice1e14)} | bidDepth=$${formatFixed(depth.bidDepthQuote, 7)} | askDepth=$${formatFixed(depth.askDepthQuote, 7)} | dustFiltered=${depth.filteredDustLevels}`,
  );
  console.log(
    `[Scenario 4] yUSDC (synthetic R-XLM-001 replay): snapshots=${snapshotsYusdc.length} | check_borrow=${simCheckYusdc.ok ? "APPROVED" : `REVERT #${simCheckYusdc.errorCode} (${simCheckYusdc.errorCode ? TARON_ERROR_NAMES[simCheckYusdc.errorCode] : "unknown"})`}`,
  );
  console.log(
    `\nWrote ${LAST_RUN_PATH} in ${report.durationMs} ms (zero Rust compile, zero wallet keys).`,
  );
}

async function runStatus() {
  const cfg = loadConfig();
  const [clock, globalCfg] = await Promise.all([
    getLedgerClock(cfg.rpcUrl),
    readGlobalConfig(cfg.rpcUrl, cfg.accounts.borrower, cfg.contracts.taronGuard),
  ]);
  console.log(JSON.stringify({ clock, globalCfg }, jsonBigInt, 2));
}

async function runSnapshot(submit: boolean) {
  const cfg = loadConfig();
  const [clock, book] = await Promise.all([
    getLedgerClock(cfg.rpcUrl),
    fetchXlmUsdcOrderBook({ horizonUrl: cfg.horizonUrl }),
  ]);
  const depth = computeOrderBookDepth(book, { bandBps: 200, minOrderQuote: 1_000_000n });
  console.log(
    JSON.stringify({ clock, depth, mode: submit ? "submit" : "dry-run" }, jsonBigInt, 2),
  );
  if (!submit) return;

  const secret = process.env.KEEPER_SECRET;
  if (!secret) {
    throw new Error("KEEPER_SECRET env var is required when passing --submit");
  }
  const tokenId = process.env.TARON_SNAPSHOT_TOKEN ?? cfg.contracts.nativeXlmSac;
  const res = await submitDepthSnapshot({
    rpcUrl: cfg.rpcUrl,
    guardId: cfg.contracts.taronGuard,
    tokenId,
    keeperSecret: secret,
    depth,
    observedTs: clock.closeTime,
  });
  console.log(JSON.stringify({ submitted: res }, jsonBigInt, 2));
}

const cmd = process.argv[2] ?? "demo";
const flags = new Set(process.argv.slice(3));

(async () => {
  if (cmd === "demo") {
    await runDemo();
  } else if (cmd === "status") {
    await runStatus();
  } else if (cmd === "snapshot") {
    await runSnapshot(flags.has("--submit"));
  } else {
    console.error(`Usage: cli.ts <demo|status|snapshot [--submit]>`);
    process.exit(1);
  }
})().catch((err) => {
  console.error("ERROR:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});
