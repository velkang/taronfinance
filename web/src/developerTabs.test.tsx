import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { isNavActive } from "./components/TopBar";
import { DEVELOPER_TABS } from "./developerTabs";
import { renderPage } from "./pages";
import { APP_ROUTES } from "./router";
import { mockBook, mockStatus } from "./testFixtures";
import type { LiveData } from "./useLiveData";
import type { WalletState } from "./useWallet";

const live = { status: mockStatus, orderbook: mockBook, scenarios: null, loading: false, error: null } as unknown as LiveData;
const wallet = { address: null, networkCheck: null } as unknown as WalletState;
const page = (path: string) => renderToStaticMarkup(<>{renderPage(path, { live, wallet })}</>);

const CONTENT: Record<string, string> = {
  "/developers": "Four live testnet scenarios",
  "/safety": "Check Before You Deposit",
  "/proofs": "stale keeper replay",
  "/developers/depth": "Stored onchain keeper snapshots",
  "/developers/code": "probe_and_attest",
};

describe("Developer tabs", () => {
  it("keeps the same title and tab bar on every tab, marking the open one", () => {
    expect(DEVELOPER_TABS.map((t) => t.path)).toEqual(Object.keys(CONTENT));
    for (const tab of DEVELOPER_TABS) {
      const html = page(tab.path);
      expect(html).toContain(">For developers</h1>");
      for (const other of DEVELOPER_TABS) expect(html).toContain(`href="${other.path}"`);
      expect(html.match(/aria-current="page"/g)).toHaveLength(1);
      expect(html).toMatch(new RegExp(`href="${tab.path}"[^>]*aria-current="page"`));
      expect(html).toContain(CONTENT[tab.path]);
      expect(isNavActive("/developers", tab.path)).toBe(true);
      expect(APP_ROUTES.some((r) => r.path === tab.path)).toBe(true);
    }
  });

  it("never links out of the section except to new browser tabs", () => {
    const inside = new Set(DEVELOPER_TABS.map((t) => t.path));
    for (const tab of DEVELOPER_TABS) {
      const links = [...page(tab.path).matchAll(/<a [^>]*>/g)].map((m) => m[0]);
      for (const link of links.filter((l) => !l.includes('target="_blank"'))) {
        expect(inside).toContain(/href="([^"]*)"/.exec(link)?.[1]);
      }
    }
  });

  it("keeps the spike honesty note on the proofs tab", () => {
    expect(page("/proofs")).toContain("contract tests, not a testnet transaction");
  });

  it("shows the same code on Try it, linking to the full steps", () => {
    const tryIt = page("/integrate");
    expect(tryIt).toContain("contractimport");
    expect(tryIt).toContain('href="/developers/code"');
    expect(tryIt).not.toContain("probe_and_attest");
    expect(page("/developers/code")).toContain("contractimport");
  });

  it("shows a code sample that matches the contract's generated client", () => {
    const html = page("/developers/code");
    expect(html).not.toContain(")?;");
    for (const step of ["init", "upsert_asset", "probe_and_attest", "submit_depth_snapshot", "check_borrow"]) expect(html).toContain(step);
  });
});
