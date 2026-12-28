import { describe, expect, it, vi } from "vitest";
import { nativeToScVal } from "@stellar/stellar-sdk";
import { runCronTick, type SnapshotUpdate } from "./cron";
import { DEPLOYMENT } from "./scenarios";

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

  describe("with two reporter keys", () => {
    const env = { KEEPER_1_SECRET: "one", KEEPER_2_SECRET: "two" };
    const { nativeXlmSac, yusdcFixture } = DEPLOYMENT.contracts;

    function upstream(withUsdcPrice = true, emptyBook = false) {
      const base = mockUpstream(200);
      return vi.fn().mockImplementation((url: string, init?: RequestInit) => {
        if (emptyBook && String(url).includes("/order_book")) {
          return Promise.resolve(new Response(JSON.stringify({ bids: [], asks: [] }), { status: 200 }));
        }
        if (withUsdcPrice && String(init?.body ?? "").includes("simulateTransaction")) {
          const xdr = nativeToScVal({ price: 99_990_000_000_000n, timestamp: 1_797_692_100n }).toXDR("base64");
          return Promise.resolve(new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: { results: [{ xdr }] } }), { status: 200 }));
        }
        return base(url, init);
      });
    }

    it("confirms both XLM reports before sending the demo ones", async () => {
      const log: string[] = [];
      const submit = vi.fn(async (_rpc: string, secret: string, u: SnapshotUpdate) => {
        log.push(`start ${u.label} ${secret}`);
        await new Promise((r) => setTimeout(r, 5));
        log.push(`done ${u.label} ${secret}`);
        return `${u.label}-${secret}`;
      });
      const res = await runCronTick(env, upstream(), submit);
      expect(res.mode).toBe("submitted");
      expect(res.txHashes).toEqual(["xlm-one", "xlm-two", "yusdc-demo-one", "yusdc-demo-two"]);
      expect(log.findIndex((l) => l.startsWith("start yusdc"))).toBeGreaterThan(log.lastIndexOf("done xlm two"));
      const demo = submit.mock.calls.map((c) => c[2]).filter((u) => u.token === yusdcFixture);
      expect(demo).toHaveLength(2);
      expect(demo[0].spotPrice1e14).toBe(99_990_000_000_000n);
    });

    it("never puts demo numbers on XLM, and sends none without a USDC price", async () => {
      const submit = vi.fn(async (_rpc: string, _s: string, u: SnapshotUpdate) => u.label);
      await runCronTick(env, upstream(false), submit);
      expect(submit.mock.calls.map((c) => c[2].token)).toEqual([nativeXlmSac, nativeXlmSac]);
      expect(submit.mock.calls[0][2].bidDepthQuote).toBeLessThan(600_000_000_000n);
    });

    it("still sends the demo prices when the XLM book is empty or its reports fail", async () => {
      const ok = vi.fn(async (_rpc: string, _s: string, u: SnapshotUpdate) => u.label);
      expect((await runCronTick(env, upstream(true, true), ok)).txHashes).toEqual(["yusdc-demo", "yusdc-demo"]);
      const flaky = vi.fn(async (_rpc: string, _s: string, u: SnapshotUpdate) => {
        if (u.label === "xlm") throw new Error("boom");
        return u.label;
      });
      const res = await runCronTick(env, upstream(), flaky);
      expect(res.mode).toBe("submitted");
      expect(res.txHashes).toEqual(["yusdc-demo", "yusdc-demo"]);
      expect(res.reason).toContain("boom");
    });

    it("reports an error when nothing could be sent", async () => {
      const res = await runCronTick(env, upstream(), async () => { throw new Error("boom"); });
      expect(res.mode).toBe("error");
    });
  });
});
