import type { ScenariosResponse, StatusResponse } from "../api";
import { IconAlert, IconCheck, IconExternal, IconLock, IconX } from "./Icons";

interface Panel4Props {
  status: StatusResponse;
  scenarios: ScenariosResponse | null;
}

export function Panel4SyntheticSpike({ status, scenarios }: Panel4Props) {
  const sc4 = scenarios?.scenarios.find((s) => s.id === "scenario-4");
  const yusdc = status.assets.find((a) => a.key === "yusdcFixture");
  const k1 = sc4?.txHashes.find((t) => t.label.toLowerCase().includes("keeper 1"));
  const k2 = sc4?.txHashes.find((t) => t.label.toLowerCase().includes("keeper 2"));
  const fund = sc4?.txHashes.find((t) => t.label.toLowerCase().includes("funded"));

  return (
    <div className="proof-block reveal" id="panel-4">
      <div className="proof-block-head">
        <div>
          <h3 className="proof-block-title">YieldBlox 100× Spike &amp; Stale Keeper Replay</h3>
          <p className="proof-block-desc">
            Replays how <code>TaronGuard</code> defeats thin-book oracle spoofing and halts
            borrowing fail-closed when keeper snapshots expire.
          </p>
        </div>
        <span className="badge badge-warn" data-testid="synthetic-badge">
          <IconAlert size={12} /> SYNTHETIC REPLAY of R-XLM-001 (USTRY/USDC) scaled to testnet
        </span>
      </div>

      <div className="proof-grid-3">
        <div className="proof-card">
          <div>
            <div className="proof-card-top">
              <span className="proof-card-title">Healthy Quorum</span>
              <span className="badge badge-pass"><IconCheck size={11} /> APPROVED</span>
            </div>
            <p className="proof-card-body">
              2-of-3 honest keepers align with Reflector and meet the depth floor.{" "}
              <code>DemoLender.borrow</code> executes atomically.
            </p>
          </div>
          <div className="proof-card-foot">
            <span style={{ display: "inline-flex", gap: 10 }}>
              {k1 && (
                <a href={k1.url} target="_blank" rel="noreferrer" className="ext-link">
                  K1 <IconExternal size={11} />
                </a>
              )}
              {k2 && (
                <a href={k2.url} target="_blank" rel="noreferrer" className="ext-link">
                  K2 <IconExternal size={11} />
                </a>
              )}
            </span>
            {fund && (
              <a href={fund.url} target="_blank" rel="noreferrer" className="ext-link">
                500 XLM Fund <IconExternal size={11} />
              </a>
            )}
          </div>
        </div>

        <div className="proof-card">
          <div>
            <div className="proof-card-top">
              <span className="proof-card-title">100× Thin-Book Spike</span>
              <span className="badge badge-fail"><IconX size={11} /> #10 / #11</span>
            </div>
            <p className="proof-card-body">
              <code>MIN</code> bid depth defeats a single rogue keeper reporting spoofed depth;
              spot divergence triggers <code>#11 PriceDeviationTooHigh</code>.
            </p>
          </div>
          <div className="proof-card-foot">
            <span>Atomic revert · 0 balance drift</span>
          </div>
        </div>

        <div className="proof-card">
          <div>
            <div className="proof-card-top">
              <span className="proof-card-title">Stale Keeper Fail-Closed</span>
              <span className="badge badge-warn">
                <IconLock size={11} />{" "}
                {yusdc?.checkBorrowOk ? "FRESH" : `#${yusdc?.checkBorrowErrorCode ?? 9}`}
              </span>
            </div>
            <p className="proof-card-body">
              Past <code>max_snapshot_age_s</code> or <code>15s</code> future skew, borrowing halts
              with{" "}
              <strong>
                {yusdc?.checkBorrowOk
                  ? "currently open"
                  : yusdc?.checkBorrowErrorName ?? "SdexSnapshotStale"}
              </strong>
              .
            </p>
          </div>
          <div className="proof-card-foot">
            <span>Live testnet state reflected</span>
          </div>
        </div>
      </div>

      <div className="note note-warn" data-testid="p4-footnote">
        Single-org demo keepers in P0; <code>R-XLM-012</code> CometDEX excluded from P0.
      </div>
    </div>
  );
}
