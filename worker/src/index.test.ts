import { describe, expect, it, vi } from "vitest";
import { handleApiRequest } from "./index";

describe("Worker /api/* routes", () => {
  it("returns 200 JSON on GET /api/scenarios with synthetic flag on Scenario 4", async () => {
    const res = await handleApiRequest(
      new Request("https://taronfi.test/api/scenarios"),
      {},
    );
    expect(res).not.toBeNull();
    expect(res!.status).toBe(200);
    expect(res!.headers.get("Access-Control-Allow-Origin")).toBe("*");
    const body = (await res!.json()) as {
      p0Headline: string;
      scenarios: Array<{ id: string; synthetic: boolean }>;
    };
    expect(body.p0Headline).toContain("$10.12M–$11.09M");
    expect(body.scenarios).toHaveLength(4);
    expect(body.scenarios.find((s) => s.id === "scenario-4")?.synthetic).toBe(true);
    expect(body.scenarios.find((s) => s.id === "scenario-1")?.synthetic).toBe(false);
  });

  it("returns 200 JSON on GET /api/orderbook with off_chain_keeper_input=true", async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          bids: [{ price_r: { n: 27, d: 250 }, price: "0.1080000", amount: "100.0000000" }],
          asks: [{ price_r: { n: 297, d: 2500 }, price: "0.1188000", amount: "50.0000000" }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    const res = await handleApiRequest(
      new Request("https://taronfi.test/api/orderbook"),
      {},
      mockFetch,
    );
    expect(res!.status).toBe(200);
    const body = (await res!.json()) as Record<string, unknown>;
    expect(body.off_chain_keeper_input).toBe(true);
    expect(body.spreadBps).toBe(952);
    expect(body.bidDepthQuote).toBe("0");
  });

  it("returns 502 JSON gracefully when Horizon fails", async () => {
    const mockFetch = vi.fn().mockResolvedValue(new Response("down", { status: 503 }));
    const res = await handleApiRequest(
      new Request("https://taronfi.test/api/orderbook"),
      {},
      mockFetch,
    );
    expect(res!.status).toBe(502);
    const body = (await res!.json()) as { error: string };
    expect(body.error).toContain("503");
  });

  it("returns 405 on POST to read-only routes and 404 on unknown API route", async () => {
    const postRes = await handleApiRequest(
      new Request("https://taronfi.test/api/status", { method: "POST" }),
      {},
    );
    expect(postRes!.status).toBe(405);

    const notFound = await handleApiRequest(
      new Request("https://taronfi.test/api/nope"),
      {},
    );
    expect(notFound!.status).toBe(404);
  });
});
