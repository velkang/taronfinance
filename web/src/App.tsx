import { useEffect, useState } from "react";
import {
  fetchOrderBook,
  fetchScenarios,
  fetchStatus,
  type OrderBookResponse,
  type ScenariosResponse,
  type StatusResponse,
} from "./api";
import { Link, useRoute } from "./router";
import { connectWallet, recheckWalletNetwork, type NetworkCheckResult } from "./wallet";
import { TopBar } from "./components/TopBar";
import { NetworkGuardBanner } from "./components/NetworkGuardBanner";
import { HeroSection } from "./components/HeroSection";
import { HowItWorks } from "./components/HowItWorks";
import { HomeExplore } from "./components/HomeExplore";
import { PageHeader } from "./components/PageHeader";
import { SafetySummary } from "./components/SafetySummary";
import { Panel1Baseline } from "./components/Panel1Baseline";
import { Panel2UpgradeLock } from "./components/Panel2UpgradeLock";
import { Panel3LiveDepth } from "./components/Panel3LiveDepth";
import { Panel4SyntheticSpike } from "./components/Panel4SyntheticSpike";
import { BorrowWidget } from "./components/BorrowWidget";
import { FooterCaveats } from "./components/FooterCaveats";

function LoadingSkeleton() {
  return (
    <section className="band band-white" aria-busy="true" aria-label="Loading live testnet data">
      <div className="container">
        <div className="skeleton" style={{ width: "35%", height: 26, marginBottom: 14 }} />
        <div className="skeleton" style={{ width: "68%", marginBottom: 24 }} />
        <div className="skeleton" style={{ width: "100%", height: 56, marginBottom: 10 }} />
        <div className="skeleton" style={{ width: "100%", height: 56, marginBottom: 10 }} />
        <div className="skeleton" style={{ width: "100%", height: 56 }} />
      </div>
    </section>
  );
}

export function App() {
  const { path } = useRoute();
  const [status, setStatus] = useState<StatusResponse | null>(null);
  const [orderbook, setOrderbook] = useState<OrderBookResponse | null>(null);
  const [scenarios, setScenarios] = useState<ScenariosResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"user" | "curator">("user");

  const [walletAddress, setWalletAddress] = useState<string | null>(null);
  const [networkCheck, setNetworkCheck] = useState<NetworkCheckResult | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [walletError, setWalletError] = useState<string | null>(null);

  async function loadAll(isManual = false, isBackground = false) {
    if (isManual) setRefreshing(true);
    if (!isBackground) setError(null);
    try {
      const [s, o, sc] = await Promise.all([
        fetchStatus(),
        fetchOrderBook(),
        fetchScenarios(),
      ]);
      setStatus(s);
      setOrderbook(o);
      setScenarios(sc);
      setLastUpdated(new Date());
      setError(null);
    } catch (err) {
      if (!isBackground) {
        setError(err instanceof Error ? err.message : String(err));
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    void loadAll(false, false);
    const timer = window.setInterval(() => {
      void loadAll(false, true);
    }, 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const header = document.querySelector<HTMLElement>(".site-header");
    if (!header) return;
    let lastY = window.scrollY;
    const onScroll = () => {
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      const y = Math.max(0, Math.min(window.scrollY, maxScroll));
      header.classList.toggle("is-stuck", y > 8);
      if (y === lastY) return;
      header.classList.toggle("is-hidden", window.innerWidth <= 780 && y > lastY && y > 90);
      lastY = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  async function handleConnect() {
    setConnecting(true);
    setWalletError(null);
    try {
      const res = await connectWallet();
      setWalletAddress(res.address);
      setNetworkCheck(res.networkCheck);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!msg.includes("cancelled")) setWalletError(msg);
    } finally {
      setConnecting(false);
    }
  }

  function handleDisconnect() {
    setWalletAddress(null);
    setNetworkCheck(null);
    setWalletError(null);
  }

  async function handleRecheckNetwork() {
    const check = await recheckWalletNetwork();
    setNetworkCheck(check);
  }

  const alerts = (
    <>
      {walletError && (
        <div className="container" style={{ paddingTop: 16 }}>
          <div className="note note-fail" role="alert">
            <strong>Wallet connection issue:</strong> {walletError}
          </div>
        </div>
      )}
      {error && (
        <div className="container" style={{ paddingTop: 16 }}>
          <div className="note note-fail" role="alert">
            <strong>Live API unreachable:</strong> {error}.{" "}
            <button
              type="button"
              className="btn btn-outline-light btn-sm"
              style={{ marginLeft: 8 }}
              onClick={() => void loadAll(true, false)}
            >
              Retry
            </button>
          </div>
        </div>
      )}
    </>
  );

  function renderPage() {
    if (path === "/") {
      return (
        <>
          <HeroSection status={status} orderbook={orderbook} />
          <HowItWorks />
          <HomeExplore />
        </>
      );
    }

    if (path === "/safety") {
      return (
        <>
          <PageHeader
            title="Safety Check"
            lead="Live pre-deposit collateral verdicts pulled straight from Stellar Testnet RPC and Horizon — no wallet required."
            badge="Gate 1 + Gate 2 Live"
          />
          {loading && !status ? (
            <LoadingSkeleton />
          ) : (
            <section className="band band-white" aria-labelledby="hero-heading">
              <SafetySummary
                status={status}
                orderbook={orderbook}
                viewMode={viewMode}
                onChangeView={setViewMode}
                refreshing={refreshing}
                lastUpdated={lastUpdated}
                onRefresh={() => void loadAll(true, false)}
              />
              {status && (
                <div className="container">
                  <Panel1Baseline
                    status={status}
                    scenarios={scenarios}
                    expanded={viewMode === "curator"}
                  />
                </div>
              )}
            </section>
          )}
        </>
      );
    }

    if (path === "/proofs") {
      return (
        <>
          <PageHeader
            title="Onchain Proofs"
            lead="Verified Protocol 30 testnet transactions demonstrating negative-transfer lockouts, auth-order traps, and synthetic oracle-spike defense."
            badge="stellar.expert Verified"
          />
          {loading && !status ? (
            <LoadingSkeleton />
          ) : status ? (
            <section className="band band-slate" id="proofs">
              <div className="container">
                <Panel2UpgradeLock status={status} scenarios={scenarios} />
                <Panel4SyntheticSpike status={status} scenarios={scenarios} />
              </div>
            </section>
          ) : null}
        </>
      );
    }

    if (path === "/market-depth") {
      return (
        <>
          <PageHeader
            title="Market Depth"
            lead="Live Reflector SEP-40 pricing, strict integer ±2% Horizon order-book depth, and stored onchain keeper snapshot freshness."
            badge="Off-chain Keeper Input"
          />
          {loading && !status ? (
            <LoadingSkeleton />
          ) : status ? (
            <Panel3LiveDepth status={status} orderbook={orderbook} />
          ) : null}
        </>
      );
    }

    if (path === "/integrate") {
      return (
        <>
          <PageHeader
            title="Integrate & Simulate"
            lead="Run zero-wallet check_borrow simulations against live testnet state or drop TaronGuard directly in front of your Soroban lending pool."
            badge="TESTNET ONLY"
          />
          {loading && !status ? (
            <LoadingSkeleton />
          ) : status ? (
            <BorrowWidget
              status={status}
              walletAddress={walletAddress}
              networkCheck={networkCheck}
            />
          ) : null}
        </>
      );
    }

    return (
      <section className="band band-white" style={{ padding: "96px 0" }}>
        <div className="container" style={{ textAlign: "center" }}>
          <h1 className="section-title">Page not found</h1>
          <p className="section-lead" style={{ margin: "12px auto 24px" }}>
            No route matches <code>{path}</code>.
          </p>
          <Link to="/" className="btn btn-primary-light btn-lg">
            Back to Overview
          </Link>
        </div>
      </section>
    );
  }

  return (
    <>
      <TopBar
        currentPath={path}
        ledgerSeq={status?.ledgerSeq}
        globalPaused={status?.globalConfig.paused}
        walletAddress={walletAddress}
        connecting={connecting}
        onConnect={() => void handleConnect()}
        onDisconnect={handleDisconnect}
      />

      <NetworkGuardBanner
        networkCheck={networkCheck}
        onRecheck={() => void handleRecheckNetwork()}
      />

      <main>
        {alerts}
        {renderPage()}
      </main>

      <FooterCaveats status={status} />
    </>
  );
}
