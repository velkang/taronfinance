import testnetDeployment from "../../deployments/testnet.json";
import p0Hashes from "../../evidence/p0_tx_hashes.json";

export const DEPLOYMENT = testnetDeployment;
export const EXPLORER_TX_BASE = "https://stellar.expert/explorer/testnet/tx";
export const EXPLORER_CONTRACT_BASE = "https://stellar.expert/explorer/testnet/contract";
export const HORIZON_TESTNET_URL = "https://horizon-testnet.stellar.org";
export const CIRCLE_TESTNET_USDC_ISSUER =
  "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";
export const XLM_USDC_ORDERBOOK_PATH =
  `/order_book?selling_asset_type=native&buying_asset_type=credit_alphanum4` +
  `&buying_asset_code=USDC&buying_asset_issuer=${CIRCLE_TESTNET_USDC_ISSUER}&limit=200`;

function txLink(label: string, hash: string) {
  return { label, hash, url: `${EXPLORER_TX_BASE}/${hash}` };
}

export function buildScenariosManifest() {
  const s = p0Hashes.scenarios;
  return {
    network: DEPLOYMENT.network,
    explorerBase: EXPLORER_TX_BASE,
    p0Headline: "~$10.12M–$11.09M (R-XLM-001 YieldBlox + R-XLM-013 Ultra/Aquarius)",
    excludedIncidents: ["R-XLM-012 (CometDEX $717.5K) — excluded from P0"],
    scenarios: [
      {
        id: "scenario-1",
        title: "Gate 1 Baseline — Circle Testnet USDC SAC",
        synthetic: false,
        status: "PASS (6/6 #8)",
        summary:
          "Live 6-probe negative-amount check (transfer, transfer_from, approve × -1, i128::MIN) against Circle testnet USDC SAC returns exact ContractError #8 with Executable::StellarAsset.",
        txHashes: [txLink("Circle USDC SAC 6-probe attest", s.scenario1_circleUsdcSacPass)],
      },
      {
        id: "scenario-2",
        title: "Upgrade Lockout & Auth-Order Trap (yUSDC + auth_first)",
        synthetic: false,
        status: "FAIL-CLOSED VERIFIED (#5 → #8 → #4, #14)",
        summary:
          "yusdc_bad persists passed=false (Ok(att)) and reverts #5; patched upgrade passes #8; 1-line v2 upgrade immediately invalidates with #4 WasmHashMismatch; auth_first_fixture persists AuthBeforeAmountOrHostError and reverts #14 ProbeInconclusive.",
        errorCode: "#5 / #4 / #14",
        txHashes: [
          txLink("yusdc_bad failed attestation (persisted)", s.scenario2a_yusdcBadFailPersisted),
          txLink("Upgrade yusdc -> patched", s.scenario2b_upgradeYusdcPatched),
          txLink("yusdc_patched 6/6 pass (#8)", s.scenario2b_probeYusdcPatchedPass),
          txLink("Upgrade yusdc -> v2 (invalidates #4)", s.scenario2c_upgradeYusdcV2),
          txLink("auth_first_fixture inconclusive (#14)", s.scenario2d_probeAuthFirstInconclusive),
          txLink("Re-attest yusdc_v2 (#8)", s.scenario2_reattestYusdcV2Pass),
        ],
      },
      {
        id: "scenario-3",
        title: "Live Market Depth — XLM/USDC SDEX + Reflector XLM",
        synthetic: false,
        status: "LIVE (off-chain keeper snapshot)",
        summary:
          "Pairs native XLM SAC Gate 1 baseline with live Reflector CEX/DEX XLM (1e14) and integer ±2% Horizon /order_book depth (bids=counter, asks=base×price). Wide testnet spreads legitimately report $0.00 depth.",
        txHashes: [txLink("Native XLM SAC 6-probe attest", s.scenario3_nativeXlmSacPass)],
      },
      {
        id: "scenario-4",
        title: "Synthetic Replay — R-XLM-001 (USTRY/USDC) 100× Spike & Stale Keeper",
        synthetic: true,
        status: "SYNTHETIC REPLAY (#10 / #11 / #9)",
        summary:
          "2-of-3 keeper quorum on yusdc_fixture using MIN bid depth and median spot against Reflector. Demonstrates healthy borrow approval, conservative spoof defense, and fail-closed revert #9 when snapshots expire.",
        errorCode: "#9 / #10 / #11",
        txHashes: [
          txLink("Keeper 1 snapshot", s.scenario4_keeper1Snapshot),
          txLink("Keeper 2 snapshot", s.scenario4_keeper2Snapshot),
          txLink("DemoLender funded 500 XLM", p0Hashes.initAndRegister.fundDemoLender500Xlm),
        ],
      },
    ],
  };
}
