import { useState, type ReactNode } from "react";
import type { LiveData } from "./useLiveData";
import type { WalletState } from "./useWallet";
import { Link } from "./router";
import { BorrowWidget } from "./components/BorrowWidget";
import { D8Overview } from "./components/D8Overview";
import { HowItWorks } from "./components/HowItWorks";
import { PageHeader } from "./components/PageHeader";
import { Panel1Baseline } from "./components/Panel1Baseline";
import { Panel2UpgradeLock } from "./components/Panel2UpgradeLock";
import { Panel3LiveDepth } from "./components/Panel3LiveDepth";
import { Panel4SyntheticSpike } from "./components/Panel4SyntheticSpike";
import { SafetySummary } from "./components/SafetySummary";
import { Stamp } from "./components/ui";

interface PageProps {
  live: LiveData;
  wallet: WalletState;
}

function Skeleton() {
  return (
    <div className="skeleton-stack" aria-busy="true" aria-label="Loading live testnet data">
      <div className="skeleton" style={{ width: "40%" }} />
      <div className="skeleton tall" />
      <div className="skeleton tall" />
    </div>
  );
}

/** Renders children once /api/status has arrived; skeleton while loading, nothing on hard error. */
function WithStatus({ live, children }: { live: LiveData; children: (s: NonNullable<LiveData["status"]>) => ReactNode }) {
  if (live.status) return <>{children(live.status)}</>;
  return live.loading ? <Skeleton /> : null;
}

type ViewMode = "user" | "curator";

function SummaryBlock({ live, viewMode, setViewMode }: { live: LiveData; viewMode: ViewMode; setViewMode: (m: ViewMode) => void }) {
  return (
    <SafetySummary
      status={live.status}
      orderbook={live.orderbook}
      viewMode={viewMode}
      onChangeView={setViewMode}
      refreshing={live.refreshing}
      lastUpdated={live.lastUpdated}
      onRefresh={live.refresh}
    />
  );
}

function HomePage({ live }: PageProps) {
  const [viewMode, setViewMode] = useState<ViewMode>("user");
  return (
    <>
      <div className="intro">
        <h1 className="intro-title">Stop bad collateral before a borrow executes.</h1>
        <p className="intro-lead">
          TaronGuard is an atomic Soroban guard for Stellar lending pools, aimed at the{" "}
          <strong>~$10.12M–$11.09M</strong> 2026 failure classes from YieldBlox (<span className="nowrap">R-XLM-001</span>)
          and Ultra/Aquarius (<span className="nowrap">R-XLM-013</span>). Everything here is read-only until you connect a wallet.
        </p>
      </div>
      <SummaryBlock live={live} viewMode={viewMode} setViewMode={setViewMode} />
      <D8Overview status={live.status} orderbook={live.orderbook} />
      <HowItWorks />
    </>
  );
}

function SafetyPage({ live }: PageProps) {
  const [viewMode, setViewMode] = useState<ViewMode>("user");
  return (
    <>
      <PageHeader crumb="SAFETY" title="Safety check" lead="Live pre-deposit verdicts from Stellar Testnet RPC and Horizon. No wallet required." badge={<Stamp tone="pass">Gate 1 + Gate 2 live</Stamp>} />
      <SummaryBlock live={live} viewMode={viewMode} setViewMode={setViewMode} />
      <WithStatus live={live}>{(s) => <Panel1Baseline status={s} scenarios={live.scenarios} expanded={viewMode === "curator"} />}</WithStatus>
    </>
  );
}

function ProofsPage({ live }: PageProps) {
  return (
    <>
      <PageHeader crumb="PROOFS" title="Onchain proofs" lead="Protocol 30 testnet transactions: negative-transfer lockouts, auth-order traps and a synthetic oracle-spike replay. Each links to stellar.expert." badge={<Stamp tone="info">stellar.expert verified</Stamp>} />
      <WithStatus live={live}>
        {(s) => (
          <div className="stack">
            <Panel2UpgradeLock status={s} scenarios={live.scenarios} />
            <Panel4SyntheticSpike status={s} scenarios={live.scenarios} />
          </div>
        )}
      </WithStatus>
    </>
  );
}

function DepthPage({ live }: PageProps) {
  return (
    <>
      <PageHeader crumb="MARKET DEPTH" title="Market depth" lead="Reflector SEP-40 price, integer ±2% Horizon order-book depth and stored keeper snapshot freshness." badge={<Stamp tone="warn">Off-chain keeper input</Stamp>} />
      <WithStatus live={live}>{(s) => <Panel3LiveDepth status={s} orderbook={live.orderbook} />}</WithStatus>
    </>
  );
}

function IntegratePage({ live, wallet }: PageProps) {
  return (
    <>
      <PageHeader crumb="INTEGRATE" title="Integrate & simulate" lead="Run a no-wallet check_borrow simulation against live testnet state, or drop TaronGuard in front of your Soroban pool." badge={<Stamp tone="warn">TESTNET ONLY</Stamp>} />
      <WithStatus live={live}>{(s) => <BorrowWidget status={s} walletAddress={wallet.address} networkCheck={wallet.networkCheck} />}</WithStatus>
    </>
  );
}

function NotFound({ path }: { path: string }) {
  return (
    <div className="not-found">
      <PageHeader crumb="404" title="Page not found" lead={<>No route matches <code>{path}</code>.</>} />
      <Link to="/" className="btn btn-primary">Back to overview</Link>
    </div>
  );
}

const PAGES: Record<string, (p: PageProps) => ReactNode> = {
  "/": HomePage,
  "/safety": SafetyPage,
  "/proofs": ProofsPage,
  "/market-depth": DepthPage,
  "/integrate": IntegratePage,
};

export function renderPage(path: string, props: PageProps): ReactNode {
  const Page = PAGES[path];
  return Page ? <Page {...props} /> : <NotFound path={path} />;
}
