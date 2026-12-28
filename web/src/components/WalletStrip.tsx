import { useState } from "react";
import type { StatusResponse } from "../api";
import { claimTestTokens, type BorrowResult } from "../borrowActions";
import { fmtBalance, type WalletBalances } from "../walletBalance";
import type { NetworkCheckResult } from "../walletGuard";
import { ExtLink } from "./ui";

interface WalletStripProps {
  status: StatusResponse;
  walletAddress: string | null;
  networkCheck: NetworkCheckResult | null;
  /** null while loading. */
  balances: WalletBalances | null;
  /** yUSDC the current loan would hand over, or null when it doesn't use yUSDC. */
  needed: bigint | null;
  onChanged: () => void;
}

function Amount({ value, unit }: { value: bigint | null; unit: string }) {
  return <span>{value === null ? `Couldn't read ${unit}` : `${fmtBalance(value)} ${unit}`}</span>;
}

/** What the connected wallet holds, with a way to get what's missing. */
export function WalletStrip({ status, walletAddress, networkCheck, balances, needed, onChanged }: WalletStripProps) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<BorrowResult | null>(null);
  if (!walletAddress || !networkCheck || networkCheck.mismatch) return null;

  const unfunded = balances?.xlm === 0n;
  const yusdc = balances?.yusdc ?? null;
  const short = needed !== null && yusdc !== null && yusdc < needed;

  async function claim(wallet: string) {
    setBusy(true);
    setResult(null);
    setResult(await claimTestTokens(status, wallet));
    setBusy(false);
    onChanged();
  }

  return (
    <section className="wallet-strip" aria-label="Your wallet">
      <div className="wallet-row">
        <div>
          <div className="wallet-label">In your wallet</div>
          <div className="wallet-amounts" aria-live="polite">
            {balances ? (
              <>
                <Amount value={balances.yusdc} unit="yUSDC" />
                <Amount value={balances.xlm} unit="XLM" />
              </>
            ) : (
              <span>Checking…</span>
            )}
          </div>
        </div>
        {status.contracts.testFaucet && (
          <button
            type="button"
            className={`btn ${short ? "btn-primary" : "btn-ghost"}`}
            onClick={() => void claim(walletAddress)}
            disabled={busy || unfunded}
          >
            {busy ? "Sending…" : "Get 100 yUSDC"}
          </button>
        )}
      </div>
      {unfunded ? (
        <p className="wallet-hint">
          This wallet has no test XLM, which pays the network fees.{" "}
          <ExtLink href={`https://friendbot.stellar.org/?addr=${walletAddress}`}>Get some free from Friendbot</ExtLink>, then come back here.
        </p>
      ) : (
        short && <p className="wallet-hint">You need yUSDC for this loan. It's free here once a day and has no real value.</p>
      )}
      {result && (
        <div className={`result tone-${result.kind}`} role="status" aria-live="polite">
          <div className="result-plain">{result.title}</div>
          <div className="result-detail">{result.detail}</div>
          {result.txUrl && <ExtLink href={result.txUrl}>View on stellar.expert</ExtLink>}
        </div>
      )}
    </section>
  );
}
