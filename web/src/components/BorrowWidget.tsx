import { useState } from "react";
import {
  Address,
  Contract,
  Networks,
  TransactionBuilder,
  nativeToScVal,
  rpc,
} from "@stellar/stellar-sdk";
import { decodeTaronError } from "../errors";
import type { NetworkCheckResult } from "../walletGuard";
import type { StatusResponse } from "../api";

interface BorrowWidgetProps {
  status: StatusResponse;
  walletAddress: string | null;
  networkCheck: NetworkCheckResult | null;
  defaultCollateralToken: string;
  label: string;
}

export function BorrowWidget({
  status,
  walletAddress,
  networkCheck,
  defaultCollateralToken,
  label,
}: BorrowWidgetProps) {
  const [collateral, setCollateral] = useState("100");
  const [debt, setDebt] = useState("10");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{
    kind: "pass" | "fail";
    title: string;
    detail: string;
    txUrl?: string;
  } | null>(null);

  const signingBlocked = !walletAddress || !networkCheck || networkCheck.mismatch;

  async function runSimulate() {
    setBusy(true);
    setResult(null);
    try {
      const colUnits = BigInt(Math.max(1, Math.floor(Number(collateral) || 1))) * 10_000_000n;
      const debtUnits = BigInt(Math.max(0, Math.floor(Number(debt) || 0))) * 10_000_000n;
      const server = new rpc.Server(status.rpcUrl);
      const src = walletAddress ?? status.globalConfig.admin;
      const account = await server.getAccount(src);
      const guard = new Contract(status.contracts.taronGuard);
      const tx = new TransactionBuilder(account, {
        fee: "100",
        networkPassphrase: Networks.TESTNET,
      })
        .addOperation(
          guard.call(
            "check_borrow",
            new Address(src).toScVal(),
            new Address(defaultCollateralToken).toScVal(),
            nativeToScVal(colUnits, { type: "i128" }),
            nativeToScVal(debtUnits, { type: "i128" }),
          ),
        )
        .setTimeout(30)
        .build();

      const sim = await server.simulateTransaction(tx);
      if (rpc.Api.isSimulationError(sim)) {
        const dec = decodeTaronError(sim.error);
        setResult({
          kind: "fail",
          title: `REVERT #${dec.code ?? "?"} (${dec.name}) — Balances strictly unchanged`,
          detail: dec.message,
        });
      } else {
        setResult({
          kind: "pass",
          title: "check_borrow APPROVED (read-only simulation)",
          detail: "All Gate 1 + Gate 2 checks passed for the entered amounts.",
        });
      }
    } catch (err) {
      const dec = decodeTaronError(err instanceof Error ? err.message : String(err));
      setResult({
        kind: "fail",
        title: `Simulation failed (${dec.name})`,
        detail: dec.message,
      });
    } finally {
      setBusy(false);
    }
  }

  async function runWalletBorrow() {
    if (signingBlocked || !walletAddress) return;
    setBusy(true);
    setResult(null);
    try {
      const colUnits = BigInt(Math.max(1, Math.floor(Number(collateral) || 1))) * 10_000_000n;
      const debtUnits = BigInt(Math.max(0, Math.floor(Number(debt) || 0))) * 10_000_000n;
      const server = new rpc.Server(status.rpcUrl);
      const account = await server.getAccount(walletAddress);
      const lender = new Contract(status.contracts.demoLender);
      const tx = new TransactionBuilder(account, {
        fee: "10000",
        networkPassphrase: Networks.TESTNET,
      })
        .addOperation(
          lender.call(
            "borrow",
            new Address(walletAddress).toScVal(),
            nativeToScVal(colUnits, { type: "i128" }),
            nativeToScVal(debtUnits, { type: "i128" }),
          ),
        )
        .setTimeout(60)
        .build();

      const prepared = await server.prepareTransaction(tx);
      const { signTestnetXdr } = await import("../wallet");
      const signedXdr = await signTestnetXdr(prepared.toXDR(), walletAddress);
      const signedTx = TransactionBuilder.fromXDR(signedXdr, Networks.TESTNET);
      const sent = await server.sendTransaction(signedTx);

      if (sent.status === "ERROR") {
        const dec = decodeTaronError(JSON.stringify(sent.errorResult ?? sent));
        setResult({
          kind: "fail",
          title: `Rejected (${dec.name}) — Balances strictly unchanged`,
          detail: dec.message,
        });
        return;
      }

      setResult({
        kind: "pass",
        title: "Submitted to Stellar Testnet",
        detail: `Tx hash: ${sent.hash}`,
        txUrl: `${status.explorerBase}/${sent.hash}`,
      });
    } catch (err) {
      const dec = decodeTaronError(err instanceof Error ? err.message : String(err));
      setResult({
        kind: "fail",
        title: dec.code ? `REVERT #${dec.code} (${dec.name})` : "Borrow blocked / cancelled",
        detail: dec.message,
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="widget-box">
      <div style={{ fontWeight: 700, fontSize: 13 }}>{label}</div>
      <div className="widget-row">
        <div className="field">
          <label htmlFor={`col-${label}`}>Collateral</label>
          <input
            id={`col-${label}`}
            type="number"
            min="1"
            value={collateral}
            onChange={(e) => setCollateral(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor={`debt-${label}`}>Debt Quote</label>
          <input
            id={`debt-${label}`}
            type="number"
            min="0"
            value={debt}
            onChange={(e) => setDebt(e.target.value)}
          />
        </div>
        <button type="button" className="btn btn-secondary" onClick={runSimulate} disabled={busy}>
          {busy ? "Running…" : "Simulate check_borrow"}
        </button>
        <button
          type="button"
          className="btn"
          onClick={runWalletBorrow}
          disabled={busy || signingBlocked}
          title={
            !walletAddress
              ? "Connect a Testnet wallet to sign"
              : networkCheck?.mismatch
                ? "Wrong network — switch Freighter to Stellar Testnet"
                : "Sign atomic DemoLender.borrow on Testnet"
          }
        >
          Try Borrow (DemoLender)
        </button>
      </div>
      {signingBlocked && (
        <div style={{ marginTop: 8, fontSize: 12, color: "var(--text-subtle)" }}>
          {!walletAddress
            ? "Read-only simulation works with zero wallet. Connect Freighter on Testnet to submit a signed DemoLender transaction."
            : "Signing disabled — switch Freighter to Stellar Testnet."}
        </div>
      )}
      {result && (
        <div className={`callout ${result.kind === "pass" ? "callout-pass" : "callout-fail"}`}>
          <strong>{result.title}</strong>
          <div style={{ marginTop: 2 }}>{result.detail}</div>
          {result.txUrl && (
            <div style={{ marginTop: 4 }}>
              <a href={result.txUrl} target="_blank" rel="noreferrer">
                View transaction on stellar.expert ↗
              </a>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
