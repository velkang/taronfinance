import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { toUnits } from "./borrowActions";
import { signingBlockReason } from "./components/BorrowWidget";
import { CuratorReference } from "./components/CuratorReference";
import { D8Overview } from "./components/D8Overview";
import { formatAge, KeeperSnapshotTable, minFreshBid } from "./components/KeeperSnapshotTable";
import { Panel2UpgradeLock } from "./components/Panel2UpgradeLock";
import { SafetySummary } from "./components/SafetySummary";
import { TopBar } from "./components/TopBar";
import { Stamp } from "./components/ui";
import { mockBook, mockStatus } from "./testFixtures";
import { renderPage } from "./pages";
import type { DepthSnapshotView } from "./api";
import type { LiveData } from "./useLiveData";
import type { WalletState } from "./useWallet";

const TESTNET = "Test SDF Network ; September 2015";
const MAINNET = "Public Global Stellar Network ; September 2015";

describe("TopBar", () => {
  it("shows the TESTNET ONLY pill, live ledger and Connect Wallet when logged out", () => {
    const html = renderToStaticMarkup(
      <TopBar currentPath="/" ledgerSeq={6333689} walletAddress={null} connecting={false} onConnect={() => {}} onDisconnect={() => {}} />,
    );
    expect(html).toContain("TESTNET ONLY");
    expect(html).toContain("#6,333,689");
    expect(html).toContain("Connect Wallet");
    expect(html).toContain('aria-current="page"');
  });

  it("flags a paused guard instead of the testnet label", () => {
    const html = renderToStaticMarkup(
      <TopBar currentPath="/" globalPaused walletAddress={null} connecting={false} onConnect={() => {}} onDisconnect={() => {}} />,
    );
    expect(html).toContain("GUARD PAUSED");
  });
});

describe("D8Overview", () => {
  it("shows all four D8 scenarios with both verbatim honesty badges", () => {
    const html = renderToStaticMarkup(<D8Overview status={mockStatus} orderbook={mockBook} />);
    for (const t of ["Baseline", "Upgrade lock", "Live depth", "Synthetic spike"]) expect(html).toContain(t);
    expect(html).toContain("Off-chain keeper snapshot (not trustless SDEX read)");
    expect(html).toContain("SYNTHETIC REPLAY of R-XLM-001 (USTRY/USDC) scaled to testnet");
  });

  it("renders a SYNCING state before any data arrives", () => {
    const html = renderToStaticMarkup(<D8Overview status={null} orderbook={null} />);
    expect(html).toContain("SYNCING");
  });
});

describe("SafetySummary verdict", () => {
  it("shows CHECKING before data and the curator reference only in curator view", () => {
    const pending = renderToStaticMarkup(<SafetySummary status={null} orderbook={null} viewMode="user" onChangeView={() => {}} />);
    expect(pending).toContain("CHECKING");
    expect(pending).toContain("Check Before You Deposit");
    const user = renderToStaticMarkup(<SafetySummary status={mockStatus} orderbook={mockBook} viewMode="user" onChangeView={() => {}} />);
    expect(user).not.toContain("Curator contract reference");
    const curator = renderToStaticMarkup(<SafetySummary status={mockStatus} orderbook={mockBook} viewMode="curator" onChangeView={() => {}} />);
    expect(curator).toContain("Curator contract reference");
  });
});

describe("CuratorReference", () => {
  it("links contracts to stellar.expert testnet", () => {
    const html = renderToStaticMarkup(<CuratorReference status={mockStatus} />);
    expect(html).toContain(`https://stellar.expert/explorer/testnet/contract/${mockStatus.contracts.taronGuard}`);
    expect(html).toContain("2-of-3");
  });
});

describe("Panel2UpgradeLock", () => {
  it("renders the four-step upgrade timeline with error codes", () => {
    const html = renderToStaticMarkup(<Panel2UpgradeLock status={mockStatus} scenarios={null} />);
    for (const t of ["yusdc_bad", "yusdc_patched", "yusdc_v2 upgrade", "auth_first_fixture", "#5", "#4 LOCK", "#14"]) {
      expect(html).toContain(t);
    }
  });
});

describe("KeeperSnapshotTable", () => {
  const snaps: DepthSnapshotView[] = [
    { keeper: "GKEEPERONE0000000000", bidDepthQuote: "500", askDepthQuote: "1", spotPrice1e14: "1", spreadBps: 10, observedTs: "1", ageSeconds: 30 },
    { keeper: "GKEEPERTWO0000000000", bidDepthQuote: "200", askDepthQuote: "1", spotPrice1e14: "1", spreadBps: 10, observedTs: "1", ageSeconds: 400 },
  ];

  it("takes MIN bid depth over fresh snapshots only", () => {
    expect(minFreshBid(snaps, 300)).toBe("500");
    expect(minFreshBid(snaps, 1000)).toBe("200");
    expect(minFreshBid([], 300)).toBeNull();
  });

  it("marks stale snapshots #9 and shows the empty state", () => {
    expect(renderToStaticMarkup(<KeeperSnapshotTable snapshots={snaps} maxAge={300} assetLabel="x" />)).toContain("STALE (#9)");
    expect(renderToStaticMarkup(<KeeperSnapshotTable snapshots={[]} maxAge={300} assetLabel="x" />)).toContain("No snapshots recorded yet");
  });

  it("formats ages in s, m and h", () => {
    expect(formatAge(45)).toBe("45s");
    expect(formatAge(600)).toBe("10m");
    expect(formatAge(183600)).toBe("51.0h");
  });
});

describe("Borrow widget guards (AC-14)", () => {
  it("blocks signing when disconnected, on Mainnet, or with non-DemoLender collateral", () => {
    const ok = { ok: true, mismatch: false, networkPassphrase: TESTNET };
    const bad = { ok: false, mismatch: true, networkPassphrase: MAINNET };
    expect(signingBlockReason(null, null, true)).toMatch(/Varial \(formerly Freighter\)/);
    expect(signingBlockReason("GABC", bad, true)).toMatch(/switch your wallet to Stellar Testnet/);
    expect(signingBlockReason("GABC", null, true)).toMatch(/switch your wallet/);
    expect(signingBlockReason("GABC", ok, false)).toMatch(/yUSDC collateral/);
    expect(signingBlockReason("GABC", ok, true)).toBeNull();
  });

  it("converts whole-token input to 7-decimal units and rejects invalid amounts", () => {
    expect(toUnits("100", 1)).toBe(1_000_000_000n);
    expect(toUnits("0", 0)).toBe(0n);
    expect(toUnits("0", 1)).toBeNull();
    expect(toUnits("", 0)).toBeNull();
    expect(toUnits("abc", 0)).toBeNull();
    expect(toUnits("-5", 0)).toBeNull();
  });
});

describe("Stamp", () => {
  it("renders tone classes and an optional test id", () => {
    const html = renderToStaticMarkup(<Stamp tone="synthetic" wrap testId="x">LABEL</Stamp>);
    expect(html).toContain("stamp-synthetic");
    expect(html).toContain("stamp-wrap");
    expect(html).toContain('data-testid="x"');
  });
});

describe("Page headings", () => {
  it("have no path label, tag or small label around the title", () => {
    const live = { status: mockStatus, orderbook: mockBook, scenarios: null, loading: false, error: null } as unknown as LiveData;
    for (const path of ["/safety", "/proofs", "/market-depth", "/mainnet", "/integrate", "/developers", "/nope"]) {
      const html = renderToStaticMarkup(<>{renderPage(path, { live, wallet: { address: null, networkCheck: null } as unknown as WalletState })}</>);
      expect(html).toContain('class="page-title"');
      expect(html).not.toMatch(/TARONFI \/|class="kicker"|TESTNET ONLY/);
      expect(html).not.toMatch(/<\/h1><span class="stamp/);
    }
  });
});
