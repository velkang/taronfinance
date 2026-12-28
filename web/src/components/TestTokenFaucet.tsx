import { useState } from "react";
import type { StatusResponse } from "../api";
import { claimTestTokens, type BorrowResult } from "../borrowActions";
import type { NetworkCheckResult } from "../walletGuard";
import { ExtLink } from "./ui";

interface TestTokenFaucetProps {
  status: StatusResponse;
  walletAddress: string | null;
  networkCheck: NetworkCheckResult | null;
}

export function TestTokenFaucet({ status, walletAddress, networkCheck }: TestTokenFaucetProps) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<BorrowResult | null>(null);
  if (!status.contracts.testFaucet) return null;

  const ready = walletAddress !== null && networkCheck !== null && !networkCheck.mismatch;

  async function claim() {
    if (!walletAddress) return;
    setBusy(true);
    setResult(null);
    setResult(await claimTestTokens(status, walletAddress));
    setBusy(false);
  }

  return (
    <div className="faucet">
      <p>
        <strong>No yUSDC yet?</strong> The test loan needs it. Get some free, once a day. It has no real value.
      </p>
      <button type="button" className="btn btn-ghost" onClick={() => void claim()} disabled={busy || !ready}>
        {busy ? "Sending…" : "Get 100 yUSDC"}
      </button>
      {result && (
        <div className={`result tone-${result.kind}`} role="status" aria-live="polite">
          <div className="result-plain">{result.title}</div>
          <div className="result-detail">{result.detail}</div>
          {result.txUrl && <ExtLink href={result.txUrl}>View on stellar.expert</ExtLink>}
        </div>
      )}
    </div>
  );
}
