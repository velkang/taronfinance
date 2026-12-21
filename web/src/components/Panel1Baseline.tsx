import type { ScenariosResponse, StatusResponse } from "../api";
import { shortAddr } from "../api";
import { IconCheck, IconChevron, IconExternal } from "./Icons";

interface Panel1Props {
  status: StatusResponse;
  scenarios: ScenariosResponse | null;
  expanded?: boolean;
}

export function Panel1Baseline({ status, scenarios, expanded = false }: Panel1Props) {
  const usdc = status.assets.find((a) => a.key === "circleUsdc");
  const att = usdc?.attestation;
  const sc1 = scenarios?.scenarios.find((s) => s.id === "scenario-1");

  return (
    <div id="panel-1" style={{ marginTop: 32 }}>
      <div className="proof-block-head" style={{ marginBottom: 14 }}>
        <div>
          <h3 className="proof-block-title">Circle Testnet USDC SAC — 6-Probe Baseline</h3>
          <p className="proof-block-desc">
            Native <code>Executable::{att?.executableKind ?? "StellarAsset"}</code> contract{" "}
            <a
              href={`https://stellar.expert/explorer/testnet/contract/${status.contracts.circleUsdcSac}`}
              target="_blank"
              rel="noreferrer"
              className="ext-link mono"
            >
              {shortAddr(status.contracts.circleUsdcSac, 6, 4)} <IconExternal size={11} />
            </a>
            {sc1?.txHashes[0] && (
              <>
                {" · Proof tx "}
                <a
                  href={sc1.txHashes[0].url}
                  target="_blank"
                  rel="noreferrer"
                  className="ext-link mono"
                >
                  {shortAddr(sc1.txHashes[0].hash, 8, 5)} <IconExternal size={11} />
                </a>
              </>
            )}
          </p>
        </div>
        <span className={`badge ${att?.passed ? "badge-pass" : "badge-fail"}`}>
          <IconCheck size={12} /> {att?.passed ? "6/6 #8 PASS" : "FAILED"}
        </span>
      </div>

      <details className="disclosure" open={expanded}>
        <summary>
          <IconChevron size={15} className="chev" />
          <span>Inspect all {att?.checks.length ?? 6} Gate 1 probe results</span>
        </summary>
        <div className="disclosure-body">
          <div
            className="table-wrapper"
            tabIndex={0}
            role="region"
            aria-labelledby="probe-table-caption"
          >
            <table className="data-table probe-table">
              <caption id="probe-table-caption" className="sr-only">
                Circle testnet USDC SAC negative-amount probe results
              </caption>
              <thead>
                <tr>
                  <th scope="col">Function</th>
                  <th scope="col">Test Amount</th>
                  <th scope="col">Observed Error</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {(att?.checks ?? []).map((c, idx) => (
                  <tr key={`${c.fnName}-${c.testAmount}-${idx}`}>
                    <th scope="row" className="mono">{c.fnName}</th>
                    <td className="mono">{c.testAmount === "-1" ? "-1" : "i128::MIN"}</td>
                    <td className="mono">#{c.observedErrCode}</td>
                    <td>
                      <span className={`badge ${c.status === "Passed" ? "badge-pass" : "badge-fail"}`}>
                        {c.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </details>

      <div className="note">
        <strong>Prior-storage caveat (<code>soroban-sdk v30.1.0 address.rs:334-354</code>):</strong>{" "}
        <code>Address::executable()</code> checks bytecode only right before invocation and does
        NOT guarantee storage written before an upgrade.
      </div>
    </div>
  );
}
