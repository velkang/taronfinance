import { Link } from "../router";
import { AttackDemo } from "./AttackDemo";
import { LoanSimulator } from "./LoanSimulator";

const CHECKS = [
  {
    title: "Can we trust the token?",
    copy: "We test that its code handles invalid transfers safely. If the code changes later, loans stop until it's checked again.",
  },
  {
    title: "Could you really sell it?",
    copy: "We compare the price with another source and check that there are enough real buyers.",
  },
];

function Hero() {
  return (
    <div className="intro">
      <h1 className="intro-title">Fake prices shouldn't unlock real loans.</h1>
      <div className="intro-lead intro-story">
        <p>
          Crypto lending apps work like pawn shops: you hand over one token and borrow another. If
          the app is fooled about what your token is worth, you can walk off with far more than you
          left.
        </p>
        <p>
          <strong>
            TaronFi checks the token right before the loan. If a check fails, no money moves.
          </strong>
        </p>
      </div>
      <div className="intro-actions">
        <Link to="/#attack" className="btn btn-primary btn-lg">See an attack get stopped</Link>
        <span className="muted">Test network only. No real money.</span>
      </div>
    </div>
  );
}

function TwoChecks() {
  return (
    <section id="how-it-works" aria-labelledby="checks-title">
      <div className="section-label">
        <h2 id="checks-title">Two checks before every loan</h2>
      </div>
      <div className="how-grid">
        {CHECKS.map((c, i) => (
          <article key={c.title} className="how-card">
            <span className="panel-index" aria-hidden="true">{i + 1}</span>
            <h3 className="check-title">{c.title}</h3>
            <p className="check-copy">{c.copy}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

function Audience() {
  return (
    <section className="audience" aria-labelledby="audience-title">
      <div className="section-label">
        <h2 id="audience-title">Who it's for</h2>
      </div>
      <p className="audience-copy">
        <strong>Lending apps</strong> add TaronFi to their loan process. <strong>Depositors</strong>{" "}
        get protection without doing anything.
      </p>
      <Link to="/developers" className="btn btn-ghost">For developers: contracts, proofs and code</Link>
    </section>
  );
}

export function HomePage() {
  return (
    <>
      <Hero />
      <AttackDemo />
      <TwoChecks />
      <LoanSimulator />
      <Audience />
    </>
  );
}
