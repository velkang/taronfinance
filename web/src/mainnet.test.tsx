import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { MainnetReason, MainnetResponse, MainnetTokenView } from "./api";
import { MainnetResults } from "./components/MainnetPreview";
import { isNavActive } from "./components/TopBar";
import { REASON_COPY, VERDICT_COPY } from "./mainnetCopy";
import { renderPage } from "./pages";
import { APP_ROUTES } from "./router";
import type { LiveData } from "./useLiveData";
import type { WalletState } from "./useWallet";

const token = (partial: Partial<MainnetTokenView>): MainnetTokenView => ({
  code: "XLM", verdict: "yes", reason: "ok", buyersQuote: "941782000000", marketPrice1e14: "11386000000000", ...partial,
});
const data = (tokens: MainnetTokenView[]): MainnetResponse => ({
  network: "mainnet", preview: true, checkedAt: "2026-12-27T21:30:00.000Z", tokens,
});
const render = (d: MainnetResponse | null, error: string | null = null) =>
  renderToStaticMarkup(<MainnetResults data={d} error={error} />);
const page = (path: string) => {
  const live = { status: null, orderbook: null, scenarios: null, loading: false, error: null } as unknown as LiveData;
  return renderToStaticMarkup(<>{renderPage(path, { live, wallet: {} as WalletState })}</>);
};

describe("Mainnet preview", () => {
  it("always says it protects no real loans", () => {
    expect(page("/mainnet")).toContain("TaronFi isn&#x27;t protecting any real loans yet");
  });

  it("shows a plain answer, the buyers and the time for each token", () => {
    const html = render(data([token({}), token({ code: "AQUA", verdict: "no", reason: "thin", buyersQuote: "114468600000" })]));
    for (const t of ["Yes", "No", "$94,178", "$11,446", "21:30 UTC"]) expect(html).toContain(t);
  });

  it("does not show a green yes when the price has no second source", () => {
    const html = render(data([token({ code: "USTRY", verdict: "partial", reason: "same_source" })]));
    expect(html).toContain("Partly checked");
    expect(html).toContain("tone-warn");
    expect(html).not.toContain("tone-pass");
  });

  it("shows missing figures as unknown, not zero", () => {
    const html = render(data([token({ verdict: "unavailable", reason: "book_missing", buyersQuote: null, marketPrice1e14: null })]));
    expect(html).toContain("Unknown");
    expect(html).not.toContain("$0");
  });

  it("handles loading and errors without a verdict", () => {
    expect(render(null)).toContain("Checking the real network");
    const failed = render(null, "HTTP 502");
    expect(failed).toContain("can&#x27;t reach the real network");
    expect(failed).not.toContain("tone-pass");
  });

  it("uses plain words with no codes or jargon", () => {
    const reasons = Object.keys(REASON_COPY) as MainnetReason[];
    const html = page("/mainnet") + render(data(reasons.map((reason) => token({ reason }))));
    expect(html).not.toMatch(/#\d|atomic|Soroban|SEP-40|collateral|bytecode|quorum|R-XLM|bps|oracle|keeper/i);
    expect(Object.keys(VERDICT_COPY)).toHaveLength(4);
  });

  it("is reachable from Home and Live prices", () => {
    expect(page("/")).toContain('href="/mainnet"');
    expect(APP_ROUTES.some((r) => r.path === "/mainnet")).toBe(true);
    expect(isNavActive("/market-depth", "/mainnet")).toBe(true);
  });
});
