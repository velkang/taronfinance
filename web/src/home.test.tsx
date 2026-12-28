import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { AttackDemo, ATTACK_STEPS } from "./components/AttackDemo";
import { D8Overview } from "./components/D8Overview";
import { FooterCaveats } from "./components/FooterCaveats";
import { LOAN_SCENARIOS, LoanSimulator } from "./components/LoanSimulator";
import { NAV_ITEMS, isNavActive } from "./components/TopBar";
import { loanResult } from "./loanStatus";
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

describe("loanResult", () => {
  it("answers Yes when every check passed", () => {
    expect(loanResult(null)).toMatchObject({ word: "Yes", tone: "pass" });
  });

  it("treats missing or old price data as waiting, never as a failed check", () => {
    for (const code of [6, 8, 9, 18]) expect(loanResult(code)).toMatchObject({ word: "Not yet", tone: "warn" });
  });

  it("answers No with a plain reason for real failures", () => {
    expect(loanResult(10)).toMatchObject({ word: "No", tone: "fail" });
    expect(loanResult(10).detail).toMatch(/not enough real buyers/i);
    expect(loanResult(4).detail).toMatch(/code has changed/i);
    expect(loanResult(12).detail).toContain("code 12");
  });
});

describe("Home page", () => {
  it("tells the story in plain words with no codes or jargon", () => {
    const html = page("/", live({ status: withDemoLoan({ checkBorrowOk: false, checkBorrowErrorCode: 9 }) }));
    for (const t of [
      "Fake prices shouldn&#x27;t unlock real loans.", "pawn shops", "See an attack get stopped", "No real money",
      "Can we trust the token?", "Could you really sell it?", "For developers",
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

describe("Loan simulator", () => {
  const show = (index: number) => renderToStaticMarkup(<LoanSimulator initial={index} />);

  it("replaces the live answer on Home and starts with a loan that goes through", () => {
    const html = page("/", live({ status: withDemoLoan({ checkBorrowOk: false, checkBorrowErrorCode: 9 }) }));
    expect(html).toContain("The loan would go through.");
    expect(html).not.toContain("Not yet");
  });

  it("always says it is a simulation and links the live result", () => {
    LOAN_SCENARIOS.forEach((_, i) => {
      expect(show(i)).toContain("This is a simulation");
      expect(show(i)).toContain('href="/safety"');
    });
  });

  it("gives the same answer the real check gives for each case", () => {
    const words = LOAN_SCENARIOS.map((s) => [s.name, s.code, s.code === null ? "Yes" : s.code === 9 ? "Not yet" : "No"]);
    expect(words).toEqual([
      ["Healthy token", null, "Yes"],
      ["Fake price", 11, "No"],
      ["Too few buyers", 10, "No"],
      ["Changed code", 4, "No"],
      ["Old prices", 9, "Not yet"],
    ]);
    words.forEach(([, , word], i) => expect(show(i)).toContain(`>${word}<`));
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

  it("keeps the footer plain and puts the exact caveats on the developer page", () => {
    const footer = renderToStaticMarkup(<FooterCaveats status={mockStatus} />);
    expect(footer).toContain("been audited");
    expect(footer).toContain("we run the price reporters ourselves");
    expect(footer).not.toMatch(/address\.rs|R-XLM|cron|awaiting_secret/i);
    const developers = page("/developers");
    for (const t of ["Known limits", "address.rs:334-354", "R-XLM-012", "Not an audit certificate"]) {
      expect(developers).toContain(t);
    }
  });

  it("shows scenario numbers only where all four are listed together", () => {
    for (const path of ["/safety", "/proofs", "/market-depth"]) expect(page(path)).not.toContain("panel-index");
    expect(page("/developers")).toContain("panel-index");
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
