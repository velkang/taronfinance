import type { ScenariosResponse, StatusResponse } from "../api";
import { shortAddr } from "../api";
import { IconCheck, IconExternal, IconLock, IconX } from "./Icons";

interface Panel2Props {
  status: StatusResponse;
  scenarios: ScenariosResponse | null;
}

export function Panel2UpgradeLock({ status, scenarios }: Panel2Props) {
  const yusdc = status.assets.find((a) => a.key === "yusdcFixture");
  const authFirst = status.assets.find((a) => a.key === "authFirstFixture");
  const txs = scenarios?.scenarios.find((s) => s.id === "scenario-2")?.txHashes ?? [];

  const findTx = (needle: string) => txs.find((t) => t.label.toLowerCase().includes(needle));
  const txBad = findTx("yusdc_bad");
  const txPatched = findTx("patched 6/6");
  const txV2 = findTx("upgrade yusdc -> v2");
  const txReattest = findTx("re-attest");
  const txAuthFirst = findTx("auth_first");

  return (
    <div className="proof-block reveal" id="panel-2">
      <div className="proof-block-head">
        <div>
          <h3 className="proof-block-title">Upgrade Lockout &amp; Auth-Order Trap</h3>
          <p className="proof-block-desc">
            Every step executed live on Stellar Testnet. Failed probes persist onchain (
            <code>Ok(att)</code>), a 1-line upgrade immediately revokes approval (<code>#4</code>),
            and auth-first tokens fail closed (<code>#14</code>).
          </p>
        </div>
        <span className="badge badge-fail">R-XLM-013 class</span>
      </div>

      <div className="proof-grid-4">
        <div className="proof-card">
          <div>
            <div className="proof-card-top">
              <span className="proof-card-title">1. yusdc_bad</span>
              <span className="badge badge-fail"><IconX size={11} /> #5</span>
            </div>
            <p className="proof-card-body">
              Negative transfer silently returns <code>Ok(())</code>. Persists{" "}
              <code>passed=false</code> without rollback and blocks borrowing.
            </p>
          </div>
          <div className="proof-card-foot">
            <span className="mono">{shortAddr(status.wasmHashes.yusdcBad, 6, 4)}</span>
            {txBad && (
              <a href={txBad.url} target="_blank" rel="noreferrer" className="ext-link">
                Proof Tx <IconExternal size={11} />
              </a>
            )}
          </div>
        </div>

        <div className="proof-card">
          <div>
            <div className="proof-card-top">
              <span className="proof-card-title">2. yusdc_patched</span>
              <span className="badge badge-pass"><IconCheck size={11} /> #8 PASS</span>
            </div>
            <p className="proof-card-body">
              Validates <code>amount &lt; 0</code> before <code>require_auth()</code> and traps with{" "}
              <code>#8</code>, matching native SAC ordering.
            </p>
          </div>
          <div className="proof-card-foot">
            <span className="mono">{shortAddr(status.wasmHashes.yusdcPatched, 6, 4)}</span>
            {txPatched && (
              <a href={txPatched.url} target="_blank" rel="noreferrer" className="ext-link">
                Proof Tx <IconExternal size={11} />
              </a>
            )}
          </div>
        </div>

        <div className="proof-card">
          <div>
            <div className="proof-card-top">
              <span className="proof-card-title">3. yusdc_v2 upgrade</span>
              <span className="badge badge-warn"><IconLock size={11} /> #4 LOCK</span>
            </div>
            <p className="proof-card-body">
              Changing the WASM hash auto-revokes attestation (<code>WasmHashMismatch</code>). Live:{" "}
              <strong>{yusdc?.attestation?.passed ? "re-attested v2" : "locked"}</strong>.
            </p>
          </div>
          <div className="proof-card-foot">
            <span className="mono">{shortAddr(status.wasmHashes.yusdcV2, 6, 4)}</span>
            <span style={{ display: "inline-flex", gap: 8 }}>
              {txV2 && (
                <a href={txV2.url} target="_blank" rel="noreferrer" className="ext-link">
                  Upgrade <IconExternal size={11} />
                </a>
              )}
              {txReattest && (
                <a href={txReattest.url} target="_blank" rel="noreferrer" className="ext-link">
                  Re-attest <IconExternal size={11} />
                </a>
              )}
            </span>
          </div>
        </div>

        <div className="proof-card">
          <div>
            <div className="proof-card-top">
              <span className="proof-card-title">4. auth_first</span>
              <span className="badge badge-fail">
                <IconLock size={11} /> #{authFirst?.assertAttestedErrorCode ?? 14}
              </span>
            </div>
            <p className="proof-card-body">
              Calls <code>require_auth()</code> before amount checks. Triggers{" "}
              <strong>ProbeInconclusive (#14)</strong> fail-closed.
            </p>
          </div>
          <div className="proof-card-foot">
            <span className="mono">{shortAddr(status.contracts.authFirstFixture, 6, 4)}</span>
            {txAuthFirst && (
              <a href={txAuthFirst.url} target="_blank" rel="noreferrer" className="ext-link">
                Proof Tx <IconExternal size={11} />
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
