import { describe, expect, it } from "vitest";
import { deriveGates, DEFAULT_DEPTH_FLOOR_QUOTE } from "./gates";
import type { AssetStatusView, OrderBookResponse, StatusResponse } from "./api";

function asset(partial: Partial<AssetStatusView> & { key: string }): AssetStatusView {
  return {
    label: partial.key,
    token: "C".padEnd(56, "A"),
    attestation: null,
    assertAttestedOk: false,
    snapshots: [],
    ...partial,
  };
}

function status(assets: AssetStatusView[]): StatusResponse {
  return { assets } as unknown as StatusResponse;
}

function book(bidDepthQuote: string, spreadBps = 900): OrderBookResponse {
  return { bidDepthQuote, spreadBps } as unknown as OrderBookResponse;
}

const passingUsdc = asset({
  key: "circleUsdc",
  assertAttestedOk: true,
  attestation: {
    executableKind: "StellarAsset",
    wasmHashHex: null,
    passed: true,
    overallStatus: "Passed",
    checks: [],
    attestedTs: "1",
  },
});

describe("deriveGates", () => {
  it("reports pending everywhere before data arrives", () => {
    const g = deriveGates(null, null);
    expect(g.gate1.tone).toBe("pending");
    expect(g.gate2.tone).toBe("pending");
    expect(g.borrow.tone).toBe("pending");
    expect(g.verdict.answer).toBe("CHECKING");
  });

  it("passes Gate 1 only when the USDC SAC attestation passed and asserts ok", () => {
    const g = deriveGates(status([passingUsdc]), book("0"));
    expect(g.gate1.tone).toBe("pass");
    expect(g.gate1.label).toBe("6/6 PASS");

    const failed = asset({ ...passingUsdc, key: "circleUsdc", assertAttestedOk: false });
    expect(deriveGates(status([failed]), book("0")).gate1.tone).toBe("fail");
  });

  it("marks Gate 2 THIN below the $25,000 buyer limit and DEEP at or above it", () => {
    expect(deriveGates(status([]), book("0")).gate2.label).toBe("THIN");
    expect(deriveGates(status([]), book("0")).gate2.tone).toBe("warn");
    const deep = deriveGates(status([]), book(DEFAULT_DEPTH_FLOOR_QUOTE.toString()));
    expect(deep.gate2.label).toBe("DEEP");
    expect(deep.gate2.tone).toBe("pass");
  });

  it("answers NO with the live error code when the yUSDC market is halted", () => {
    const halted = asset({
      key: "yusdcFixture",
      checkBorrowOk: false,
      checkBorrowErrorCode: 9,
      checkBorrowErrorName: "SdexSnapshotStale",
    });
    const g = deriveGates(status([passingUsdc, halted]), book("0"));
    expect(g.borrow.tone).toBe("fail");
    expect(g.borrow.label).toBe("#9 BLOCKED");
    expect(g.verdict.answer).toBe("NO");
    expect(g.verdict.detail).toContain("SdexSnapshotStale");
  });

  it("answers YES when the yUSDC market check_borrow is open", () => {
    const open = asset({ key: "yusdcFixture", checkBorrowOk: true });
    const g = deriveGates(status([passingUsdc, open]), book("0"));
    expect(g.borrow.tone).toBe("pass");
    expect(g.verdict.answer).toBe("YES");
  });

  it("tolerates a malformed depth string without throwing", () => {
    const g = deriveGates(status([]), book("not-a-number"));
    expect(g.gate2.tone).toBe("warn");
  });
});
