import type { DepthSnapshotView } from "../api";
import { fmtScaled, shortAddr } from "../api";
import { Stamp } from "./ui";

interface KeeperSnapshotTableProps {
  snapshots: DepthSnapshotView[];
  maxAge: number;
  assetLabel: string;
}

export function formatAge(seconds: number): string {
  if (seconds < 120) return `${seconds}s`;
  if (seconds < 7200) return `${Math.floor(seconds / 60)}m`;
  return `${(seconds / 3600).toFixed(1)}h`;
}

export function minFreshBid(snapshots: DepthSnapshotView[], maxAge: number): string | null {
  const fresh = snapshots.filter((s) => s.ageSeconds <= maxAge);
  if (fresh.length === 0) return null;
  return fresh.reduce(
    (acc, s) => (BigInt(s.bidDepthQuote) < BigInt(acc) ? s.bidDepthQuote : acc),
    fresh[0].bidDepthQuote,
  );
}

export function KeeperSnapshotTable({ snapshots, maxAge, assetLabel }: KeeperSnapshotTableProps) {
  const fresh = snapshots.filter((s) => s.ageSeconds <= maxAge).length;
  const minBid = minFreshBid(snapshots, maxAge);

  return (
    <div className="snapshots">
      <div className="sub-head">
        <h3 className="sub-title" id="keeper-caption">Stored onchain keeper snapshots</h3>
        <span className="mono muted small">
          {assetLabel} · {fresh} fresh / {snapshots.length} stored
          {minBid !== null ? ` · MIN bid $${fmtScaled(minBid, 7, 2)}` : ""}
        </span>
      </div>
      <div className="table-scroll" tabIndex={0} role="region" aria-labelledby="keeper-caption">
        <table className="grid-table">
          <caption className="sr-only">Stored onchain keeper snapshots for {assetLabel}</caption>
          <thead>
            <tr>
              <th scope="col">Keeper</th><th scope="col">Bid depth</th><th scope="col">Ask depth</th>
              <th scope="col">Spot (1e14)</th><th scope="col">Spread</th><th scope="col">Age / max</th><th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>
            {snapshots.length === 0 ? (
              <tr>
                <td colSpan={7} className="muted">
                  No snapshots recorded yet. Run <code>watcher-cli snapshot --submit</code> or set KEEPER_1_SECRET on the Worker.
                </td>
              </tr>
            ) : (
              snapshots.map((s) => {
                const stale = s.ageSeconds > maxAge;
                return (
                  <tr key={s.keeper}>
                    <th scope="row" className="mono" data-label="Keeper">{shortAddr(s.keeper)}</th>
                    <td className="mono" data-label="Bid depth">${fmtScaled(s.bidDepthQuote, 7, 2)}</td>
                    <td className="mono" data-label="Ask depth">${fmtScaled(s.askDepthQuote, 7, 2)}</td>
                    <td className="mono" data-label="Spot">${fmtScaled(s.spotPrice1e14, 14, 5)}</td>
                    <td className="mono" data-label="Spread">{s.spreadBps} bps</td>
                    <td className="mono" data-label="Age / max">{formatAge(s.ageSeconds)} / {formatAge(maxAge)}</td>
                    <td data-label="Status"><Stamp tone={stale ? "fail" : "pass"}>{stale ? "STALE (#9)" : "FRESH"}</Stamp></td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
