import { fmtScaled, type OrderBookResponse, type StatusResponse } from "../api";
import { xlmReports } from "../priceTrust";
import { KeeperSnapshotTable } from "./KeeperSnapshotTable";

interface DepthDetailsProps {
  status: StatusResponse;
  orderbook: OrderBookResponse | null;
}

/** Raw XLM order-book figures and the snapshots the contract has stored. */
export function DepthDetails({ status, orderbook }: DepthDetailsProps) {
  const { reports, maxAge } = xlmReports(status);
  return (
    <>
      {orderbook && (
        <dl className="meta-row">
          <div><dt>Live spread</dt><dd className="mono">{orderbook.spreadBps} bps</dd></div>
          <div><dt>Best bid / ask</dt><dd className="mono">${fmtScaled(orderbook.bestBid1e14, 14, 4)} / ${fmtScaled(orderbook.bestAsk1e14, 14, 4)}</dd></div>
          <div><dt>±{orderbook.bandBps / 100}% bid / ask depth</dt><dd className="mono">${fmtScaled(orderbook.bidDepthQuote, 7, 2)} / ${fmtScaled(orderbook.askDepthQuote, 7, 2)}</dd></div>
          <div><dt>Dust levels ignored</dt><dd className="mono">{orderbook.filteredDustLevels}</dd></div>
        </dl>
      )}
      <KeeperSnapshotTable snapshots={reports} maxAge={maxAge} assetLabel="Native XLM SAC" />
    </>
  );
}
