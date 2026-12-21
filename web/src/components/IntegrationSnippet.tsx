import { useState } from "react";
import type { StatusResponse } from "../api";
import { ContractLink, Panel } from "./ui";

export const INTEGRATION_SNIPPET = `// Right before transfers (address.rs:334-354 callee rule)
let decision = guard.check_borrow(
    &borrower,
    &collateral_token,
    &collateral_amount,
    &debt_quote,
)?;
// Transfers run only if both gates pass.`;

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to the legacy path
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export function IntegrationSnippet({ status }: { status: StatusResponse }) {
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");

  async function handleCopy() {
    setCopyState((await copyText(INTEGRATION_SNIPPET)) ? "copied" : "failed");
    window.setTimeout(() => setCopyState("idle"), 2000);
  }

  return (
    <Panel id="integrate-snippet" kicker="For pool curators" title="Integrate in 3 lines of Rust">
      <p className="panel-lead">
        Put <code>TaronGuard</code> in front of your Soroban pool&apos;s transfer calls. A failed
        attestation, upgrade mismatch, stale snapshot or thin book aborts the whole borrow.
      </p>
      <div className="code">
        <div className="code-head">
          <span className="mono">contracts/demo_lender/src/lib.rs</span>
          <button type="button" className="btn btn-ghost btn-xs" onClick={() => void handleCopy()}>
            {copyState === "copied" ? "Copied" : copyState === "failed" ? "Copy failed" : "Copy"}
          </button>
        </div>
        <pre aria-label="Soroban Rust integration snippet"><code>{INTEGRATION_SNIPPET}</code></pre>
      </div>
      <dl className="kv-grid">
        <div className="kv"><dt>TaronGuard</dt><dd><ContractLink id={status.contracts.taronGuard} head={8} tail={6} /></dd></div>
        <div className="kv"><dt>DemoLender</dt><dd><ContractLink id={status.contracts.demoLender} head={8} tail={6} /></dd></div>
      </dl>
    </Panel>
  );
}
