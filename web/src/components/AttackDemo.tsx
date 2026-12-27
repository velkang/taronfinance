import { useState } from "react";
import type { Tone } from "../gates";
import { ExtLink } from "./ui";

const INCIDENT_REPORT =
  "https://blocksec.com/blog/yieldblox-dao-incident-on-stellar-oracle-misconfiguration-enabled-a-10m-drain";

interface AttackStep {
  name: string;
  figure: string;
  caption: string;
  body: string;
  tone: Tone;
}

/** Figures are the published YieldBlox ones; the refusal in the last step is a simulation. */
export const ATTACK_STEPS: readonly AttackStep[] = [
  {
    name: "A quiet market",
    figure: "$1.06",
    caption: "token price",
    body: "A token sells for about $1.06. Hardly anyone is trading it.",
    tone: "pending",
  },
  {
    name: "A fake price",
    figure: "$107",
    caption: "token price",
    body: "An attacker makes a trade that pushes the price to about $107. Nobody would really pay that.",
    tone: "warn",
  },
  {
    name: "Without a check",
    figure: "$10M",
    caption: "borrowed, roughly",
    body: "The lending app believes the price. The attacker borrows about $10 million against tokens worth a fraction of that.",
    tone: "fail",
  },
  {
    name: "With TaronFi",
    figure: "$0",
    caption: "borrowed",
    body: "TaronFi asks, “Could you really sell this token at that price?” The answer is no, so the loan is refused.",
    tone: "pass",
  },
];

export function AttackDemo({ initialStep = 0 }: { initialStep?: number }) {
  const [current, setCurrent] = useState(initialStep);
  const step = ATTACK_STEPS[current];
  const isLast = current === ATTACK_STEPS.length - 1;

  return (
    <section className="attack" id="attack" aria-labelledby="attack-title">
      <div className="section-label">
        <h2 id="attack-title">See an attack get stopped</h2>
        <p className="attack-note">
          Simulation based on the YieldBlox attack, February 2026.{" "}
          <ExtLink href={INCIDENT_REPORT}>Read what happened</ExtLink>
        </p>
      </div>

      <ol className="attack-steps">
        {ATTACK_STEPS.map((s, i) => (
          <li key={s.name}>
            <button
              type="button"
              className={`attack-tab${i === current ? " active" : ""}`}
              aria-current={i === current ? "step" : undefined}
              onClick={() => setCurrent(i)}
            >
              <span className="attack-n">{i + 1}</span>
              <span className="attack-tab-name">{s.name}</span>
            </button>
          </li>
        ))}
      </ol>

      <div className={`attack-field tone-${step.tone}`} aria-live="polite">
        <div>
          <div className="attack-figure">{step.figure}</div>
          <div className="attack-caption">{step.caption}</div>
        </div>
        <div className="attack-copy">
          <h3>{step.name}</h3>
          <p>{step.body}</p>
        </div>
      </div>

      <div className="attack-actions">
        <button type="button" className="btn btn-ghost" disabled={current === 0} onClick={() => setCurrent(current - 1)}>
          Back
        </button>
        <button type="button" className="btn btn-primary" onClick={() => setCurrent(isLast ? 0 : current + 1)}>
          {isLast ? "Start again" : "Next"}
        </button>
      </div>
    </section>
  );
}
