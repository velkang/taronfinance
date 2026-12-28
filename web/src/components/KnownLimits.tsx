/** Exact trust-boundary wording for integrators. The footer carries the plain version. */
export function KnownLimits() {
  return (
    <section id="known-limits" aria-labelledby="known-limits-title">
      <div className="section-label">
        <h2 id="known-limits-title">Known limits</h2>
      </div>
      <div className="known-limits">
        <p>
          <strong>Prior-storage caveat (verbatim, <code>soroban-sdk v30.1.0 address.rs:334-354</code>):</strong>{" "}
          <code>Address::executable()</code> does NOT guarantee prior storage written before an
          upgrade; it is safe only for checking a callee immediately before invocation.
        </p>
        <p>
          <strong>Synthetic yUSDC market:</strong> every 2 minutes our keepers submit a fixed $60,000 depth for the
          yUSDC demo token, at Reflector's USDC price, so test loans stay available. No real order book is behind it.
          XLM snapshots use the live testnet order book.
        </p>
        <p>
          <strong>Trust boundaries:</strong> Single-org demo keepers in P0; classic SDEX{" "}
          <code>/order_book</code> depth is an off-chain keeper snapshot (not a trustless onchain
          read). <code>R-XLM-012</code> (CometDEX $717.5K) is excluded from the headline
          (<code>~$10.12M–$11.09M</code>). Not an audit certificate.
        </p>
      </div>
    </section>
  );
}
