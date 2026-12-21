import type { ScenariosResponse, StatusResponse } from "../api";
import { shortAddr } from "../api";
import { ContractLink, ExtLink, Panel, Stamp } from "./ui";

interface Panel1Props {
  status: StatusResponse;
  scenarios: ScenariosResponse | null;
  expanded?: boolean;
}

export function PriorStorageCaveat() {
  return (
    <p className="caveat">
      <strong>Prior-storage caveat (soroban-sdk v30.1.0 <code>address.rs:334-354</code>):</strong>{" "}
      <code>Address::executable()</code> checks bytecode only right before invocation and does
      NOT guarantee storage written before an upgrade.
    </p>
  );
}

export function Panel1Baseline({ status, scenarios, expanded = true }: Panel1Props) {
  const att = status.assets.find((a) => a.key === "circleUsdc")?.attestation;
  const proofTx = scenarios?.scenarios.find((s) => s.id === "scenario-1")?.txHashes[0];
  const checks = att?.checks ?? [];

  return (
    <Panel
      id="panel-1"
      index="01"
      kicker="Baseline · Gate 1"
      title="Circle Testnet USDC SAC — 6-probe baseline"
      aside={<Stamp tone={att?.passed ? "pass" : "fail"}>{att?.passed ? "6/6 #8 PASS" : "FAILED"}</Stamp>}
    >
      <dl className="meta-row">
        <div><dt>Executable</dt><dd className="mono">Executable::{att?.executableKind ?? "StellarAsset"}</dd></div>
        <div><dt>Contract</dt><dd><ContractLink id={status.contracts.circleUsdcSac} /></dd></div>
        {proofTx && (
          <div><dt>Proof tx</dt><dd><ExtLink href={proofTx.url} mono>{shortAddr(proofTx.hash, 8, 5)}</ExtLink></dd></div>
        )}
      </dl>

      <details key={expanded ? "open" : "closed"} className="disclosure" open={expanded}>
        <summary>Probe matrix · {checks.length || 6} checks · transfer / transfer_from / approve × −1 / i128::MIN</summary>
        <div className="table-scroll" tabIndex={0} role="region" aria-labelledby="probe-caption">
          <table className="grid-table">
            <caption id="probe-caption" className="sr-only">Circle testnet USDC SAC negative-amount probe results</caption>
            <thead>
              <tr><th scope="col">Function</th><th scope="col">Amount</th><th scope="col">Observed</th><th scope="col">Status</th></tr>
            </thead>
            <tbody>
              {checks.map((c, idx) => (
                <tr key={`${c.fnName}-${c.testAmount}-${idx}`}>
                  <th scope="row" className="mono" data-label="Function">{c.fnName}</th>
                  <td className="mono" data-label="Amount">{c.testAmount === "-1" ? "-1" : "i128::MIN"}</td>
                  <td className="mono" data-label="Observed">#{c.observedErrCode}</td>
                  <td data-label="Status"><Stamp tone={c.status === "Passed" ? "pass" : "fail"}>{c.status}</Stamp></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>

      <PriorStorageCaveat />
    </Panel>
  );
}
