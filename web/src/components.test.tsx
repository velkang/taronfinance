import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { SafetySummary } from "./components/SafetySummary";
import { Panel1Baseline } from "./components/Panel1Baseline";
import { Panel3LiveDepth } from "./components/Panel3LiveDepth";
import { Panel4SyntheticSpike } from "./components/Panel4SyntheticSpike";
import { FooterCaveats } from "./components/FooterCaveats";
import { NetworkGuardBanner } from "./components/NetworkGuardBanner";
import { mockBook, mockStatus } from "./testFixtures";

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
      <Panel4SyntheticSpike status={mockStatus} scenarios={null} />,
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
