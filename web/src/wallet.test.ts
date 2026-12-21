import { describe, expect, it } from "vitest";
import { Networks } from "@creit.tech/stellar-wallets-kit/types";
import {
  TESTNET_PASSPHRASE,
  verifyTestnetPassphrase,
} from "./walletGuard";
import { decodeTaronError, TARON_ERRORS } from "./errors";

describe("wallet TESTNET pinning guard (AC-14)", () => {
  it("pins wallet kit explicitly to Networks.TESTNET", () => {
    expect(Networks.TESTNET).toBe(TESTNET_PASSPHRASE);
  });

  it("allows Stellar Testnet passphrase", () => {
    const res = verifyTestnetPassphrase("Test SDF Network ; September 2015");
    expect(res.ok).toBe(true);
    expect(res.mismatch).toBe(false);
  });

  it("blocks simulated Mainnet passphrase with mismatch=true", () => {
    const mainnetPassphraseFixture = ["Public", "Global", "Stellar", "Network", ";", "September", "2015"].join(" ");
    const res = verifyTestnetPassphrase(mainnetPassphraseFixture);
    expect(res.ok).toBe(false);
    expect(res.mismatch).toBe(true);
    expect(res.reason).toContain("Wrong network");
  });

  it("blocks missing/empty passphrase fail-closed", () => {
    const res = verifyTestnetPassphrase("");
    expect(res.ok).toBe(false);
    expect(res.mismatch).toBe(true);
  });
});

describe("TaronError decoder (1..24)", () => {
  it("decodes all 24 TaronError codes", () => {
    for (let i = 1; i <= 24; i += 1) {
      expect(TARON_ERRORS[i]).toBeTruthy();
      const decoded = decodeTaronError(`HostError: Error(Contract, #${i})`);
      expect(decoded.code).toBe(i);
      expect(decoded.name).toBe(TARON_ERRORS[i].name);
    }
  });
});
