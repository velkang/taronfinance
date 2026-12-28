import { fmtScaled, wholeDollars, type MainnetResponse, type MainnetTokenView } from "../api";
import { REASON_COPY, TOKEN_ABOUT, VERDICT_COPY } from "../mainnetCopy";
import { useMainnetPreview } from "../useMainnetPreview";
import { PageHeader } from "./PageHeader";

function dollars(raw: string | null): string {
  return raw === null ? "Unknown" : wholeDollars(raw);
}

function price(raw: string | null): string {
  return raw === null ? "Unknown" : `$${fmtScaled(raw, 14, 6)}`;
}

function TokenRow({ token }: { token: MainnetTokenView }) {
  const verdict = VERDICT_COPY[token.verdict];
  return (
    <li className="mainnet-row">
      <div className={`mainnet-verdict tone-${verdict.tone}`}>{verdict.word}</div>
      <div className="mainnet-token">
        <h3>{token.code}</h3>
        <p className="muted">{TOKEN_ABOUT[token.code]}</p>
        <p>{REASON_COPY[token.reason]}</p>
      </div>
      <dl className="mainnet-facts">
        <div>
          <dt>Real buyers near the price</dt>
          <dd>{dollars(token.buyersQuote)}</dd>
        </div>
        <div>
          <dt>Price</dt>
          <dd>{price(token.marketPrice1e14)}</dd>
        </div>
      </dl>
    </li>
  );
}

export function MainnetResults({ data, error }: { data: MainnetResponse | null; error: string | null }) {
  if (!data) {
    return error ? (
      <p className="mainnet-message" role="alert">We can't reach the real network right now. Please try again shortly.</p>
    ) : (
      <p className="mainnet-message" aria-busy="true">Checking the real network… This takes a few seconds.</p>
    );
  }
  return (
    <>
      {error && <p className="mainnet-message" role="alert">We couldn't update just now, so these are the last results.</p>}
      <ul className="mainnet-list">
        {data.tokens.map((t) => <TokenRow key={t.code} token={t} />)}
      </ul>
      <p className="muted">Checked {data.checkedAt.slice(0, 10)} at {data.checkedAt.slice(11, 16)} UTC.</p>
    </>
  );
}

export function MainnetPage() {
  const { data, error, loading, refresh } = useMainnetPreview();
  return (
    <>
      <PageHeader
        title="Would this token pass on the real network?"
        lead="We run TaronFi's two checks on real market data: can we trust the token, and could you really sell it?"
      />
      <p className="mainnet-notice">
        <strong>This is a preview.</strong> It uses real market data, but TaronFi isn't protecting any real loans yet.
      </p>
      <section aria-label="Results" aria-live="polite">
        <MainnetResults data={data} error={error} />
      </section>
      <div className="intro-actions">
        <button type="button" className="btn btn-primary" onClick={refresh} disabled={loading}>
          {loading ? "Checking…" : "Check again"}
        </button>
        <a href="/api/mainnet" target="_blank" rel="noreferrer">See the raw data</a>
      </div>
      <section className="mainnet-notes" aria-labelledby="mainnet-notes-title">
        <h2 id="mainnet-notes-title">What this can and can't tell you</h2>
        <ul>
          <li>"Yes" means a token passed these checks when we looked. It isn't advice to buy, sell or lend.</li>
          <li>We only count buyers on Stellar's own exchange, paying in USDC within 2% of the price.</li>
          <li>Our server works out these answers by itself. On the test network, at least two reporters must send in prices and buyers.</li>
        </ul>
      </section>
    </>
  );
}
