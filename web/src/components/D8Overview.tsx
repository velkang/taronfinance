import type { OrderBookResponse, StatusResponse } from "../api";
import { deriveGates, type Tone } from "../gates";
import { floorInDollars } from "../priceTrust";
import { Link } from "../router";
import { SYNTHETIC_BADGE } from "./Panel4SyntheticSpike";
import { Stamp } from "./ui";

const OFFCHAIN_BADGE = "Off-chain keeper snapshot (not trustless SDEX read)";

interface D8OverviewProps {
  status: StatusResponse | null;
  orderbook: OrderBookResponse | null;
}

interface Card {
  n: string;
  title: string;
  to: string;
  value: string;
  tone: Tone;
  stamp: string;
  line: string;
  honesty?: { text: string; tone: "warn" | "synthetic" };
}

function buildCards(status: StatusResponse | null, orderbook: OrderBookResponse | null): Card[] {
  const g = deriveGates(status, orderbook);
  const yusdc = status?.assets.find((a) => a.key === "yusdcFixture");
  const pending = !status;
  return [
    { n: "01", title: "Baseline", to: "/safety", value: "Circle USDC SAC", tone: g.gate1.tone, stamp: g.gate1.label, line: "6 negative-amount probes, all must return #8" },
    {
      n: "02", title: "Upgrade lock", to: "/proofs", value: "#5 → #8 → #4 · #14", tone: pending ? "pending" : "warn",
      stamp: pending ? "SYNCING" : yusdc?.attestation?.passed ? "RE-ATTESTED" : "LOCKED",
      line: "A one-line upgrade revokes approval until re-attested",
    },
    {
      n: "03", title: "Live depth", to: "/developers/depth", value: `$${g.bidDepthDisplay} · ${g.spreadBps ?? "—"} bps`, tone: g.gate2.tone, stamp: g.gate2.label,
      line: `XLM/USDC ±2% Horizon order book vs ${floorInDollars(status)} floor`, honesty: { text: OFFCHAIN_BADGE, tone: "warn" },
    },
    {
      n: "04", title: "Synthetic spike", to: "/proofs", value: "100× spike → #10/#11 · stale → #9", tone: g.borrow.tone, stamp: g.borrow.label,
      line: "Healthy borrow, spoofed spike revert, stale keeper halt", honesty: { text: SYNTHETIC_BADGE, tone: "synthetic" },
    },
  ];
}

/** The four D8 scenarios on one screen, each linking to its full panel. */
export function D8Overview({ status, orderbook }: D8OverviewProps) {
  const cards = buildCards(status, orderbook);
  return (
    <section className="d8" aria-labelledby="d8-title">
      <div className="section-label">
        <h2 id="d8-title">Four live testnet scenarios</h2>
        <span className="muted small">Status labels are read live from Stellar Testnet. The 100× spike codes (#10/#11) come from contract tests, not a testnet transaction.</span>
      </div>
      <div className="d8-grid">
        {cards.map((c) => (
          <Link key={c.n} to={c.to} className={`d8-card tone-${c.tone}`}>
            <div className="d8-top">
              <span className="panel-index">{c.n}</span>
              <span className="d8-title">{c.title}</span>
              <Stamp tone={c.tone}>{c.stamp}</Stamp>
            </div>
            <div className="d8-value mono">{c.value}</div>
            <p className="d8-line">{c.line}</p>
            {c.honesty && <Stamp tone={c.honesty.tone} wrap>{c.honesty.text}</Stamp>}
          </Link>
        ))}
      </div>
    </section>
  );
}
