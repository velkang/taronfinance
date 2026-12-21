import type { ReactNode } from "react";
import type { ScenariosResponse, StatusResponse } from "../api";
import { shortAddr } from "../api";
import type { Tone } from "../gates";
import { ExtLink, Panel, Stamp } from "./ui";

interface Panel2Props {
  status: StatusResponse;
  scenarios: ScenariosResponse | null;
}

interface Step {
  name: string;
  tone: Tone;
  code: string;
  body: ReactNode;
  ref: string;
  links: Array<{ label: string; url: string }>;
}

export function Panel2UpgradeLock({ status, scenarios }: Panel2Props) {
  const yusdc = status.assets.find((a) => a.key === "yusdcFixture");
  const authFirst = status.assets.find((a) => a.key === "authFirstFixture");
  const txs = scenarios?.scenarios.find((s) => s.id === "scenario-2")?.txHashes ?? [];
  const link = (needle: string, label: string) => {
    const t = txs.find((x) => x.label.toLowerCase().includes(needle));
    return t ? [{ label, url: t.url }] : [];
  };

  const steps: Step[] = [
    {
      name: "yusdc_bad",
      tone: "fail",
      code: "#5",
      body: <>Negative transfer silently returns <code>Ok(())</code>. Persists <code>passed: false</code> without rollback and blocks borrowing.</>,
      ref: shortAddr(status.wasmHashes.yusdcBad, 8, 6),
      links: link("yusdc_bad", "Proof tx"),
    },
    {
      name: "yusdc_patched",
      tone: "pass",
      code: "#8 PASS",
      body: <>Validates amount &lt; 0 before <code>require_auth()</code> and traps with #8, matching native SAC ordering.</>,
      ref: shortAddr(status.wasmHashes.yusdcPatched, 8, 6),
      links: link("patched 6/6", "Proof tx"),
    },
    {
      name: "yusdc_v2 upgrade",
      tone: "warn",
      code: "#4 LOCK",
      body: <>A new WASM hash revokes the attestation (<code>WasmHashMismatch</code>). Live state: <strong>{yusdc?.attestation?.passed ? "re-attested v2" : "locked"}</strong>.</>,
      ref: shortAddr(status.wasmHashes.yusdcV2, 8, 6),
      links: [...link("upgrade yusdc -> v2", "Upgrade"), ...link("re-attest", "Re-attest")],
    },
    {
      name: "auth_first_fixture",
      tone: "fail",
      code: `#${authFirst?.assertAttestedErrorCode ?? 14}`,
      body: <>Calls <code>require_auth()</code> before amount checks → <strong>ProbeInconclusive (#14)</strong>, fail-closed.</>,
      ref: shortAddr(status.contracts.authFirstFixture, 8, 6),
      links: link("auth_first", "Proof tx"),
    },
  ];

  return (
    <Panel
      id="panel-2"
      index="02"
      kicker="Upgrade lock · Gate 1"
      title="Upgrade lockout & auth-order trap"
      aside={<Stamp tone="info">R-XLM-013 class</Stamp>}
    >
      <p className="panel-lead">
        Every step ran live on Stellar Testnet. Failed probes persist onchain, a one-line upgrade
        revokes approval (#4), and auth-first tokens fail closed (#14).
      </p>
      <ol className="timeline">
        {steps.map((s, i) => (
          <li key={s.name} className={`timeline-step tone-${s.tone}`}>
            <div className="timeline-head">
              <span className="timeline-n mono">{i + 1}</span>
              <span className="timeline-name mono">{s.name}</span>
              <Stamp tone={s.tone}>{s.code}</Stamp>
            </div>
            <p className="timeline-body">{s.body}</p>
            <div className="timeline-foot">
              <span className="mono muted">{s.ref}</span>
              {s.links.map((l) => <ExtLink key={l.label} href={l.url}>{l.label}</ExtLink>)}
            </div>
          </li>
        ))}
      </ol>
    </Panel>
  );
}
