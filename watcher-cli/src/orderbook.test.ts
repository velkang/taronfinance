import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  computeOrderBookDepth,
  formatFixed,
  parseFixed7,
  type HorizonOrderBook,
} from "./orderbook.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const fixturePath = resolve(__dirname, "../../evidence/horizon_order_book.json");
const realTestnetBook: HorizonOrderBook = JSON.parse(readFileSync(fixturePath, "utf8"));

describe("computeOrderBookDepth", () => {
  it("parses fixed 7-decimal strings without floating point", () => {
    expect(parseFixed7("0")).toBe(0n);
    expect(parseFixed7("5.3973000")).toBe(53_973_000n);
    expect(parseFixed7("48126.8035456")).toBe(481_268_035_456n);
    expect(parseFixed7("10")).toBe(100_000_000n);
    expect(formatFixed(53_973_000n, 7)).toBe("5.3973000");
  });

  it("reports honest 0 depth on real wide-spread testnet Horizon /order_book fixture", () => {
    const res = computeOrderBookDepth(realTestnetBook, {
      bandBps: 200,
      minOrderQuote: 1_000_000n,
    });
    expect(res.valid).toBe(true);
    expect(res.crossed).toBe(false);
    // bestBid = 27/250 = 0.1080, bestAsk = 297/2500 = 0.1188, mid = 0.1134
    expect(res.bestBid1e14).toBe(10_800_000_000_000n);
    expect(res.bestAsk1e14).toBe(11_880_000_000_000n);
    expect(res.spotPrice1e14).toBe(11_340_000_000_000n);
    // spread = 0.0108 / 0.1134 = 952.38... bps -> integer 952 bps
    expect(res.spreadBps).toBe(952);
    // Strict ±2% around 0.1134 is [0.111132, 0.115668] -> legitimately 0 bid & ask depth!
    expect(res.bidDepthQuote).toBe(0n);
    expect(res.askDepthQuote).toBe(0n);
    expect(res.off_chain_keeper_input).toBe(true);
    // All 5 bids & 5 asks exceed $0.10 dust threshold
    expect(res.filteredDustLevels).toBe(0);
    expect(res.nonDustBidCount).toBe(5);
    expect(res.nonDustAskCount).toBe(5);
  });

  it("uses counter units directly for bids and base*price for asks on tight spread", () => {
    const tightBook: HorizonOrderBook = {
      bids: [
        // 100 USDC bid at 0.999 -> in ±2% band (count directly as 100 USDC)
        { price_r: { n: 999, d: 1000 }, price: "0.9990000", amount: "100.0000000" },
        // 50 USDC bid at 0.990 -> in ±2% band
        { price_r: { n: 99, d: 100 }, price: "0.9900000", amount: "50.0000000" },
        // 500 USDC bid at 0.950 -> OUTSIDE ±2% band
        { price_r: { n: 95, d: 100 }, price: "0.9500000", amount: "500.0000000" },
        // Dust bid ($0.05) -> filtered
        { price_r: { n: 998, d: 1000 }, price: "0.9980000", amount: "0.0500000" },
      ],
      asks: [
        // 200 base at 1.001 -> quote = 200.2 USDC (in band)
        { price_r: { n: 1001, d: 1000 }, price: "1.0010000", amount: "200.0000000" },
        // 10 base at 1.010 -> quote = 10.1 USDC (in band)
        { price_r: { n: 101, d: 100 }, price: "1.0100000", amount: "10.0000000" },
        // 1000 base at 1.050 -> OUTSIDE ±2% band
        { price_r: { n: 105, d: 100 }, price: "1.0500000", amount: "1000.0000000" },
        // Dust ask (0.05 base at 1.002 -> $0.0501) -> filtered
        { price_r: { n: 1002, d: 1000 }, price: "1.0020000", amount: "0.0500000" },
      ],
    };

    const res = computeOrderBookDepth(tightBook);
    expect(res.valid).toBe(true);
    expect(res.crossed).toBe(false);
    expect(res.spotPrice1e14).toBe(100_000_000_000_000n);
    expect(res.spreadBps).toBe(20);
    expect(res.bidDepthQuote).toBe(1_500_000_000n); // 150.0 USDC
    expect(res.askDepthQuote).toBe(2_103_000_000n); // 210.3 USDC
    expect(res.includedBidLevels).toBe(2);
    expect(res.includedAskLevels).toBe(2);
    expect(res.filteredDustLevels).toBe(2);
  });

  it("handles empty and dust-only books safely", () => {
    const empty = computeOrderBookDepth({ bids: [], asks: [] });
    expect(empty.valid).toBe(false);
    expect(empty.bidDepthQuote).toBe(0n);
    expect(empty.askDepthQuote).toBe(0n);
    expect(empty.spreadBps).toBe(10_000);

    const dustOnly = computeOrderBookDepth({
      bids: [{ price_r: { n: 1, d: 1 }, price: "1.0", amount: "0.01" }],
      asks: [{ price_r: { n: 1, d: 1 }, price: "1.0", amount: "0.01" }],
    });
    expect(dustOnly.valid).toBe(false);
    expect(dustOnly.filteredDustLevels).toBe(2);
  });

  it("flags crossed/inverted books honestly with spreadBps = 0", () => {
    const res = computeOrderBookDepth({
      bids: [{ price_r: { n: 105, d: 100 }, price: "1.05", amount: "10.0" }],
      asks: [{ price_r: { n: 100, d: 100 }, price: "1.00", amount: "10.0" }],
    });
    expect(res.valid).toBe(true);
    expect(res.crossed).toBe(true);
    expect(res.spreadBps).toBe(0);
    // bid (1.05) > mid (1.025) and ask (1.00) < mid (1.025) -> strict side bounds exclude crossed levels
    expect(res.bidDepthQuote).toBe(0n);
    expect(res.askDepthQuote).toBe(0n);
  });
});
