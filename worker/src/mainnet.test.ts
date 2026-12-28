import { describe, expect, it, vi } from "vitest";
import { handleApiRequest } from "./index";
import { MAINNET_TOKENS, createMainnetRpc, judgeToken, probeResult, type TokenEvidence } from "./mainnet";

const E14 = 100_000_000_000_000n;
const good: TokenEvidence = {
  tokenTest: "passed",
  buyersQuote: 50_000_0000000n,
  marketPrice1e14: E14,
  referencePrice1e14: E14,
  independentPrice: true,
};
const judge = (partial: Partial<TokenEvidence>) => judgeToken({ ...good, ...partial });

describe("judgeToken", () => {
  it("answers yes only when every check passed against an independent price", () => {
    expect(judge({})).toEqual({ verdict: "yes", reason: "ok" });
    expect(judge({ independentPrice: false })).toEqual({ verdict: "partial", reason: "same_source" });
  });

  it("uses the demo limits: $25,000 of buyers and a 5% price gap", () => {
    expect(judge({ buyersQuote: 25_000_0000000n }).verdict).toBe("yes");
    expect(judge({ buyersQuote: 25_000_0000000n - 1n })).toEqual({ verdict: "no", reason: "thin" });
    expect(judge({ marketPrice1e14: (E14 * 105n) / 100n }).verdict).toBe("yes");
    expect(judge({ marketPrice1e14: (E14 * 105n) / 100n + 1n })).toEqual({ verdict: "no", reason: "price_mismatch" });
    expect(judge({ marketPrice1e14: E14 * 100n }).reason).toBe("price_mismatch");
  });

  it("refuses unsafe tokens and empty markets", () => {
    expect(judge({ tokenTest: "failed" })).toEqual({ verdict: "no", reason: "token_unsafe" });
    expect(judge({ buyersQuote: 0n, marketPrice1e14: null, referencePrice1e14: null }))
      .toEqual({ verdict: "no", reason: "no_buyers" });
  });

  it("never turns missing data into a yes", () => {
    for (const missing of [
      { tokenTest: "unknown" as const },
      { buyersQuote: null },
      { marketPrice1e14: null },
      { referencePrice1e14: null },
    ]) {
      for (const independentPrice of [true, false]) {
        expect(judge({ ...missing, independentPrice }).verdict).toBe("unavailable");
      }
    }
  });
});

describe("probeResult", () => {
  it("passes only on the standard negative-amount error", () => {
    expect(probeResult({ ok: false, errorCode: 8 })).toBe("passed");
    expect(probeResult({ ok: true })).toBe("failed");
    expect(probeResult({ ok: false, errorCode: 3 })).toBe("failed");
    expect(probeResult({ ok: false })).toBe("unknown");
  });
});

describe("createMainnetRpc", () => {
  it("moves to the backup provider once, then stops calling when both fail", async () => {
    const rpc = createMainnetRpc(["a", "b"]);
    const down = vi.fn().mockRejectedValue(new Error("queue full"));
    await expect(rpc(down)).rejects.toThrow();
    expect(down.mock.calls.map(([url]) => url)).toEqual(["a", "b"]);
    await expect(rpc(down)).rejects.toThrow();
    expect(down).toHaveBeenCalledTimes(2);
  });

  it("keeps using the backup after a failure", async () => {
    const rpc = createMainnetRpc(["a", "b"]);
    const flaky = vi.fn(async (url: string) => {
      if (url === "a") throw new Error("down");
      return url;
    });
    expect(await rpc(flaky)).toBe("b");
    expect(await rpc(flaky)).toBe("b");
    expect(flaky).toHaveBeenCalledTimes(3);
  });
});

describe("GET /api/mainnet", () => {
  const request = () => new Request("https://taronfi.test/api/mainnet");

  it("pins every token to an issuer, except the native coin", () => {
    expect(MAINNET_TOKENS.map((t) => t.code)).toEqual(["XLM", "EURC", "USTRY", "AQUA", "USPC"]);
    for (const t of MAINNET_TOKENS) expect(Boolean(t.issuer)).toBe(t.code !== "XLM");
  });

  it("returns 502 without leaking provider details when mainnet is unreachable", async () => {
    const res = await handleApiRequest(request(), {}, vi.fn().mockRejectedValue(new Error("secret-host refused")));
    expect(res!.status).toBe(502);
    expect(JSON.stringify(await res!.json())).not.toContain("secret-host");
  });

  it("marks tokens unavailable, not approved, when only the ledger clock answers", async () => {
    const fetchImpl = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      if (String(init?.body).includes("getLatestLedger")) {
        return Response.json({ result: { sequence: 1, closeTime: String(Math.floor(Date.now() / 1000)) } });
      }
      return new Response("busy", { status: 503 });
    });
    const res = await handleApiRequest(request(), {}, fetchImpl as unknown as typeof fetch);
    expect(res!.status).toBe(200);
    const body = (await res!.json()) as { preview: boolean; network: string; tokens: Array<{ verdict: string }> };
    expect(body).toMatchObject({ preview: true, network: "mainnet" });
    expect(body.tokens.map((t) => t.verdict)).toEqual(Array(5).fill("unavailable"));
    // Cloudflare's free plan allows 50 subrequests per request.
    expect(fetchImpl.mock.calls.length).toBeLessThan(50);
  });
});
