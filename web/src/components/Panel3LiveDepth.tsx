import type { OrderBookResponse, StatusResponse } from "../api";
import { fmtScaled, shortAddr } from "../api";
import { IconAlert, IconCheck, IconX } from "./Icons";

interface Panel3Props {
  status: StatusResponse;
  orderbook: OrderBookResponse | null;
}

function formatAge(seconds: number): string {
  if (seconds < 120) return `${seconds}s`;
  if (seconds < 7200) return `${Math.floor(seconds / 60)}m`;
  return `${(seconds / 3600).toFixed(1)}h`;
}

export function Panel3LiveDepth({ status, orderbook }: Panel3Props) {
  const xlmPrice = status.reflector.xlm;
  const xlmAsset = status.assets.find((a) => a.key === "nativeXlm");
  const yusdcAsset = status.assets.find((a) => a.key === "yusdcFixture");
  const usingYusdc = Boolean(yusdcAsset?.snapshots.length);
  const snapshots = usingYusdc ? yusdcAsset!.snapshots : xlmAsset?.snapshots ?? [];
  const maxAge = (usingYusdc ? yusdcAsset?.maxSnapshotAgeS : xlmAsset?.maxSnapshotAgeS) ?? 300;

  const bidDepthNum = orderbook ? Number(BigInt(orderbook.bidDepthQuote)) / 1e7 : 0;
  const askDepthNum = orderbook ? Number(BigInt(orderbook.askDepthQuote)) / 1e7 : 0;
  const rawPct = Math.min(100, (bidDepthNum / 1000) * 100);
  const visualWidthPct = bidDepthNum > 0 ? Math.max(3, rawPct) : 0;
  const depthHealthy = bidDepthNum >= 1000;
  const spreadBps = orderbook?.spreadBps ?? null;

  const freshSnaps = snapshots.filter((s) => s.ageSeconds <= maxAge);
  const minBidQuote = freshSnaps.length
    ? freshSnaps.reduce(
        (acc, s) => (BigInt(s.bidDepthQuote) < BigInt(acc) ? s.bidDepthQuote : acc),
        freshSnaps[0].bidDepthQuote,
      )
    : null;

  return (
    <section className="band band-white" id="market-depth" aria-labelledby="p3-title">
      <div className="container">
        <div className="section-header">
          <div>
            <h2 id="p3-title" className="section-title">
              Live Market Depth — XLM/USDC
            </h2>
            <p className="section-lead">
              Exact integer <code>±2%</code> order-book calculation (<code>bids[].amount</code> =
              counter USDC; <code>asks[].amount</code> = base XLM × price). Wide testnet spreads are
              never widened to look healthy.
            </p>
          </div>
          <span className="badge badge-warn" data-testid="offchain-badge">
            <IconAlert size={12} /> Off-chain keeper snapshot (not trustless SDEX read)
          </span>
        </div>

        <div className="depth-split">
          <div className="depth-summary-card reveal">
            <div className="depth-big-row">
              <div>
                <div className="depth-big-label">Reflector XLM (1e14)</div>
                <div className="depth-big-val">${xlmPrice ? fmtScaled(xlmPrice.price, 14, 5) : "—"}</div>
                <div className="depth-big-sub">
                  Bid ${orderbook ? fmtScaled(orderbook.bestBid1e14, 14, 4) : "—"} · Ask $
                  {orderbook ? fmtScaled(orderbook.bestAsk1e14, 14, 4) : "—"}
                </div>
              </div>
              <div>
                <div className="depth-big-label">Live Spread</div>
                <div
                  className={`depth-big-val ${spreadBps !== null && spreadBps <= 200 && depthHealthy ? "pass" : "warn"}`}
                >
                  {spreadBps !== null ? `${spreadBps} bps` : "—"}
                </div>
                <div className="depth-big-sub">
                  {spreadBps !== null ? `${(spreadBps / 100).toFixed(2)}% (band width 4.00%)` : "—"}
                </div>
              </div>
            </div>

            <div className="depth-gauge">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8, flexWrap: "wrap", fontSize: 13.5 }}>
                <span>
                  <strong>±2% Bid Depth:</strong>{" "}
                  <span className="mono">${bidDepthNum.toFixed(2)}</span>{" "}
                  <span style={{ color: "var(--text-muted)" }}>
                    (Ask: <span className="mono">${askDepthNum.toFixed(2)}</span>)
                  </span>
                </span>
                <span className={`badge ${depthHealthy ? "badge-pass" : "badge-warn"}`}>
                  {depthHealthy ? "MEETS FLOOR" : `${rawPct.toFixed(rawPct < 1 ? 2 : 1)}% OF $1,000`}
                </span>
              </div>

              <div
                className="depth-track"
                role="progressbar"
                aria-valuenow={Math.round(rawPct)}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="XLM/USDC executable bid depth vs $1,000 floor"
              >
                <div
                  className={`depth-fill ${depthHealthy ? "healthy" : ""}`}
                  style={{ transform: `scaleX(${Math.max(0, Math.min(1, visualWidthPct / 100))})` }}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", fontSize: 12, color: "var(--text-muted)" }}>
                <span>
                  {orderbook?.filteredDustLevels ?? 0} dust order(s) filtered (&lt;$0.10) ·{" "}
                  {status.globalConfig.quorumK}-of-{status.globalConfig.keepers.length} quorum
                </span>
                <span className="mono">Target floor: $1,000.00</span>
              </div>
            </div>
          </div>

          <div className="reveal">
            <div className="snapshot-head">
              <h3 className="snapshot-title" id="keeper-table-caption">
                Stored Onchain Snapshots
                <span className="badge badge-info">
                  Asset: {usingYusdc ? "yUSDC Fixture (synthetic demo)" : "Native XLM SAC"}
                </span>
              </h3>
              <span className="mono" style={{ fontSize: 12, color: "var(--text-muted)" }}>
                {freshSnaps.length} fresh / {snapshots.length} stored
                {minBidQuote !== null ? ` · MIN: $${fmtScaled(minBidQuote, 7, 2)}` : ""}
              </span>
            </div>

            <div
              className="table-wrapper"
              tabIndex={0}
              role="region"
              aria-labelledby="keeper-table-caption"
            >
              <table className="data-table snapshot-table">
                <caption className="sr-only">
                  Stored onchain keeper snapshots for {usingYusdc ? "yUSDC Fixture" : "Native XLM SAC"}
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Keeper</th>
                    <th scope="col">Bid Depth</th>
                    <th scope="col">Ask Depth</th>
                    <th scope="col">Spot (1e14)</th>
                    <th scope="col">Spread</th>
                    <th scope="col">Age / Max</th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {snapshots.length === 0 ? (
                    <tr>
                      <td colSpan={7} style={{ color: "var(--text-subtle)" }}>
                        No snapshots recorded yet. Run <code>watcher-cli snapshot --submit</code> or
                        configure <code>KEEPER_1_SECRET</code> on the Worker.
                      </td>
                    </tr>
                  ) : (
                    snapshots.map((s) => {
                      const stale = s.ageSeconds > maxAge;
                      return (
                        <tr key={s.keeper}>
                          <th scope="row" className="mono">{shortAddr(s.keeper)}</th>
                          <td className="mono">${fmtScaled(s.bidDepthQuote, 7, 2)}</td>
                          <td className="mono">${fmtScaled(s.askDepthQuote, 7, 2)}</td>
                          <td className="mono">${fmtScaled(s.spotPrice1e14, 14, 5)}</td>
                          <td className="mono">{s.spreadBps} bps</td>
                          <td className="mono">
                            {formatAge(s.ageSeconds)} / {formatAge(maxAge)}
                          </td>
                          <td>
                            <span className={`badge ${stale ? "badge-fail" : "badge-pass"}`}>
                              {stale ? <IconX size={11} /> : <IconCheck size={11} />}
                              {stale ? "STALE (#9)" : "FRESH"}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
