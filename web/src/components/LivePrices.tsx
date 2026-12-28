import { fmtScaled, wholeDollars, type OrderBookResponse, type StatusResponse } from "../api";
import { ageInWords, floorInDollars, priceTrust, xlmReports } from "../priceTrust";
import { Link } from "../router";
import { KeeperSnapshotTable } from "./KeeperSnapshotTable";

interface LivePricesProps {
  status: StatusResponse;
  orderbook: OrderBookResponse | null;
}

/** Three decimals, so prices more than 5% apart never look the same. */
function price(raw: string | null): string {
  return raw === null ? "Unknown" : `$${(Number(raw) / 1e14).toFixed(3)}`;
}

function Figure({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="readout">
      <dt className="price-label">{label}</dt>
      <dd>
        <span className="readout-value mono">{value}</span>
        <span className="price-note">{note}</span>
      </dd>
    </div>
  );
}

function Reporters({ status }: { status: StatusResponse }) {
  const { reports, maxAge } = xlmReports(status);
  const { quorumK, keepers } = status.globalConfig;
  return (
    <section aria-labelledby="reporters-title">
      <div className="section-label"><h2 id="reporters-title">Who reports these numbers?</h2></div>
      <p className="price-text">
        Our own servers collect the buyer numbers, because the contract can't read the exchange directly. At
        least {quorumK} of our {keepers.length} reporters must send fresh numbers, and TaronFi uses the lowest buyer figure.
      </p>
      {reports.length === 0 ? (
        <p className="price-text">No reports yet.</p>
      ) : (
        <div className="table-scroll">
          <table className="grid-table" aria-labelledby="reporters-title">
            <thead>
              <tr><th scope="col">Reporter</th><th scope="col">Buyers it saw</th><th scope="col">Price it saw</th><th scope="col">Last update</th></tr>
            </thead>
            <tbody>
              {reports.map((r, i) => {
                const position = keepers.indexOf(r.keeper);
                return (
                  <tr key={r.keeper}>
                    <th scope="row" data-label="Reporter">Reporter {(position < 0 ? i : position) + 1}</th>
                    <td data-label="Buyers it saw">{wholeDollars(r.bidDepthQuote)}</td>
                    <td data-label="Price it saw">{price(r.spotPrice1e14)}</td>
                    <td data-label="Last update">{ageInWords(r.ageSeconds)}{r.ageSeconds > maxAge ? " (too old)" : ""}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function TechnicalDetails({ status, orderbook }: LivePricesProps) {
  const { reports, maxAge } = xlmReports(status);
  return (
    <details className="disclosure">
      <summary>Technical details</summary>
      {orderbook && (
        <dl className="meta-row">
          <div><dt>Live spread</dt><dd className="mono">{orderbook.spreadBps} bps</dd></div>
          <div><dt>Best bid / ask</dt><dd className="mono">${fmtScaled(orderbook.bestBid1e14, 14, 4)} / ${fmtScaled(orderbook.bestAsk1e14, 14, 4)}</dd></div>
          <div><dt>±{orderbook.bandBps / 100}% bid / ask depth</dt><dd className="mono">${fmtScaled(orderbook.bidDepthQuote, 7, 2)} / ${fmtScaled(orderbook.askDepthQuote, 7, 2)}</dd></div>
          <div><dt>Dust levels ignored</dt><dd className="mono">{orderbook.filteredDustLevels}</dd></div>
        </dl>
      )}
      <KeeperSnapshotTable snapshots={reports} maxAge={maxAge} assetLabel="Native XLM SAC" />
    </details>
  );
}

export function LivePrices({ status, orderbook }: LivePricesProps) {
  const trust = priceTrust(status, orderbook);
  return (
    <>
      <section aria-labelledby="trust-title">
        <div className="section-label"><h2 id="trust-title">Can you trust this price?</h2></div>
        <div className={`verdict-field live-field price-verdict tone-${trust.tone}`}>
          <span className="verdict-word">{trust.word}</span>
          <span className="live-detail">{trust.detail}</span>
        </div>
        <dl className="readouts price-figures">
          <Figure label="Price on the test exchange" value={price(trust.marketPrice1e14)} note="Halfway between the best buy and sell offers" />
          <Figure label="Price elsewhere" value={price(trust.outsidePrice1e14)} note="From Reflector, an independent price service" />
          <Figure
            label="Real buyers near the price"
            value={trust.buyersQuote === null ? "Unknown" : wholeDollars(trust.buyersQuote)}
            note={`We look for at least ${floorInDollars(status)}`}
          />
        </dl>
        <p className="muted">Test networks use play money, so odd prices are normal. We show them as they are.</p>
      </section>
      <Reporters status={status} />
      <div className="intro-actions">
        <Link to="/mainnet" className="btn btn-primary">See tokens on the real network</Link>
      </div>
      <TechnicalDetails status={status} orderbook={orderbook} />
    </>
  );
}
