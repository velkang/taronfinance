import { loanStatus } from "../loanStatus";
import { Link } from "../router";
import type { LiveData } from "../useLiveData";
import { AttackDemo } from "./AttackDemo";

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

function LiveStatus({ live }: { live: LiveData }) {
  const s = loanStatus(live.status, live.error);
  return (
    <section id="live-status" aria-labelledby="live-title">
      <div className="section-label">
        <h2 id="live-title">Would our demo loan go through right now?</h2>
      </div>
      <div className={`verdict-field live-field tone-${s.tone}`} aria-live="polite">
        <span className="verdict-word">{s.word}</span>
        <span className="verdict-sentence">{s.sentence}</span>
        <span className="live-detail">{s.detail}</span>
      </div>
      <div className="intro-actions live-actions">
        <Link to="/integrate" className="btn btn-primary">Try it yourself</Link>
        <Link to="/safety">See the full results</Link>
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

export function HomePage({ live }: { live: LiveData }) {
  return (
    <>
      <Hero />
      <AttackDemo />
      <TwoChecks />
      <LiveStatus live={live} />
      <Audience />
    </>
  );
}
