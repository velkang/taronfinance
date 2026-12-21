const GATES = [
  {
    n: "G1",
    title: "Bytecode & #8 parity",
    copy: "The collateral token must reject negative transfer, transfer_from and approve with native SAC ContractError #8, before auth.",
    points: [
      "Failed probe evidence persists onchain (Ok(att)) without rollback",
      "Live Address::executable() catches one-line upgrades (#4)",
      "Auth-first tokens fail closed as ProbeInconclusive (#14)",
    ],
  },
  {
    n: "G2",
    title: "Exit liquidity & oracles",
    copy: "Reflector SEP-40 prices are paired with conservative ±2% order-book bid depth reported by a keeper quorum.",
    points: [
      "MIN bid depth defeats a single rogue keeper spoofing depth",
      "Median spot cross-checked against Reflector (1e14)",
      "Optional 2nd SEP-40 oracle (#20) and pool reserves (#7)",
    ],
  },
];

export function HowItWorks() {
  return (
    <section className="how" aria-labelledby="how-title">
      <div className="section-label">
        <h2 id="how-title">Two gates, one atomic transaction</h2>
        <span className="muted small">
          TaronGuard runs inside the borrow path and reverts before a single token moves.
        </span>
      </div>
      <div className="how-grid">
        {GATES.map((g) => (
          <article key={g.n} className="how-card">
            <div className="how-head">
              <span className="panel-index">{g.n}</span>
              <h3>{g.title}</h3>
            </div>
            <p>{g.copy}</p>
            <ul>
              {g.points.map((p) => <li key={p}>{p}</li>)}
            </ul>
          </article>
        ))}
      </div>
    </section>
  );
}
