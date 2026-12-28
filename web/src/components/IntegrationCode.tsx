import { useState } from "react";
import { Link } from "../router";
import { Panel } from "./ui";

export const INTEGRATION_SNIPPET = `mod taron_guard {
    soroban_sdk::contractimport!(file = "taron_guard.wasm");
}

// In your borrow function, before any tokens move.
// A failed check stops here and undoes the whole loan.
taron_guard::Client::new(&env, &guard).check_borrow(
    &borrower,
    &collateral_token,
    &collateral_amount,
    &debt_quote,
);`;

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

/** The check_borrow sample with a copy button. */
export function CopyableCode() {
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");

  async function handleCopy() {
    setCopyState((await copyText(INTEGRATION_SNIPPET)) ? "copied" : "failed");
    window.setTimeout(() => setCopyState("idle"), 2000);
  }

  return (
    <div className="code">
      <div className="code-head">
        <span className="mono">your lending contract</span>
        <button type="button" className="btn btn-ghost btn-xs" onClick={() => void handleCopy()}>
          {copyState === "copied" ? "Copied" : copyState === "failed" ? "Copy failed" : "Copy"}
        </button>
      </div>
      <pre aria-label="Soroban Rust integration code"><code>{INTEGRATION_SNIPPET}</code></pre>
    </div>
  );
}

/** Short version for Try it. The setup steps live in the developer section. */
export function IntegrationPreview() {
  return (
    <Panel id="integration-preview" title="Add this check to your own app">
      <p className="panel-lead">
        For developers: this Rust code runs the same check inside your lending contract.
      </p>
      <CopyableCode />
      <div className="actions">
        <Link to="/developers/code" className="btn btn-ghost">Show the full steps</Link>
      </div>
    </Panel>
  );
}
