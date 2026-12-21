import type { OrderBookResponse, StatusResponse } from "../api";
import { fmtScaled, shortAddr } from "../api";

interface Panel3Props {
  status: StatusResponse;
  orderbook: OrderBookResponse | null;
}

export function Panel3LiveDepth({ status, orderbook }: Panel3Props) {
  const xlmPrice = status.reflector.xlm;
  const xlmAsset = status.assets.find((a) => a.key === "nativeXlm");
  const yusdcAsset = status.assets.find((a) => a.key === "yusdcFixture");
  const snapshots = yusdcAsset?.snapshots.length
    ? yusdcAsset.snapshots
    : xlmAsset?.snapshots ?? [];

  const bidDepthNum = orderbook ? Number(BigInt(orderbook.bidDepthQuote)) / 1e7 : 0;
  const askDepthNum = orderbook ? Number(BigInt(orderbook.askDepthQuote)) / 1e7 : 0;
  const depthPct = Math.min(100, (bidDepthNum / 1000) * 100);
  const spreadPct = orderbook ? (orderbook.spreadBps / 100).toFixed(2) : "—";

  const freshSnaps = snapshots.filter(
    (s) => s.ageSeconds <= (yusdcAsset?.maxSnapshotAgeS ?? 300),
  );
  const minBidQuote = freshSnaps.length
    ? freshSnaps.reduce((acc, s) =>
        BigInt(s.bidDepthQuote) < BigInt(acc) ? s.bidDepthQuote : acc,
      freshSnaps[0].bidDepthQuote)
    : null;
  const sortedSpots = freshSnaps.map((s) => BigInt(s.spotPrice1e14)).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const medianSpot = sortedSpots.length
    ? sortedSpots.length % 2 === 1
      ? sortedSpots[Math.floor(sortedSpots.length / 2)]
      : (sortedSpots[sortedSpots.length / 2 - 1] + sortedSpots[sortedSpots.length / 2]) / 2n
    : null;

  return (
    <section className="card" id="panel-3">
      <div className="card-header">
        <div>
          <h2 className="card-title">
            Panel 3 — Live Market Depth (XLM/USDC SDEX + Reflector XLM)
          </h2>
          <p className="card-subtitle">
            Strict integer <code>±2%</code> order-book calculation (<code>bids[].amount</code> =
            quote USDC, <code>asks[].amount</code> = base XLM × price). Wide testnet spreads are
            never artificially widened.
          </p>
        </div>
        <span className="pill pill-warn" data-testid="offchain-badge">
          Off-chain keeper snapshot (not trustless SDEX read)
        </span>
      </div>

      <div className="metrics-row">
        <div className="metric">
          <div className="metric-label">Reflector XLM (1e14)</div>
          <div className="metric-val">${xlmPrice ? fmtScaled(xlmPrice.price, 14, 5) : "—"}</div>
          <div className="metric-sub">
            Oracle {shortAddr(status.contracts.reflectorCexDex, 6, 4)}
          </div>
        </div>
        <div className="metric">
          <div className="metric-label">Horizon Best Bid / Ask</div>
          <div className="metric-val" style={{ fontSize: 14 }}>
            ${orderbook ? fmtScaled(orderbook.bestBid1e14, 14, 4) : "—"} / $
            {orderbook ? fmtScaled(orderbook.bestAsk1e14, 14, 4) : "—"}
          </div>
          <div className="metric-sub">Mid ${orderbook ? fmtScaled(orderbook.mid1e14, 14, 4) : "—"}</div>
        </div>
        <div className="metric">
          <div className="metric-label">Live Spread</div>
          <div className="metric-val" style={{ color: (orderbook?.spreadBps ?? 0) > 400 ? "var(--warn-text)" : "var(--pass-text)" }}>
            {orderbook ? `${orderbook.spreadBps} bps` : "—"}
          </div>
          <div className="metric-sub">{spreadPct}% (band is ±2% = 4% full width)</div>
        </div>
        <div className="metric">
          <div className="metric-label">Dust Filtered (&lt;$0.10)</div>
          <div className="metric-val">{orderbook?.filteredDustLevels ?? "—"}</div>
          <div className="metric-sub">
            Keeper quorum: {status.globalConfig.quorumK}-of-{status.globalConfig.keepers.length}
          </div>
        </div>
      </div>

      <div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
          <span>
            <strong>±2% Executable Bid Depth:</strong> ${bidDepthNum.toFixed(2)} USDC (Ask: $
            {askDepthNum.toFixed(2)})
          </span>
          <span className="mono">
            {orderbook && orderbook.spreadBps > 400
              ? "Wide spread >4% → honestly reports $0.00"
              : "Target demo floor: $1,000.00"}
          </span>
        </div>
        <div className="depth-bar-track" aria-label="±2% executable bid depth bar">
          <div className="depth-bar-fill" style={{ width: `${depthPct}%` }} />
        </div>
      </div>

      <h3 style={{ fontSize: 13, margin: "16px 0 8px" }}>
        Onchain Keeper Snapshots ({freshSnaps.length} fresh / {snapshots.length} stored)
        {minBidQuote !== null && (
          <span style={{ fontWeight: 400, color: "var(--text-muted)", marginLeft: 8 }}>
            · MIN bid depth: <code>${fmtScaled(minBidQuote, 7, 2)}</code>
            {medianSpot !== null && (
              <>
                {" "}
                · Median spot: <code>${fmtScaled(medianSpot.toString(), 14, 5)}</code>
              </>
            )}
          </span>
        )}
      </h3>

      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Keeper</th>
              <th>Bid Depth</th>
              <th>Ask Depth</th>
              <th>Spot (1e14)</th>
              <th>Spread</th>
              <th>Age vs Max</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {snapshots.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ color: "var(--text-subtle)" }}>
                  No snapshots submitted yet.
                </td>
              </tr>
            ) : (
              snapshots.map((s) => {
                const maxAge = yusdcAsset?.maxSnapshotAgeS ?? 300;
                const stale = s.ageSeconds > maxAge;
                return (
                  <tr key={s.keeper}>
                    <td className="mono">{shortAddr(s.keeper)}</td>
                    <td className="mono">${fmtScaled(s.bidDepthQuote, 7, 2)}</td>
                    <td className="mono">${fmtScaled(s.askDepthQuote, 7, 2)}</td>
                    <td className="mono">${fmtScaled(s.spotPrice1e14, 14, 5)}</td>
                    <td className="mono">{s.spreadBps} bps</td>
                    <td className="mono">
                      {s.ageSeconds}s / {maxAge}s
                    </td>
                    <td>
                      <span className={`pill ${stale ? "pill-fail" : "pill-pass"}`}>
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
    </section>
  );
}
