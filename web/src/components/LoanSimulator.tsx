import { useState } from "react";
import { loanResult } from "../loanStatus";
import { Link } from "../router";

interface LoanScenario {
  name: string;
  story: string;
  /** TaronError code the contract returns in this case, or null when the loan is approved. */
  code: number | null;
}

/** Each outcome matches a contract test: tests.rs in taron_guard and lib.rs in taron_proto. */
export const LOAN_SCENARIOS: readonly LoanScenario[] = [
  { name: "Healthy token", story: "The token's code is safe, its price is right and plenty of people want to buy it.", code: null },
  { name: "Fake price", story: "Someone has pushed the token's price to 100 times what it's worth.", code: 11 },
  { name: "Too few buyers", story: "The token has a price, but almost nobody is buying it.", code: 10 },
  { name: "Changed code", story: "The token's owner changed its code after we checked it.", code: 4 },
  { name: "Old prices", story: "Our last price update was more than five minutes ago.", code: 9 },
];

export function LoanSimulator({ initial = 0 }: { initial?: number }) {
  const [current, setCurrent] = useState(initial);
  const scenario = LOAN_SCENARIOS[current];
  const result = loanResult(scenario.code);
  return (
    <section id="try-a-loan" aria-labelledby="simulator-title">
      <div className="section-label">
        <h2 id="simulator-title">Would the loan go through?</h2>
        <p className="attack-note">
          Pick a situation and see what TaronFi would do. This is a simulation, so no loan is made.
        </p>
      </div>
      <div className="sim-options" role="group" aria-label="Situation">
        {LOAN_SCENARIOS.map((s, i) => (
          <button
            key={s.name}
            type="button"
            className={`attack-tab${i === current ? " active" : ""}`}
            aria-pressed={i === current}
            onClick={() => setCurrent(i)}
          >
            {s.name}
          </button>
        ))}
      </div>
      <p className="sim-story">{scenario.story}</p>
      <div className={`verdict-field live-field tone-${result.tone}`} aria-live="polite">
        <span className="verdict-word">{result.word}</span>
        <span className="verdict-sentence">{result.sentence}</span>
        <span className="live-detail">{result.detail}</span>
      </div>
      <div className="intro-actions live-actions">
        <Link to="/integrate" className="btn btn-primary">Try it on the test network</Link>
        <Link to="/safety">See the live result</Link>
        <Link to="/mainnet">Check tokens on the real network</Link>
      </div>
    </section>
  );
}
