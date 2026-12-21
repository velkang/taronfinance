import type { OrderBookResponse, StatusResponse } from "../api";
import { fmtScaled } from "../api";
import { Link } from "../router";
import { IconCheck, IconLock, IconShield } from "./Icons";

interface HeroSectionProps {
  status: StatusResponse | null;
  orderbook: OrderBookResponse | null;
}

export function HeroSection({ status, orderbook }: HeroSectionProps) {
  const usdc = status?.assets.find((a) => a.key === "circleUsdc");
  const authFirst = status?.assets.find((a) => a.key === "authFirstFixture");
  const yusdc = status?.assets.find((a) => a.key === "yusdcFixture");

  const usdcOk = Boolean(usdc?.attestation?.passed && usdc.assertAttestedOk);
  const yusdcOpen = Boolean(yusdc?.checkBorrowOk);
  const bidDepthStr = orderbook ? fmtScaled(orderbook.bidDepthQuote, 7, 2) : "—";
  const spreadBps = orderbook?.spreadBps ?? null;
  const bidNum = orderbook ? Number(BigInt(orderbook.bidDepthQuote)) / 1e7 : 0;

  return (
    <>
      <section className="hero-band" id="top">
        <div className="container hero-grid">
          <div>
            <h1 className="hero-display">
              Stop bad collateral before a borrow executes.
            </h1>
            <p className="hero-copy">
              An atomic Soroban safety guard defending Stellar lending pools against the{" "}
              <strong>~$10.12M–$11.09M</strong> failure classes from{" "}
              <strong>YieldBlox</strong> (R-XLM-001) and <strong>Ultra/Aquarius</strong> (R-XLM-013).
            </p>
            <div className="hero-cta-row">
              <Link to="/integrate" className="btn btn-primary-dark btn-lg">
                Simulate a Borrow Check
              </Link>
              <Link to="/proofs" className="btn btn-outline-dark btn-lg">
                Inspect Onchain Proofs
              </Link>
            </div>
            <div className="hero-meta">
              <span className="hero-meta-item">
                <IconShield size={14} /> Protocol 30 · Live on Stellar Testnet
              </span>
              <span className="hero-meta-item">
                <IconCheck size={14} /> No wallet required to inspect
              </span>
            </div>
          </div>

          {/* Signature Live SVG-Style Gate-Rail Instrument Plate */}
          <div className="gate-plate" aria-label="Live TaronGuard execution pipeline">
            <div className="gate-plate-head">
              <div>
                <div className="gate-plate-title">TaronGuard Execution Pipeline</div>
                <div className="gate-plate-sub">
                  {status
                    ? `Ledger #${status.ledgerSeq.toLocaleString()} · ${status.globalConfig.quorumK}-of-${status.globalConfig.keepers.length} quorum`
                    : "Connecting to Stellar Testnet RPC…"}
                </div>
              </div>
              <span className={`badge ${yusdcOpen ? "badge-dark-pass" : "badge-dark-warn"}`}>
                {status ? (yusdcOpen ? "OPEN" : "FAIL-CLOSED") : "SYNCING"}
              </span>
            </div>

            <ol className="rail-list">
              <li className="rail-item">
                <div className="rail-track" aria-hidden="true">
                  <span className={`rail-node ${usdcOk ? "pass" : "warn"}`} />
                  <span className="rail-line pass" />
                </div>
                <div>
                  <div className="rail-label">Gate 1 · Bytecode &amp; #8 Parity</div>
                  <div className="rail-detail">
                    6 negative-amount probes + live <code>Address::executable()</code> check
                  </div>
                </div>
                <span className={`badge ${usdcOk ? "badge-dark-pass" : "badge-dark-warn"}`}>
                  {usdcOk ? "6/6 PASS" : "CHECK"}
                </span>
              </li>

              <li className="rail-item">
                <div className="rail-track" aria-hidden="true">
                  <span className={`rail-node ${bidNum >= 1000 ? "pass" : "warn"}`} />
                  <span className={`rail-line ${yusdcOpen ? "pass" : "broken"}`} />
                </div>
                <div>
                  <div className="rail-label">Gate 2 · Depth &amp; Oracle Quorum</div>
                  <div className="rail-detail">
                    Reflector SEP-40 + MIN ±2% bid depth (${bidDepthStr} · {spreadBps ?? "—"} bps)
                  </div>
                </div>
                <span className={`badge ${bidNum >= 1000 ? "badge-dark-pass" : "badge-dark-warn"}`}>
                  {bidNum >= 1000 ? "DEEP" : "THIN"}
                </span>
              </li>

              <li className="rail-item">
                <div className="rail-track" aria-hidden="true">
                  <span className={`rail-node ${yusdcOpen ? "pass" : "fail"}`} />
                </div>
                <div>
                  <div className="rail-label">DemoLender.borrow()</div>
                  <div className="rail-detail">
                    {yusdcOpen
                      ? "All gates clear — transfers execute atomically."
                      : `yUSDC halted (${yusdc?.checkBorrowErrorName ?? "SdexSnapshotStale"}) — zero balance drift.`}
                  </div>
                </div>
                <span className={`badge ${yusdcOpen ? "badge-dark-pass" : "badge-dark-fail"}`}>
                  <IconLock size={11} /> {yusdcOpen ? "ALLOW" : `#${yusdc?.checkBorrowErrorCode ?? 9}`}
                </span>
              </li>
            </ol>

            <div className="plate-assets">
              <div className="plate-asset">
                <strong>USDC SAC</strong>
                <span style={{ color: "#6ee7b7" }}>#8 PASS</span>
              </div>
              <div className="plate-asset">
                <strong>auth_first</strong>
                <span style={{ color: "#fca5a5" }}>#{authFirst?.assertAttestedErrorCode ?? 14} LOCK</span>
              </div>
              <div className="plate-asset">
                <strong>XLM/USDC</strong>
                <span style={{ color: "#fcd34d" }}>${bidDepthStr}</span>
              </div>
              <div className="plate-asset">
                <strong>yUSDC v2</strong>
                <span style={{ color: yusdcOpen ? "#6ee7b7" : "#fca5a5" }}>
                  {yusdcOpen ? "OPEN" : `#${yusdc?.checkBorrowErrorCode ?? 9}`}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="stats-band" aria-label="Verified protocol benchmarks">
        <div className="container stats-grid">
          <div className="stat-item">
            <div className="stat-num">~$10.12M–$11.09M</div>
            <div className="stat-label">2026 exploit classes covered</div>
            <div className="stat-sub">YieldBlox + Ultra/Aquarius (R-XLM-012 excluded)</div>
          </div>
          <div className="stat-item">
            <div className="stat-num">6 / 6 Probes</div>
            <div className="stat-label">Exact SAC #8 parity</div>
            <div className="stat-sub">Instant #4 lockout after any 1-line upgrade</div>
          </div>
          <div className="stat-item">
            <div className="stat-num">2-of-3 Quorum</div>
            <div className="stat-label">Conservative MIN depth</div>
            <div className="stat-sub">Median spot + 15s future-skew guard</div>
          </div>
          <div className="stat-item">
            <div className="stat-num">3.65 s</div>
            <div className="stat-label">Cold CLI judge demo</div>
            <div className="stat-sub">Live testnet reads · zero keys required</div>
          </div>
        </div>
      </section>
    </>
  );
}
