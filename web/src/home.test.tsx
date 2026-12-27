import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { AttackDemo, ATTACK_STEPS } from "./components/AttackDemo";
import { D8Overview } from "./components/D8Overview";
import { FooterCaveats } from "./components/FooterCaveats";
import { NAV_ITEMS, isNavActive } from "./components/TopBar";
import { loanStatus } from "./loanStatus";
import { renderPage } from "./pages";
import { splitTarget } from "./router";
import { mockBook, mockStatus } from "./testFixtures";
import type { AssetStatusView, StatusResponse } from "./api";
import type { LiveData } from "./useLiveData";
import type { WalletState } from "./useWallet";

function withDemoLoan(partial: Partial<AssetStatusView>): StatusResponse {
  const demo: AssetStatusView = {
    key: "yusdcFixture", label: "yUSDC", token: "C", attestation: null, assertAttestedOk: true, snapshots: [], ...partial,
  };
  return { ...mockStatus, assets: [...mockStatus.assets, demo] };
}

function live(partial: Partial<LiveData> = {}): LiveData {
  return {
    status: mockStatus, orderbook: mockBook, scenarios: null, loading: false, refreshing: false,
    lastUpdated: null, error: null, refresh: () => {}, ...partial,
  };
}

const wallet = { address: null, networkCheck: null } as unknown as WalletState;
const page = (path: string, data = live()) => renderToStaticMarkup(<>{renderPage(path, { live: data, wallet })}</>);

describe("loanStatus", () => {
  it("answers Yes when every check passed", () => {
    expect(loanStatus(withDemoLoan({ checkBorrowOk: true }))).toMatchObject({ word: "Yes", tone: "pass" });
  });

  it("treats missing or old price data as waiting, never as a failed check", () => {
    for (const code of [6, 8, 9, 18]) {
      const s = loanStatus(withDemoLoan({ checkBorrowOk: false, checkBorrowErrorCode: code }));
      expect(s).toMatchObject({ word: "Not yet", tone: "warn" });
    }
  });

  it("answers No with a plain reason for real failures", () => {
    const thin = loanStatus(withDemoLoan({ checkBorrowOk: false, checkBorrowErrorCode: 10 }));
    expect(thin).toMatchObject({ word: "No", tone: "fail" });
    expect(thin.detail).toMatch(/not enough real buyers/i);
    const changed = loanStatus(withDemoLoan({ checkBorrowOk: false, checkBorrowErrorCode: 4 }));
    expect(changed.detail).toMatch(/code has changed/i);
    const unmapped = loanStatus(withDemoLoan({ checkBorrowOk: false, checkBorrowErrorCode: 12 }));
    expect(unmapped.detail).toContain("code 12");
  });

  it("does not claim a verdict without an answer from the network", () => {
    expect(loanStatus(null).word).toBe("Checking");
    expect(loanStatus(null, "HTTP 500").word).toBe("Offline");
    expect(loanStatus(withDemoLoan({ checkBorrowOk: false })).word).toBe("Offline");
  });
});

describe("Home page", () => {
  it("tells the story in plain words with no codes or jargon", () => {
    const html = page("/", live({ status: withDemoLoan({ checkBorrowOk: false, checkBorrowErrorCode: 9 }) }));
    for (const t of [
      "Fake prices shouldn&#x27;t unlock real loans.", "pawn shops", "See an attack get stopped", "No real money",
      "Can we trust the token?", "Could you really sell it?", "Waiting for fresh prices.", "For developers",
    ]) expect(html).toContain(t);
    expect(html).not.toMatch(/#\d+|atomic|Soroban|SEP-40|collateral|bytecode|quorum|R-XLM|bps/i);
  });

  it("labels the attack as a simulation and ends with the loan refused", () => {
    const first = renderToStaticMarkup(<AttackDemo />);
    expect(first).toContain("Simulation based on the YieldBlox attack, February 2026");
    expect(first).toContain("$1.06");
    const last = renderToStaticMarkup(<AttackDemo initialStep={ATTACK_STEPS.length - 1} />);
    expect(last).toContain("loan is refused");
    expect(last).toContain("Start again");
  });
});

describe("Technical detail stays available", () => {
  it("keeps all four scenarios on the developer page and links the proof pages", () => {
    const html = page("/developers");
    for (const t of ["Baseline", "Synthetic spike", "SYNTHETIC REPLAY of R-XLM-001", 'href="/safety"', 'href="/proofs"']) {
      expect(html).toContain(t);
    }
  });

  it("does not claim the price-spike result is read live", () => {
    const html = renderToStaticMarkup(<D8Overview status={mockStatus} orderbook={mockBook} />);
    expect(html).not.toContain("Every value below is read");
    expect(html).toContain("contract tests");
  });

  it("shows the plain footer on Home and the exact caveats elsewhere", () => {
    const home = renderToStaticMarkup(<FooterCaveats status={mockStatus} technical={false} />);
    expect(home).toContain("been audited");
    expect(home).not.toContain("address.rs");
    expect(renderToStaticMarkup(<FooterCaveats status={mockStatus} />)).toContain("address.rs:334-354");
  });
});

describe("Navigation", () => {
  it("uses the plain menu and keeps proof pages under For developers", () => {
    expect(NAV_ITEMS.map((n) => n.label)).toEqual(["Home", "Try it", "How it works", "Live prices", "For developers"]);
    expect(isNavActive("/developers", "/proofs")).toBe(true);
    expect(isNavActive("/", "/proofs")).toBe(false);
    expect(isNavActive("/#how-it-works", "/")).toBe(false);
  });

  it("splits section links into a path and a section", () => {
    expect(splitTarget("/#attack")).toEqual({ path: "/", hash: "attack" });
    expect(splitTarget("/proofs/")).toEqual({ path: "/proofs", hash: "" });
  });
});
