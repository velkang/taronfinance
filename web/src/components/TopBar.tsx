import { shortAddr } from "../api";

interface TopBarProps {
  ledgerSeq?: number;
  closeTime?: string;
  globalPaused?: boolean;
  walletAddress: string | null;
  connecting: boolean;
  onConnect: () => void;
  onDisconnect: () => void;
}

export function TopBar({
  ledgerSeq,
  closeTime,
  globalPaused,
  walletAddress,
  connecting,
  onConnect,
  onDisconnect,
}: TopBarProps) {
  const closeIso =
    closeTime && /^\d+$/.test(closeTime)
      ? new Date(Number(closeTime) * 1000).toISOString().replace("T", " ").slice(0, 19) + " UTC"
      : null;

  return (
    <header className="topbar">
      <div className="container topbar-inner">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">T</div>
          <div>
            <div className="brand-title">
              Taron Finance <span className="brand-sub">(TaronFi)</span>
            </div>
            <div className="brand-sub">Soroban Collateral Safety Guard</div>
          </div>
          <span className="pill pill-info">TESTNET ONLY</span>
          {globalPaused ? (
            <span className="pill pill-fail">GLOBAL PAUSED</span>
          ) : (
            <span className="pill pill-pass">GUARD LIVE</span>
          )}
        </div>

        <div className="topbar-right">
          {ledgerSeq !== undefined && (
            <span className="pill mono tabular" title={closeIso ?? undefined}>
              Ledger #{ledgerSeq.toLocaleString()}
              {closeIso ? ` · ${closeIso.slice(11, 19)} UTC` : ""}
            </span>
          )}

          {walletAddress ? (
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span className="pill mono">{shortAddr(walletAddress)}</span>
              <button type="button" className="btn btn-secondary" onClick={onDisconnect}>
                Disconnect
              </button>
            </div>
          ) : (
            <button type="button" className="btn" onClick={onConnect} disabled={connecting}>
              {connecting ? "Connecting…" : "Connect Wallet"}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
