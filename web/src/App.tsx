import { renderPage } from "./pages";
import { useRoute } from "./router";
import { useLiveData } from "./useLiveData";
import { useWallet } from "./useWallet";
import { FooterCaveats } from "./components/FooterCaveats";
import { NetworkGuardBanner } from "./components/NetworkGuardBanner";
import { TopBar } from "./components/TopBar";

export function App() {
  const { path } = useRoute();
  const live = useLiveData();
  const wallet = useWallet();

  return (
    <>
      <a href="#main" className="skip-link">Skip to content</a>
      <div className="chrome">
        <TopBar
          currentPath={path}
          ledgerSeq={live.status?.ledgerSeq}
          globalPaused={live.status?.globalConfig.paused}
          walletAddress={wallet.address}
          connecting={wallet.connecting}
          onConnect={wallet.connect}
          onDisconnect={wallet.disconnect}
        />
      </div>

      <NetworkGuardBanner networkCheck={wallet.networkCheck} onRecheck={wallet.recheck} />

      <main id="main" className="shell main">
        {wallet.error && (
          <div className="alert tone-fail" role="alert">
            <strong>Wallet connection issue:</strong> {wallet.error}
          </div>
        )}
        {live.error && (
          <div className="alert tone-fail" role="alert">
            <span><strong>Live API unreachable:</strong> {live.error}.</span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={live.refresh}>Retry</button>
          </div>
        )}
        {renderPage(path, { live, wallet })}
      </main>

      <FooterCaveats status={live.status} technical={path !== "/"} />
    </>
  );
}
