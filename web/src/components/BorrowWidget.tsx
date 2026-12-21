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
import { shortAddr, type StatusResponse } from "../api";
import { IconCheck, IconCopy, IconExternal, IconLock, IconX } from "./Icons";

interface BorrowWidgetProps {
  status: StatusResponse;
  walletAddress: string | null;
  networkCheck: NetworkCheckResult | null;
}

export function BorrowWidget({
  status,
  walletAddress,
  networkCheck,
}: BorrowWidgetProps) {
  const [selectedToken, setSelectedToken] = useState(status.contracts.yusdcFixture);
  const [collateral, setCollateral] = useState("100");
  const [debt, setDebt] = useState("10");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [result, setResult] = useState<{
    kind: "pass" | "fail";
    title: string;
    detail: string;
    txUrl?: string;
  } | null>(null);

  const signingBlocked = !walletAddress || !networkCheck || networkCheck.mismatch;
  const isDemoLenderCollateral = selectedToken === status.contracts.yusdcFixture;

  const snippet = `// Invoke right before transfers (address.rs:334-354 callee rule)
let decision = guard.check_borrow(
    &borrower,
    &collateral_token,
    &collateral_amount,
    &debt_quote,
)?;
// Transfers only execute if both Gate 1 & Gate 2 pass.`;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable in restricted context
    }
  }

  async function runSimulate() {
    setBusy(true);
    setResult(null);
    try {
      const colNum = Number(collateral);
      const debtNum = Number(debt);
      if (!Number.isFinite(colNum) || colNum <= 0) {
        setResult({
          kind: "fail",
          title: "Enter a positive collateral amount",
          detail: "Collateral must be greater than 0 (TaronError #24 InvalidAmount).",
        });
        return;
      }
      const colUnits = BigInt(Math.max(1, Math.floor(colNum))) * 10_000_000n;
      const debtUnits = BigInt(Math.max(0, Math.floor(Number.isFinite(debtNum) ? debtNum : 0))) * 10_000_000n;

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
            new Address(selectedToken).toScVal(),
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
          title: `REVERT #${dec.code ?? "?"} (${dec.name})`,
          detail: `${dec.message} No balances moved.`,
        });
      } else {
        setResult({
          kind: "pass",
          title: "check_borrow APPROVED (read-only simulation)",
          detail: "All Gate 1 and Gate 2 safety checks passed for these amounts.",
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
          title: `Rejected (${dec.name})`,
          detail: `${dec.message} Balances remain unchanged.`,
        });
        return;
      }

      setResult({
        kind: "pass",
        title: "Submitted to Stellar Testnet",
        detail: `Transaction hash: ${sent.hash}`,
        txUrl: `${status.explorerBase}/${sent.hash}`,
      });
    } catch (err) {
      const dec = decodeTaronError(err instanceof Error ? err.message : String(err));
      setResult({
        kind: "fail",
        title: dec.code ? `REVERT #${dec.code} (${dec.name})` : "Borrow blocked or cancelled",
        detail: dec.message,
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="band band-ink" id="workbench" aria-labelledby="workbench-title">
      <div className="container workbench-split">
        <div className="dark-panel">
          <h2 id="workbench-title" className="section-title" style={{ fontSize: "1.65rem" }}>
            Try check_borrow Live
          </h2>
          <p className="section-lead" style={{ fontSize: 14, marginTop: 8 }}>
            Simulate any registered testnet asset with zero wallet, or connect Freighter on Testnet
            to sign an atomic <code>DemoLender.borrow</code> transaction.
          </p>

          <div className="dark-field-grid">
            <div className="dark-field full">
              <label htmlFor="wb-asset">Collateral Asset</label>
              <select
                id="wb-asset"
                value={selectedToken}
                onChange={(e) => {
                  setSelectedToken(e.target.value);
                  setResult(null);
                }}
              >
                <option value={status.contracts.yusdcFixture}>yUSDC Fixture (v2 · DemoLender)</option>
                <option value={status.contracts.nativeXlmSac}>Native XLM SAC</option>
                <option value={status.contracts.circleUsdcSac}>Circle Testnet USDC SAC</option>
                <option value={status.contracts.authFirstFixture}>Auth-First Fixture (expected #14)</option>
              </select>
            </div>

            <div className="dark-field">
              <label htmlFor="wb-collateral">Collateral Amount</label>
              <input
                id="wb-collateral"
                type="number"
                min="1"
                step="1"
                inputMode="numeric"
                value={collateral}
                onChange={(e) => setCollateral(e.target.value)}
              />
            </div>

            <div className="dark-field">
              <label htmlFor="wb-debt">Debt Quote</label>
              <input
                id="wb-debt"
                type="number"
                min="0"
                step="1"
                inputMode="numeric"
                value={debt}
                onChange={(e) => setDebt(e.target.value)}
              />
            </div>
          </div>

          <div className="dark-actions">
            <button type="button" className="btn btn-primary-dark" onClick={runSimulate} disabled={busy}>
              {busy ? "Simulating…" : "Simulate check_borrow"}
            </button>
            <button
              type="button"
              className="btn btn-outline-dark"
              onClick={runWalletBorrow}
              disabled={busy || signingBlocked || !isDemoLenderCollateral}
            >
              <IconLock size={14} /> Try Borrow (DemoLender)
            </button>
          </div>

          {(signingBlocked || !isDemoLenderCollateral) && (
            <div style={{ marginTop: 12, fontSize: 12, color: "var(--ink-subtle)" }}>
              {!isDemoLenderCollateral
                ? "Signed DemoLender.borrow is wired to yUSDC collateral; simulation runs on all 4 assets."
                : !walletAddress
                  ? "Connect Freighter on Testnet in the top bar to sign. Simulation needs zero wallet."
                  : "Signing blocked — switch Freighter to Stellar Testnet."}
            </div>
          )}

          {result && (
            <div
              className={`note ${result.kind === "pass" ? "note-dark-pass" : "note-dark-fail"}`}
              role="status"
              aria-live="polite"
            >
              <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 700 }}>
                {result.kind === "pass" ? <IconCheck size={14} /> : <IconX size={14} />}
                {result.title}
              </div>
              <div style={{ marginTop: 3 }}>{result.detail}</div>
              {result.txUrl && (
                <div style={{ marginTop: 6 }}>
                  <a
                    href={result.txUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="ext-link"
                    style={{ color: "#fff", textDecoration: "underline" }}
                  >
                    View on stellar.expert <IconExternal size={12} />
                  </a>
                </div>
              )}
            </div>
          )}
        </div>

        <div>
          <h2 className="section-title" style={{ fontSize: "1.65rem" }}>
            Integrate in 3 lines of Rust
          </h2>
          <p className="section-lead" style={{ fontSize: 14.5 }}>
            Drop <code>TaronGuard</code> directly in front of your Soroban lending pool&apos;s
            transfer calls. Any failed attestation, upgrade mismatch, stale snapshot, or thin book
            aborts atomically.
          </p>

          <div className="code-shell">
            <div className="code-shell-head">
              <span>contracts/demo_lender/src/lib.rs</span>
              <button
                type="button"
                className="btn btn-outline-dark btn-sm"
                style={{ minHeight: 28, padding: "0 10px", fontSize: 12 }}
                onClick={() => void handleCopy()}
              >
                {copied ? <IconCheck size={12} /> : <IconCopy size={12} />}
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
            <pre className="dark-code-block" aria-label="Soroban Rust integration snippet">
              <code>
                <span className="dark-code-cm">{"// Right before transfers (address.rs:334-354)\n"}</span>
                <span className="dark-code-kw">let</span> decision = guard.<span className="dark-code-fn">check_borrow</span>({"\n"}
                {"    &borrower,\n"}
                {"    &collateral_token,\n"}
                {"    &collateral_amount,\n"}
                {"    &debt_quote,\n"}
                {")?;\n"}
                <span className="dark-code-cm">{"// Transfers run only if both gates pass."}</span>
              </code>
            </pre>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
              gap: 12,
              marginTop: 18,
            }}
          >
            <a
              href={`https://stellar.expert/explorer/testnet/contract/${status.contracts.taronGuard}`}
              target="_blank"
              rel="noreferrer"
              className="plate-asset"
              style={{ padding: "12px 14px", textDecoration: "none" }}
            >
              <div>
                <div style={{ fontSize: 11, color: "var(--ink-subtle)" }}>TaronGuard (Testnet)</div>
                <strong className="mono" style={{ fontSize: 12.5 }}>
                  {shortAddr(status.contracts.taronGuard, 8, 6)}
                </strong>
              </div>
              <IconExternal size={13} />
            </a>
            <a
              href={`https://stellar.expert/explorer/testnet/contract/${status.contracts.demoLender}`}
              target="_blank"
              rel="noreferrer"
              className="plate-asset"
              style={{ padding: "12px 14px", textDecoration: "none" }}
            >
              <div>
                <div style={{ fontSize: 11, color: "var(--ink-subtle)" }}>DemoLender (Testnet)</div>
                <strong className="mono" style={{ fontSize: 12.5 }}>
                  {shortAddr(status.contracts.demoLender, 8, 6)}
                </strong>
              </div>
              <IconExternal size={13} />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
