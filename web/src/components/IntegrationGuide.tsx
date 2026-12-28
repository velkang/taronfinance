import { useState } from "react";
import type { StatusResponse } from "../api";
import { REPO_URL } from "../developerTabs";
import { ContractLink, ExtLink, Panel } from "./ui";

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

const STEPS = [
  {
    title: "Build the contract",
    body: <>Clone the repo and run <code>./scripts/rebuild.sh</code>. It writes <code>artifacts/wasm/taron_guard.wasm</code>. Copy that file into your lending contract&apos;s crate.</>,
  },
  {
    title: "Deploy your own guard",
    body: <>Deploy the file and call <code>init</code> with your admin, your price reporters, and how many of them must agree.</>,
  },
  {
    title: "Add each collateral token",
    body: <>Call <code>upsert_asset</code> to set its price source, the minimum buyers, how old prices can be, and the most someone can borrow against it.</>,
  },
  {
    title: "Test the token",
    body: <>Call <code>probe_and_attest</code>. Do it again whenever the token&apos;s code changes. Until then, loans against it are refused.</>,
  },
  {
    title: "Keep prices fresh",
    body: <>Have each reporter call <code>submit_depth_snapshot</code> before the last one expires. Our demo reports every 2 minutes, with a 5-minute limit.</>,
  },
  {
    title: "Check every loan",
    body: <>Call <code>check_borrow</code> with the code below. Pass the debt as a US dollar value with 7 decimals, not an amount of the token being borrowed.</>,
  },
];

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

function CopyableCode() {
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

export function IntegrationGuide({ status }: { status: StatusResponse }) {
  return (
    <Panel id="integration" title="Add TaronGuard to your lending contract">
      <ol className="steps">
        {STEPS.map((step) => (
          <li key={step.title}>
            <h3>{step.title}</h3>
            <p>{step.body}</p>
          </li>
        ))}
      </ol>
      <CopyableCode />
      <p className="panel-lead">
        For a working example, see{" "}
        <ExtLink href={`${REPO_URL}/blob/main/contracts/demo_lender/src/lib.rs`}>our demo lender&apos;s source</ExtLink>.
        TaronGuard hasn&apos;t been audited, so use it on testnet only.
      </p>
      <dl className="kv-grid">
        <div className="kv"><dt>TaronGuard on testnet</dt><dd><ContractLink id={status.contracts.taronGuard} head={8} tail={6} /></dd></div>
        <div className="kv"><dt>DemoLender on testnet</dt><dd><ContractLink id={status.contracts.demoLender} head={8} tail={6} /></dd></div>
      </dl>
    </Panel>
  );
}
