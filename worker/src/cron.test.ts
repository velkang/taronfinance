import { describe, expect, it, vi } from "vitest";
import { runCronTick } from "./cron";

function mockUpstream(horizonStatus = 200) {
  return vi.fn().mockImplementation((url: string) => {
    if (String(url).includes("/order_book")) {
      return Promise.resolve(
        horizonStatus === 200
          ? new Response(
              JSON.stringify({
                bids: [{ price_r: { n: 27, d: 250 }, price: "0.1080000", amount: "100.0000000" }],
                asks: [{ price_r: { n: 297, d: 2500 }, price: "0.1188000", amount: "50.0000000" }],
              }),
              { status: 200, headers: { "Content-Type": "application/json" } },
            )
          : new Response("horizon down", { status: horizonStatus }),
      );
    }
    return Promise.resolve(
      new Response(
        JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          result: { sequence: 6333700, closeTime: "1797692200" },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
  });
}

describe("Worker Cron Trigger (T-303)", () => {
  it("skips cleanly when KEEPER_1_SECRET is absent", async () => {
    const res = await runCronTick({}, mockUpstream(200));
    expect(res.mode).toBe("skipped_no_secret");
    expect(res.ledgerSeq).toBe(6333700);
    expect(res.closeTime).toBe("1797692200");
    expect(res.spreadBps).toBe(952);
  });

  it("reports manual_cli_fallback when TARON_SIGNING_PATH=C", async () => {
    const res = await runCronTick({ TARON_SIGNING_PATH: "C" }, mockUpstream(200));
    expect(res.mode).toBe("manual_cli_fallback");
    expect(res.reason).toContain("Path C");
  });

  it("handles upstream Horizon failure without crashing", async () => {
    const res = await runCronTick({}, mockUpstream(503));
    expect(res.mode).toBe("error");
    expect(res.reason).toContain("503");
  });
});
