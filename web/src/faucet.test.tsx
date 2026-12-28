import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { friendlyTxError } from "./borrowActions";
import { WalletStrip } from "./components/WalletStrip";
import { fmtBalance, isMissingAccount } from "./walletBalance";
import { mockStatus } from "./testFixtures";
import { supportsTestnetCheck, verifyTestnetPassphrase } from "./walletGuard";

const WALLET = "GCATBTLD5ZPKNKX6NKMYMXLL4F5TA5CLRNCQ5UQQHYAELASACNOIF6H4";
const testnet = verifyTestnetPassphrase("Test SDF Network ; September 2015");
const mainnet = verifyTestnetPassphrase("Public Global Stellar Network ; September 2015");
const withFaucet = { ...mockStatus, contracts: { ...mockStatus.contracts, testFaucet: "CFAUCET" } };
type StripProps = Parameters<typeof WalletStrip>[0];
const html = (props: Partial<StripProps> = {}) =>
  renderToStaticMarkup(
    <WalletStrip
      status={withFaucet}
      walletAddress={WALLET}
      networkCheck={testnet}
      balances={{ yusdc: 0n, xlm: 100_000_000_000n }}
      needed={1_000_000_000n}
      onChanged={() => undefined}
      {...props}
    />,
  );

describe("WalletStrip", () => {
  it("shows nothing before a testnet wallet connects", () => {
    expect(html({ walletAddress: null, networkCheck: null })).toBe("");
    expect(html({ networkCheck: mainnet })).toBe("");
  });
  it("shows both balances and makes the faucet the main button when yUSDC is short", () => {
    const out = html();
    expect(out).toContain("0 yUSDC");
    expect(out).toContain("10,000 XLM");
    expect(out).toMatch(/btn-primary[^>]*>Get 100 yUSDC/);
    expect(out).toContain("You need yUSDC for this loan");
  });
  it("steps back once the wallet has enough", () => {
    const out = html({ balances: { yusdc: 1_005_000_000n, xlm: 1n } });
    expect(out).toContain("100.5 yUSDC");
    expect(out).not.toContain("You need yUSDC");
    expect(out).not.toContain("btn-primary");
  });
  it("never shows a loading or failed read as zero", () => {
    expect(html({ balances: null })).toContain("Checking");
    expect(html({ balances: { yusdc: null, xlm: null } })).toContain("Couldn&#x27;t read");
    expect(html({ balances: null })).not.toContain("You need yUSDC");
  });
  it("says when the wallet still needs test XLM", () => {
    expect(html({ balances: { yusdc: 0n, xlm: 0n } })).toMatch(/Friendbot/);
  });
  it("keeps the balance but hides the button when there is no faucet", () => {
    const out = html({ status: mockStatus });
    expect(out).toContain("0 yUSDC");
    expect(out).not.toContain("Get 100");
  });
});

describe("fmtBalance", () => {
  it("rounds down, trims zeros and groups thousands", () => {
    expect(fmtBalance(12_345_678_900_000n)).toBe("1,234,567.89");
    expect(fmtBalance(99_999_999n)).toBe("9.99");
    expect(fmtBalance(1n)).toBe("less than 0.01");
    expect(fmtBalance(0n)).toBe("0");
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

describe("isMissingAccount", () => {
  it("recognises only the never-funded error", () => {
    expect(isMissingAccount("HostError: Error(Contract, #6)")).toBe(true);
    expect(isMissingAccount("HostError: Error(Contract, #13)")).toBe(false);
    expect(isMissingAccount("HostError: Error(Contract, #60)")).toBe(false);
  });
});
