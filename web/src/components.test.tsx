import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { SafetySummary } from "./components/SafetySummary";
import { Panel1Baseline } from "./components/Panel1Baseline";
import { Panel4SyntheticSpike } from "./components/Panel4SyntheticSpike";
import { KnownLimits } from "./components/KnownLimits";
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

  it("renders verbatim address.rs:334-354 caveat in Panel 1 and the known limits", () => {
    const p1 = renderToStaticMarkup(<Panel1Baseline status={mockStatus} scenarios={null} />);
    const limits = renderToStaticMarkup(<KnownLimits />);
    expect(p1).toContain("address.rs:334-354");
    expect(p1).toContain("StellarAsset");
    expect(limits).toContain("address.rs:334-354");
    expect(limits).toContain("does NOT guarantee prior storage written before an upgrade");
    expect(limits).toContain("Single-org demo keepers in P0");
  });

  it("renders the required synthetic replay badge in Panel 4", () => {
    const p4 = renderToStaticMarkup(
      <Panel4SyntheticSpike status={mockStatus} scenarios={null} />,
    );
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
          reason: "Wrong network — switch your wallet to Stellar Testnet",
        }}
        onRecheck={() => {}}
      />,
    );
    expect(html).toContain("Wrong network — switch your wallet to Stellar Testnet");
    expect(html).toContain("network-mismatch-banner");
  });
});
