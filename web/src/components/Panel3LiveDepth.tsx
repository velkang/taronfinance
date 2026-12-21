import type { OrderBookResponse, StatusResponse } from "../api";
import { fmtScaled } from "../api";
import { deriveGates } from "../gates";
import { KeeperSnapshotTable } from "./KeeperSnapshotTable";
import { Panel, Stamp } from "./ui";

interface Panel3Props {
  status: StatusResponse;
  orderbook: OrderBookResponse | null;
}

export const OFFCHAIN_BADGE = "Off-chain keeper snapshot (not trustless SDEX read)";

function Readout({ label, value, sub, tone }: { label: string; value: string; sub: string; tone?: string }) {
  return (
    <div className="readout">
      <div className="readout-label">{label}</div>
      <div className={`readout-value mono${tone ? ` tone-${tone}` : ""}`}>{value}</div>
      <div className="readout-sub mono">{sub}</div>
    </div>
  );
}

function DepthGauge({ bid, ask, healthy }: { bid: number; ask: number; healthy: boolean }) {
  const pct = Math.min(100, (bid / 1000) * 100);
  const width = bid > 0 ? Math.max(2, pct) : 0;
  return (
    <div className="gauge">
      <div className="gauge-head">
        <span>±2% bid depth <span className="mono">${bid.toFixed(2)}</span> <span className="muted">(ask <span className="mono">${ask.toFixed(2)}</span>)</span></span>
        <Stamp tone={healthy ? "pass" : "warn"}>{healthy ? "MEETS FLOOR" : `${pct.toFixed(pct < 1 ? 2 : 1)}% OF $1,000`}</Stamp>
      </div>
      <div className="gauge-track" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label="XLM/USDC executable bid depth vs $1,000 floor">
        <div className={`gauge-fill${healthy ? " healthy" : ""}`} style={{ width: `${width}%` }} />
      </div>
      <div className="gauge-scale mono muted"><span>$0</span><span>floor $1,000.00</span></div>
    </div>
  );
}

export function Panel3LiveDepth({ status, orderbook }: Panel3Props) {
  const g = deriveGates(status, orderbook);
  const xlm = status.reflector.xlm;
  const yusdc = status.assets.find((a) => a.key === "yusdcFixture");
  const xlmAsset = status.assets.find((a) => a.key === "nativeXlm");
  const usingYusdc = Boolean(yusdc?.snapshots.length);
  const snapshots = (usingYusdc ? yusdc?.snapshots : xlmAsset?.snapshots) ?? [];
  const maxAge = (usingYusdc ? yusdc?.maxSnapshotAgeS : xlmAsset?.maxSnapshotAgeS) ?? 300;
  const bid = orderbook ? Number(g.bidDepthQuote) / 1e7 : 0;
  const ask = orderbook ? Number(BigInt(orderbook.askDepthQuote)) / 1e7 : 0;
  const healthy = g.gate2.tone === "pass";
  const spread = g.spreadBps;

  return (
    <Panel id="panel-3" index="03" kicker="Live depth · Gate 2" title="Live market depth — XLM/USDC">
      <div className="honesty-bar tone-warn" data-testid="offchain-badge">
        <span>{OFFCHAIN_BADGE}</span>
      </div>
      <p className="panel-lead">
        Exact integer ±2% order-book math (bids = counter USDC; asks = base XLM × price). Wide
        testnet spreads are shown as they are, never widened to look healthy.
      </p>
      <div className="readouts">
        <Readout label="Reflector XLM (1e14)" value={`$${xlm ? fmtScaled(xlm.price, 14, 5) : "—"}`} sub={`bid $${orderbook ? fmtScaled(orderbook.bestBid1e14, 14, 4) : "—"} · ask $${orderbook ? fmtScaled(orderbook.bestAsk1e14, 14, 4) : "—"}`} />
        <Readout label="Live spread" value={spread !== null ? `${spread} bps` : "—"} sub={spread !== null ? `${(spread / 100).toFixed(2)}% · band ±2%` : "—"} tone={spread !== null && spread <= 200 && healthy ? "pass" : "warn"} />
        <Readout label="Keeper quorum" value={`${status.globalConfig.quorumK}-of-${status.globalConfig.keepers.length}`} sub={`${orderbook?.filteredDustLevels ?? 0} dust level(s) filtered`} />
      </div>
      <DepthGauge bid={bid} ask={ask} healthy={healthy} />
      <KeeperSnapshotTable snapshots={snapshots} maxAge={maxAge} assetLabel={usingYusdc ? "yUSDC fixture (synthetic demo)" : "Native XLM SAC"} />
    </Panel>
  );
}
