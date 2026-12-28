import { useState } from "react";
import type { StatusResponse } from "../api";
import { simulateCheckBorrow, submitDemoBorrow, toUnits, type BorrowResult } from "../borrowActions";
import { isWaitingCode, plainReason } from "../loanStatus";
import { useWalletBalances } from "../walletBalance";
import type { NetworkCheckResult } from "../walletGuard";
import { IntegrationSnippet } from "./IntegrationSnippet";
import { ExtLink, Panel } from "./ui";
import { WalletStrip } from "./WalletStrip";

interface BorrowWidgetProps {
  status: StatusResponse;
  walletAddress: string | null;
  networkCheck: NetworkCheckResult | null;
}

/** Why signing is unavailable, or null when the signed borrow may run. Pure for testing. */
export function signingBlockReason(
  walletAddress: string | null,
  networkCheck: NetworkCheckResult | null,
  isDemoLenderCollateral: boolean,
): string | null {
  if (!isDemoLenderCollateral) return "Test loans only work with yUSDC collateral. You can still check a loan for any token here.";
  if (!walletAddress) return "Checking a loan needs no wallet. To take the test loan, connect one that works on Stellar's test network, like Varial (formerly Freighter). You can get free test tokens once connected. MetaMask doesn't yet.";
  if (!networkCheck || networkCheck.mismatch) return "Signing blocked — switch your wallet to Stellar Testnet.";
  return null;
}

function plainResult(result: BorrowResult): string | null {
  if (result.txUrl) return null;
  if (result.kind === "pass") return "Yes, this loan would go through.";
  if (result.code === undefined) return null;
  return isWaitingCode(result.code) ? plainReason(result.code) : `Loan refused. ${plainReason(result.code)}`;
}

function ResultNote({ result }: { result: BorrowResult }) {
  const plain = plainResult(result);
  return (
    <div className={`result tone-${result.kind}`} role="status" aria-live="polite">
      {plain && <div className="result-plain">{plain}</div>}
      <div className="result-title">
        {result.title}
      </div>
      <div className="result-detail">{result.detail}</div>
      {result.txUrl && <ExtLink href={result.txUrl}>View on stellar.expert</ExtLink>}
    </div>
  );
}

export function BorrowWidget({ status, walletAddress, networkCheck }: BorrowWidgetProps) {
  const [token, setToken] = useState(status.contracts.yusdcFixture);
  const [collateral, setCollateral] = useState("100");
  const [debt, setDebt] = useState("10");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<BorrowResult | null>(null);

  const { balances, reload } = useWalletBalances(status, walletAddress);

  const blockReason = signingBlockReason(walletAddress, networkCheck, token === status.contracts.yusdcFixture);

  async function run(kind: "simulate" | "borrow") {
    const col = toUnits(collateral, 1);
    const dbt = toUnits(debt, 0);
    if (col === null || dbt === null) {
      setResult({ kind: "fail", title: "Enter valid amounts", detail: "Collateral must be ≥ 1 and debt ≥ 0 (TaronError #24 InvalidAmount)." });
      return;
    }
    setBusy(true);
    setResult(null);
    const res =
      kind === "simulate"
        ? await simulateCheckBorrow(status, walletAddress ?? status.globalConfig.admin, token, col, dbt)
        : walletAddress && !blockReason
          ? await submitDemoBorrow(status, walletAddress, col, dbt)
          : { kind: "fail" as const, title: "Signing blocked", detail: blockReason ?? "" };
    setResult(res);
    setBusy(false);
    if (kind === "borrow") reload();
  }

  return (
    <div className="split">
      <Panel id="workbench" title="Would this loan go through?">
        <WalletStrip
          key={walletAddress ?? "none"}
          status={status}
          walletAddress={walletAddress}
          networkCheck={networkCheck}
          balances={balances}
          needed={token === status.contracts.yusdcFixture ? toUnits(collateral, 1) : null}
          onChanged={reload}
        />
        <p className="panel-lead">
          Choose what you'd hand over and how much you'd borrow, then check it. To take out the test
          loan for real on the test network, connect a wallet first. It
          pays out in test XLM.
        </p>
        {token === status.contracts.yusdcFixture && (
          <p className="muted small">
            yUSDC is our demo token. We make up its buyer numbers so you can try a loan. The XLM numbers are real test-market data.
          </p>
        )}
        <div className="form-grid">
          <label className="field full">
            <span>Token you hand over</span>
            <select value={token} onChange={(e) => { setToken(e.target.value); setResult(null); }}>
              <option value={status.contracts.yusdcFixture}>yUSDC (our demo token)</option>
              <option value={status.contracts.nativeXlmSac}>XLM (Stellar's own token)</option>
              <option value={status.contracts.circleUsdcSac}>USDC (test version)</option>
              <option value={status.contracts.authFirstFixture}>A token that fails our code check</option>
            </select>
          </label>
          <label className="field">
            <span>Amount you hand over</span>
            <input type="number" min="1" step="1" inputMode="numeric" value={collateral} onChange={(e) => setCollateral(e.target.value)} />
          </label>
          <label className="field">
            <span>Amount you borrow</span>
            <input type="number" min="0" step="1" inputMode="numeric" value={debt} onChange={(e) => setDebt(e.target.value)} />
          </label>
        </div>
        <div className="actions">
          <button type="button" className="btn btn-primary" onClick={() => void run("simulate")} disabled={busy}>
            {busy ? "Working…" : "Check this loan"}
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => void run("borrow")} disabled={busy || blockReason !== null}>
            Take the test loan
          </button>
        </div>
        {blockReason && <p className="muted small">{blockReason}</p>}
        {result && <ResultNote result={result} />}
      </Panel>
      <IntegrationSnippet status={status} />
    </div>
  );
}
