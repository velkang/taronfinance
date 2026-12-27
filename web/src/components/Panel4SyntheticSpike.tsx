import type { ReactNode } from "react";
import type { ScenariosResponse, StatusResponse } from "../api";
import type { Tone } from "../gates";
import { ExtLink, Panel, Stamp } from "./ui";

interface Panel4Props {
  status: StatusResponse;
  scenarios: ScenariosResponse | null;
}

export const SYNTHETIC_BADGE = "SYNTHETIC REPLAY of R-XLM-001 (USTRY/USDC) scaled to testnet";

interface Phase {
  name: string;
  tone: Tone;
  code: string;
  body: ReactNode;
  foot: ReactNode;
}

export function Panel4SyntheticSpike({ status, scenarios }: Panel4Props) {
  const txs = scenarios?.scenarios.find((s) => s.id === "scenario-4")?.txHashes ?? [];
  const yusdc = status.assets.find((a) => a.key === "yusdcFixture");
  const tx = (needle: string) => txs.find((t) => t.label.toLowerCase().includes(needle));
  const k1 = tx("keeper 1");
  const k2 = tx("keeper 2");
  const fund = tx("funded");
  const staleCode = yusdc?.checkBorrowOk ? "FRESH" : `#${yusdc?.checkBorrowErrorCode ?? 9}`;
  const staleName = yusdc?.checkBorrowOk ? "currently open" : yusdc?.checkBorrowErrorName ?? "SdexSnapshotStale";

  const phases: Phase[] = [
    {
      name: "Healthy quorum",
      tone: "pass",
      code: "APPROVED",
      body: <>2-of-3 keepers align with Reflector and meet the depth floor. <code>DemoLender.borrow</code> executes atomically.</>,
      foot: (
        <>
          {k1 && <ExtLink href={k1.url}>K1</ExtLink>}
          {k2 && <ExtLink href={k2.url}>K2</ExtLink>}
          {fund && <ExtLink href={fund.url}>500 XLM fund</ExtLink>}
        </>
      ),
    },
    {
      name: "100× thin-book spike",
      tone: "fail",
      code: "#10 / #11",
      body: <>MIN bid depth defeats one rogue keeper spoofing depth; spot divergence trips <strong>#11 PriceDeviationTooHigh</strong>.</>,
      foot: <span className="muted">From contract tests · no testnet transaction</span>,
    },
    {
      name: "Stale keeper fail-closed",
      tone: yusdc?.checkBorrowOk ? "pass" : "warn",
      code: staleCode,
      body: <>Past <code>max_snapshot_age_s</code> or 15s future skew, borrowing halts: <strong>{staleName}</strong>.</>,
      foot: <span className="muted">Live testnet state</span>,
    },
  ];

  return (
    <Panel id="panel-4" index="04" kicker="Synthetic spike · Gate 2" title="YieldBlox 100× spike & stale keeper replay">
      <div className="honesty-bar tone-synthetic" data-testid="synthetic-badge">
        <span>{SYNTHETIC_BADGE}</span>
      </div>
      <ol className="phases">
        {phases.map((p) => (
          <li key={p.name} className={`phase tone-${p.tone}`}>
            <div className="timeline-head">
              <span className="timeline-name">{p.name}</span>
              <Stamp tone={p.tone}>{p.code}</Stamp>
            </div>
            <p className="timeline-body">{p.body}</p>
            <div className="timeline-foot">{p.foot}</div>
          </li>
        ))}
      </ol>
      <p className="caveat" data-testid="p4-footnote">
        Single-org demo keepers in P0; <span className="nowrap">R-XLM-012</span> CometDEX excluded from P0.
      </p>
    </Panel>
  );
}
