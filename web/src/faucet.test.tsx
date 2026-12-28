import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { friendlyTxError } from "./borrowActions";
import { TestTokenFaucet } from "./components/TestTokenFaucet";
import { mockStatus } from "./testFixtures";
import { supportsTestnetCheck, verifyTestnetPassphrase } from "./walletGuard";

const WALLET = "GCATBTLD5ZPKNKX6NKMYMXLL4F5TA5CLRNCQ5UQQHYAELASACNOIF6H4";
const testnet = verifyTestnetPassphrase("Test SDF Network ; September 2015");
const mainnet = verifyTestnetPassphrase("Public Global Stellar Network ; September 2015");
const withFaucet = { ...mockStatus, contracts: { ...mockStatus.contracts, testFaucet: "CFAUCET" } };
const html = (props: Partial<Parameters<typeof TestTokenFaucet>[0]> = {}) =>
  renderToStaticMarkup(<TestTokenFaucet status={withFaucet} walletAddress={WALLET} networkCheck={testnet} {...props} />);

describe("TestTokenFaucet", () => {
  it("stays hidden until the faucet contract is deployed", () => {
    expect(html({ status: mockStatus })).toBe("");
  });
  it("offers tokens to a connected testnet wallet", () => {
    expect(html()).toContain("Get 100 yUSDC");
    expect(html()).not.toContain("disabled");
  });
  it("is disabled without a wallet or on mainnet", () => {
    expect(html({ walletAddress: null, networkCheck: null })).toContain("disabled");
    expect(html({ networkCheck: mainnet })).toContain("disabled");
  });
});

describe("friendlyTxError", () => {
  it("explains faucet refusals in plain words", () => {
    expect(friendlyTxError("HostError: Error(Contract, #101)")).toMatch(/once a day/);
    expect(friendlyTxError("HostError: Error(Contract, #102)")).toMatch(/run out/);
  });
  it("explains an unfunded account and leaves other errors alone", () => {
    expect(friendlyTxError(`Account not found: ${WALLET}`)).toMatch(/Friendbot/);
    expect(friendlyTxError("Error(Contract, #9)")).toBeNull();
  });
});

describe("supportsTestnetCheck", () => {
  it("offers Varial (formerly Freighter) but not wallets that can't prove they're on testnet", () => {
    expect(supportsTestnetCheck({ productId: "varial" })).toBe(true);
    for (const productId of ["metamask", "MetaMask", "albedo", "xbull", "lobstr", "hana", "rabet", "onekey"]) {
      expect(supportsTestnetCheck({ productId })).toBe(false);
    }
  });
});
