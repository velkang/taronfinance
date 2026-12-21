import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { SafetySummary } from "./components/SafetySummary";
import { Panel1Baseline } from "./components/Panel1Baseline";
import { Panel3LiveDepth } from "./components/Panel3LiveDepth";
import { Panel4SyntheticSpike } from "./components/Panel4SyntheticSpike";
import { FooterCaveats } from "./components/FooterCaveats";
import { NetworkGuardBanner } from "./components/NetworkGuardBanner";
import type { OrderBookResponse, StatusResponse } from "./api";

const mockStatus: StatusResponse = {
  network: "testnet",
  rpcUrl: "https://soroban-testnet.stellar.org",
  ledgerSeq: 6333689,
  closeTime: "1797692100",
  fetchedAt: "2026-12-19T14:54:00Z",
  cronStatus: "awaiting_secret",
  contracts: {
    taronGuard: "CCDKX5SMGN347IMAH3AZJ3GNWKRDGPM72XS462HE5ZK62SBCXE4RNXHS",
    demoLender: "CBHGAHEES4SEMFHGNAWPY4UYGCQ552DVOROMOEJ7K2M5HNXZ2UBSDDYB",
    yusdcFixture: "CAVJIJZOZ6BKFXUS5D6KZ4L26VG7DQFAR3ZLSZ4NUWKPKPO6WLOOY3RQ",
    authFirstFixture: "CDCKX7BSNQRZTEOBTLLFXK3S3DSSJYK5PTG7DGF5JZB2XY4YTOYEVLMC",
    mockPool: "CAE3BC4LDR7VABQAGDXWK23AOLALSTGZQAGEIQTHQ3CZB5LCNHU4DOLR",
    circleUsdcSac: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
    nativeXlmSac: "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC",
    reflectorCexDex: "CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63",
  },
  wasmHashes: {
    yusdcBad: "f89721349a06c9c055c776dfad6bd18d292156341e21952107cff18fd45500b4",
    yusdcPatched: "676de87abed5db988a6d52f3c5e89968b7aeb342a2bc1cff43c91359028e88ae",
    yusdcV2: "b987f769221871bfea393a4b95e8cb8d615ca139de322873e84150c3ef7e76bc",
  },
  globalConfig: {
    admin: "GDQS7AWVREHLYYQIFCVKR7C37DW7EHOCB3EWNQXC5XLWSAETOKPOEHXG",
    pendingAdmin: null,
    paused: false,
    quorumK: 2,
    keepers: ["GKEEP1", "GKEEP2", "GKEEP3"],
    maxFutureSkewS: "15",
  },
  reflector: {
    xlm: { price: "11941500000000", timestamp: "1797692090" },
    usdc: { price: "99990400000000", timestamp: "1797692090" },
  },
  assets: [
    {
      key: "circleUsdc",
      label: "Circle Testnet USDC SAC",
      token: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
      assertAttestedOk: true,
      attestation: {
        executableKind: "StellarAsset",
        wasmHashHex: null,
        passed: true,
        overallStatus: "Passed",
        attestedTs: "1797690845",
        checks: [
          { fnName: "transfer", testAmount: "-1", status: "Passed", observedErrCode: 8 },
        ],
      },
      snapshots: [],
    },
    {
      key: "authFirstFixture",
      label: "Auth-First Fixture",
      token: "CDCKX7BSNQRZTEOBTLLFXK3S3DSSJYK5PTG7DGF5JZB2XY4YTOYEVLMC",
      assertAttestedOk: false,
      assertAttestedErrorCode: 14,
      assertAttestedErrorName: "ProbeInconclusive",
      attestation: null,
      snapshots: [],
    },
  ],
  explorerBase: "https://stellar.expert/explorer/testnet/tx",
};

const mockBook: OrderBookResponse = {
  fetchedAt: "2026-12-19T14:54:00Z",
  valid: true,
  crossed: false,
  bandBps: 200,
  spreadBps: 952,
  bestBid1e14: "10800000000000",
  bestAsk1e14: "11880000000000",
  mid1e14: "11340000000000",
  bidDepthQuote: "0",
  askDepthQuote: "0",
  filteredDustLevels: 1,
  includedBidLevels: 0,
  includedAskLevels: 0,
  bids: [],
  asks: [],
  off_chain_keeper_input: true,
};

describe("Dashboard honesty badges & caveats (AC-13, AC-14)", () => {
  it("renders Check Before You Deposit and Not X / Not Y without wallet", () => {
    const html = renderToStaticMarkup(
      <SafetySummary
        status={mockStatus}
        orderbook={mockBook}
        viewMode="user"
        onChangeView={() => {}}
      />,
    );
    expect(html).toContain("Check Before You Deposit");
    expect(html).toContain("~$10.12M–$11.09M");
    expect(html).toContain("R-XLM-012");
    expect(html).toContain("952 bps");
  });

  it("renders verbatim address.rs:334-354 caveat in Panel 1 and Footer", () => {
    const p1 = renderToStaticMarkup(<Panel1Baseline status={mockStatus} scenarios={null} />);
    const ft = renderToStaticMarkup(<FooterCaveats status={mockStatus} />);
    expect(p1).toContain("address.rs:334-354");
    expect(p1).toContain("StellarAsset");
    expect(ft).toContain("does NOT guarantee prior storage written before an upgrade");
    expect(ft).toContain("Single-org demo keepers in P0");
  });

  it("renders required off-chain & synthetic replay badges in Panels 3 and 4", () => {
    const p3 = renderToStaticMarkup(<Panel3LiveDepth status={mockStatus} orderbook={mockBook} />);
    const p4 = renderToStaticMarkup(
      <Panel4SyntheticSpike
        status={mockStatus}
        scenarios={null}
        walletAddress={null}
        networkCheck={null}
      />,
    );
    expect(p3).toContain("Off-chain keeper snapshot (not trustless SDEX read)");
    expect(p4).toContain("SYNTHETIC REPLAY of R-XLM-001 (USTRY/USDC) scaled to testnet");
    expect(p4).toContain("Single-org demo keepers in P0");
  });

  it("renders blocking red network mismatch banner when wallet is on Mainnet", () => {
    const html = renderToStaticMarkup(
      <NetworkGuardBanner
        networkCheck={{
          ok: false,
          mismatch: true,
          networkPassphrase: "Public Global Stellar Network ; September 2015",
          reason: "Wrong network — switch Freighter to Stellar Testnet",
        }}
        onRecheck={() => {}}
      />,
    );
    expect(html).toContain("Wrong network — switch Freighter to Stellar Testnet");
    expect(html).toContain("network-mismatch-banner");
  });
});
