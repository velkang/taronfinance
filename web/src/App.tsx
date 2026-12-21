import { useEffect, useState } from "react";
import {
  fetchOrderBook,
  fetchScenarios,
  fetchStatus,
  type OrderBookResponse,
  type ScenariosResponse,
  type StatusResponse,
} from "./api";
import { connectWallet, recheckWalletNetwork, type NetworkCheckResult } from "./wallet";
import { TopBar } from "./components/TopBar";
import { NetworkGuardBanner } from "./components/NetworkGuardBanner";
import { SafetySummary } from "./components/SafetySummary";
import { Panel1Baseline } from "./components/Panel1Baseline";
import { Panel2UpgradeLock } from "./components/Panel2UpgradeLock";
import { Panel3LiveDepth } from "./components/Panel3LiveDepth";
import { Panel4SyntheticSpike } from "./components/Panel4SyntheticSpike";
import { FooterCaveats } from "./components/FooterCaveats";

export function App() {
  const [status, setStatus] = useState<StatusResponse | null>(null);
  const [orderbook, setOrderbook] = useState<OrderBookResponse | null>(null);
  const [scenarios, setScenarios] = useState<ScenariosResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"user" | "curator">("user");

  const [walletAddress, setWalletAddress] = useState<string | null>(null);
  const [networkCheck, setNetworkCheck] = useState<NetworkCheckResult | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [walletError, setWalletError] = useState<string | null>(null);

  async function loadAll() {
    setError(null);
    try {
      const [s, o, sc] = await Promise.all([
        fetchStatus(),
        fetchOrderBook(),
        fetchScenarios(),
      ]);
      setStatus(s);
      setOrderbook(o);
      setScenarios(sc);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
    const timer = window.setInterval(() => {
      void loadAll();
    }, 30_000);
    return () => window.clearInterval(timer);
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

  return (
    <>
      <TopBar
        ledgerSeq={status?.ledgerSeq}
        closeTime={status?.closeTime}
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

      <main className="container">
        <div className="stack">
          {walletError && (
            <div className="error-state" role="alert">
              Wallet notice: {walletError}
            </div>
          )}

          {error && (
            <div className="error-state" role="alert">
              <strong>Live API unreachable:</strong> {error}. Showing honest offline state —{" "}
              <button
                type="button"
                className="btn btn-secondary"
                style={{ marginLeft: 8, padding: "4px 10px" }}
                onClick={() => void loadAll()}
              >
                Retry
              </button>
            </div>
          )}

          <SafetySummary
            status={status}
            orderbook={orderbook}
            viewMode={viewMode}
            onChangeView={setViewMode}
          />

          {loading && !status ? (
            <div className="card">Loading live Stellar Testnet state from TaronGuard…</div>
          ) : status ? (
            <div className="panels-grid">
              <Panel1Baseline status={status} scenarios={scenarios} />
              <Panel2UpgradeLock
                status={status}
                scenarios={scenarios}
                walletAddress={walletAddress}
                networkCheck={networkCheck}
              />
              <Panel3LiveDepth status={status} orderbook={orderbook} />
              <Panel4SyntheticSpike
                status={status}
                scenarios={scenarios}
                walletAddress={walletAddress}
                networkCheck={networkCheck}
              />
            </div>
          ) : null}
        </div>
      </main>

      <FooterCaveats status={status} />
    </>
  );
}
