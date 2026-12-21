import { describe, expect, it, vi } from "vitest";
import { getLedgerClock, TARON_ERROR_NAMES } from "./stellar.js";
import { fetchXlmUsdcOrderBook } from "./horizon.js";

describe("stellar RPC & Horizon helpers", () => {
  it("extracts authoritative closeTime from RPC getLatestLedger", async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          result: { sequence: 6333593, closeTime: "1797691620" },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    const clock = await getLedgerClock("https://soroban-testnet.stellar.org", mockFetch);
    expect(clock.sequence).toBe(6333593);
    expect(clock.closeTime).toBe(1797691620n);
    const body = JSON.parse(String(mockFetch.mock.calls[0][1]?.body));
    expect(body.method).toBe("getLatestLedger");
  });

  it("throws when RPC returns error payload", async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          error: { code: -32601, message: "Method not found" },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    await expect(
      getLedgerClock("https://soroban-testnet.stellar.org", mockFetch),
    ).rejects.toThrow(/Method not found/);
  });

  it("fetches and validates Horizon /order_book JSON", async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          bids: [{ price_r: { n: 27, d: 250 }, price: "0.1080000", amount: "10.0000000" }],
          asks: [{ price_r: { n: 297, d: 2500 }, price: "0.1188000", amount: "5.0000000" }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    const book = await fetchXlmUsdcOrderBook({
      horizonUrl: "https://horizon-testnet.stellar.org",
      retries: 0,
      fetchImpl: mockFetch,
    });
    expect(book.bids).toHaveLength(1);
    expect(book.asks).toHaveLength(1);
    expect(String(mockFetch.mock.calls[0][0])).toContain("buying_asset_code=USDC");
  });

  it("maps all TaronError codes 1..24", () => {
    for (let code = 1; code <= 24; code += 1) {
      expect(TARON_ERROR_NAMES[code]).toBeTruthy();
    }
    expect(TARON_ERROR_NAMES[4]).toBe("WasmHashMismatch");
    expect(TARON_ERROR_NAMES[14]).toBe("ProbeInconclusive");
  });
});
