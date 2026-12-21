import { IconCheck, IconLock, IconShield } from "./Icons";

export function HowItWorks() {
  return (
    <section className="band band-slate" id="how-it-works" aria-labelledby="how-title">
      <div className="container">
        <div className="section-header">
          <div>
            <h2 id="how-title" className="section-title">
              Two gates. One atomic transaction.
            </h2>
            <p className="section-lead">
              Off-chain scanners warn after funds leave. <code>TaronGuard</code> sits directly
              inside the borrow path and reverts before a single token moves.
            </p>
          </div>
        </div>

        <div className="gates-split">
          <div className="gate-pillar reveal">
            <div className="pillar-icon" aria-hidden="true">
              <IconLock size={20} />
            </div>
            <h3 className="pillar-title">Gate 1 — Bytecode &amp; #8 Parity</h3>
            <p className="pillar-copy">
              Verifies that a collateral token rejects negative <code>transfer</code>,{" "}
              <code>transfer_from</code>, and <code>approve</code> calls with exact native SAC{" "}
              <code>ContractError #8</code> before auth — matching Soroban runtime expectations.
            </p>
            <ul className="pillar-list">
              <li><IconCheck size={15} /><span>Persists failed probe evidence (<code>Ok(att)</code>) without rollback</span></li>
              <li><IconCheck size={15} /><span>Live <code>Address::executable()</code> catches 1-line upgrades (<code>#4</code>)</span></li>
              <li><IconCheck size={15} /><span>Auth-first tokens fail closed as <code>ProbeInconclusive (#14)</code></span></li>
            </ul>
          </div>

          <div className="gate-pillar reveal">
            <div className="pillar-icon" aria-hidden="true">
              <IconShield size={20} />
            </div>
            <h3 className="pillar-title">Gate 2 — Exit Liquidity &amp; Oracles</h3>
            <p className="pillar-copy">
              Blocks thin-book oracle manipulation by pairing onchain Reflector SEP-40 prices with
              conservative <code>±2%</code> order-book bid depth reported by a keeper quorum.
            </p>
            <ul className="pillar-list">
              <li><IconCheck size={15} /><span><code>MIN</code> bid depth defeats single rogue high-depth spoofing</span></li>
              <li><IconCheck size={15} /><span>Median spot cross-checked against Reflector (<code>1e14</code>)</span></li>
              <li><IconCheck size={15} /><span>Optional 2nd SEP-40 oracle (<code>#20</code>) &amp; Soroban pool reserves (<code>#7</code>)</span></li>
            </ul>
          </div>
        </div>

        <div className="scope-strip" aria-label="Scope and positioning">
          <div className="scope-col">
            <div className="scope-heading">What Taron Finance IS</div>
            <p>
              An atomic, drop-in Soroban safety guard addressing{" "}
              <strong>~$10.12M–$11.09M</strong> in 2026 exploit classes (<code>R-XLM-001</code>{" "}
              YieldBlox + <code>R-XLM-013</code> Ultra/Aquarius) with honest trust boundaries.
            </p>
          </div>
          <div className="scope-col">
            <div className="scope-heading">What Taron Finance is NOT</div>
            <p>
              Not a Blend fork and not an audit certificate. Does not catch AMM math bugs or issuer
              clawbacks. <code>R-XLM-012</code> (CometDEX $717.5K) is excluded from P0.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
