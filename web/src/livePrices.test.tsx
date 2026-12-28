import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { AssetStatusView, DepthSnapshotView, OrderBookResponse, StatusResponse } from "./api";
import { D8Overview } from "./components/D8Overview";
import { LivePrices } from "./components/LivePrices";
import { SafetySummary } from "./components/SafetySummary";
import { depthFloor } from "./gates";
import { ageInWords, priceTrust } from "./priceTrust";
import { mockBook, mockStatus } from "./testFixtures";

const NOW = Number(mockStatus.closeTime);
const report = (keeper: string, partial: Partial<DepthSnapshotView> = {}): DepthSnapshotView => ({
  keeper, bidDepthQuote: "300000000000", askDepthQuote: "0", spotPrice1e14: "11941500000000",
  spreadBps: 20, observedTs: String(NOW), ageSeconds: 25, ...partial,
});

function withXlm(snapshots: DepthSnapshotView[], extra: AssetStatusView[] = []): StatusResponse {
  const xlm: AssetStatusView = {
    key: "nativeXlm", label: "XLM", token: "C", attestation: null, assertAttestedOk: true,
    snapshots, maxSnapshotAgeS: 300, minSdexDepthQuote: "250000000000",
  };
  return { ...mockStatus, assets: [...mockStatus.assets, xlm, ...extra] };
}
const two = (partial: Partial<DepthSnapshotView> = {}) => withXlm([report("GKEEP1", partial), report("GKEEP2", partial)]);
const render = (status: StatusResponse, book: OrderBookResponse | null = mockBook) =>
  renderToStaticMarkup(<LivePrices status={status} orderbook={book} />);

describe("priceTrust", () => {
  it("says Yes only with enough buyers and a matching outside price", () => {
    expect(priceTrust(two(), mockBook)).toMatchObject({ word: "Yes", tone: "pass" });
    expect(priceTrust(two({ bidDepthQuote: "250000000000" }), mockBook).word).toBe("Yes");
  });

  it("names each problem it finds", () => {
    const empty = priceTrust(two({ bidDepthQuote: "0", spotPrice1e14: "71083145000000" }), mockBook);
    expect(empty).toMatchObject({ word: "No", tone: "fail" });
    expect(empty.detail).toMatch(/Nobody is buying near this price, and it doesn't match the outside price/);
    const thin = priceTrust(two({ bidDepthQuote: "249999999999" }), mockBook);
    expect(thin.word).toBe("No");
    expect(thin.detail).toMatch(/Too few people are buying near this price\./);
    const gap = priceTrust(two({ spotPrice1e14: "71083145000000" }), mockBook);
    expect(gap.detail).toMatch(/^This price doesn't match the outside price/);
  });

  it("uses the lowest fresh buyer figure, like the contract", () => {
    const s = withXlm([report("GKEEP1"), report("GKEEP2", { bidDepthQuote: "0" })]);
    expect(priceTrust(s, mockBook)).toMatchObject({ word: "No", buyersQuote: "0" });
  });

  it("waits when fewer than two reports are fresh or the outside price is missing or old", () => {
    const old = withXlm([report("GKEEP1"), report("GKEEP2", { ageSeconds: 301 })]);
    expect(priceTrust(old, mockBook)).toMatchObject({ word: "Not yet", tone: "warn" });
    const s = two();
    expect(priceTrust({ ...s, reflector: { ...s.reflector, xlm: null } }, mockBook).word).toBe("Not yet");
    const stale = { price: "11941500000000", timestamp: String(NOW - 3601) };
    expect(priceTrust({ ...s, reflector: { ...s.reflector, xlm: stale } }, mockBook).word).toBe("Not yet");
  });

  it("falls back to the exchange for figures when reports are old, without a verdict", () => {
    expect(priceTrust(withXlm([]), mockBook)).toMatchObject({ word: "Not yet", marketPrice1e14: mockBook.mid1e14 });
    expect(priceTrust(withXlm([]), null)).toMatchObject({ word: "Not yet", marketPrice1e14: null, buyersQuote: null });
  });
});

describe("LivePrices", () => {
  const plain = (html: string) => html.slice(0, html.indexOf("<details"));

  it("shows the plain figures and says who collects them", () => {
    const html = plain(render(two({ bidDepthQuote: "0", spotPrice1e14: "71083145000000" })));
    for (const t of ["$0.711", "$0.119", "$25,000", "Reporter 1", "Reporter 2", "25 seconds ago", "Our own servers collect the buyer numbers", 'href="/mainnet"']) {
      expect(html).toContain(t);
    }
    expect(html).not.toMatch(/#\d|bps|keeper|quorum|1e14|order-book|oracle|SDEX|spread/i);
  });

  it("keeps the exact figures in a closed section", () => {
    const html = render(two());
    expect(html).toMatch(/<details(?![^>]*open)/);
    for (const t of ["952 bps", "Stored onchain keeper snapshots", "GKEEP1"]) expect(html.slice(html.indexOf("<details"))).toContain(t);
  });

  it("shows XLM reports even when the demo token has some", () => {
    const demo: AssetStatusView = {
      key: "yusdcFixture", label: "yUSDC", token: "C", attestation: null, assertAttestedOk: true,
      snapshots: [report("GDEMO", { spotPrice1e14: "99900000000000" })],
    };
    expect(render(withXlm([report("GKEEP1"), report("GKEEP2")], [demo]))).not.toContain("GDEMO");
  });

  it("marks old reports and handles none", () => {
    expect(render(withXlm([report("GKEEP1", { ageSeconds: 600 })]))).toContain("10 minutes ago (too old)");
    expect(render(withXlm([]))).toContain("No reports yet");
  });

  it("writes ages in words", () => {
    expect([1, 25, 60, 600, 7200].map(ageInWords)).toEqual([
      "1 second ago", "25 seconds ago", "1 minute ago", "10 minutes ago", "2 hours ago",
    ]);
  });
});

describe("Buyer limit", () => {
  it("comes from the contract settings and falls back to $25,000", () => {
    expect(depthFloor(null)).toBe(250_000_000_000n);
    const s = two();
    const changed = { ...s, assets: s.assets.map((a) => (a.key === "nativeXlm" ? { ...a, minSdexDepthQuote: "500000000000" } : a)) };
    expect(depthFloor(changed)).toBe(500_000_000_000n);
  });

  it("is the same on every page", () => {
    const pages = [
      renderToStaticMarkup(<SafetySummary status={two()} orderbook={mockBook} viewMode="user" onChangeView={() => {}} />),
      renderToStaticMarkup(<D8Overview status={two()} orderbook={mockBook} />),
      render(two()),
    ];
    for (const html of pages) {
      expect(html).toContain("$25,000");
      expect(html).not.toContain("$1,000");
    }
  });
});
