import type { GateState, GateSummary } from "../gates";
import { Link } from "../router";

interface GateRailProps {
  gates: GateSummary;
}

interface StepProps {
  name: string;
  short: string;
  to: string;
  state: GateState;
}

function Step({ name, short, to, state }: StepProps) {
  return (
    <li className={`rail-step tone-${state.tone}`}>
      <Link to={to} className="rail-link" title={state.detail}>
        <span className="rail-name">{name}</span>
        <span className="rail-short" aria-hidden="true">{short}</span>
        <span className="rail-state">{state.label}</span>
      </Link>
    </li>
  );
}

/** Persistent strip under the top bar: live Gate 1 → Gate 2 → borrow() outcome on every page. */
export function GateRail({ gates }: GateRailProps) {
  return (
    <div className="rail" role="region" aria-label="Live TaronGuard gate status">
      <div className="shell rail-inner">
        <span className="rail-title">Pipeline</span>
        <ol className="rail-steps">
          <Step name="G1 Bytecode" short="G1" to="/safety" state={gates.gate1} />
          <Step name="G2 Depth" short="G2" to="/market-depth" state={gates.gate2} />
          <Step name="borrow()" short="borrow" to="/proofs" state={gates.borrow} />
        </ol>
      </div>
    </div>
  );
}
