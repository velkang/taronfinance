import { useState } from "react";
import { shortAddr } from "../api";
import { Link } from "../router";
import { IconWallet, IconX } from "./Icons";

interface TopBarProps {
  currentPath: string;
  ledgerSeq?: number;
  globalPaused?: boolean;
  walletAddress: string | null;
  connecting: boolean;
  onConnect: () => void;
  onDisconnect: () => void;
}

const NAV_ITEMS = [
  { path: "/", label: "Overview" },
  { path: "/safety", label: "Safety Check" },
  { path: "/proofs", label: "Onchain Proofs" },
  { path: "/market-depth", label: "Market Depth" },
  { path: "/integrate", label: "Integrate" },
];

export function TopBar({
  currentPath,
  ledgerSeq,
  globalPaused,
  walletAddress,
  connecting,
  onConnect,
  onDisconnect,
}: TopBarProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="site-header">
      <div className="container nav-inner">
        <Link to="/" className="nav-brand" onClick={() => setMenuOpen(false)}>
          <span className="nav-mark" aria-hidden="true">T</span>
          <span>Taron Finance</span>
        </Link>

        <nav className="nav-links" aria-label="Primary">
          {NAV_ITEMS.map((item) => {
            const active = currentPath === item.path;
            return (
              <Link
                key={item.path}
                to={item.path}
                className={`nav-link ${active ? "active" : ""}`}
                aria-current={active ? "page" : undefined}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="nav-actions">
          <span
            className={`nav-pill ${globalPaused ? "paused" : ""}`}
            title={ledgerSeq ? `Stellar Testnet Ledger #${ledgerSeq.toLocaleString()}` : "Stellar Testnet"}
          >
            <span className="pulse-dot" aria-hidden="true" />
            {globalPaused ? "PAUSED" : ledgerSeq ? `TESTNET #${ledgerSeq.toLocaleString()}` : "TESTNET ONLY"}
          </span>

          {walletAddress ? (
            <>
              <span className="badge badge-dark-pass mono nav-wallet-addr">{shortAddr(walletAddress, 4, 4)}</span>
              <button type="button" className="btn btn-outline-dark btn-sm nav-wallet-btn" onClick={onDisconnect}>
                Disconnect
              </button>
            </>
          ) : (
            <button
              type="button"
              className="btn btn-primary-dark btn-sm nav-wallet-btn"
              onClick={onConnect}
              disabled={connecting}
            >
              <IconWallet size={14} />
              <span className="nav-connect-text">{connecting ? "Connecting…" : "Connect Wallet"}</span>
            </button>
          )}

          <button
            type="button"
            className="nav-menu-btn"
            onClick={() => setMenuOpen((o) => !o)}
            aria-expanded={menuOpen}
            aria-controls="mobile-nav-drawer"
            aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
          >
            {menuOpen ? (
              <IconX size={18} />
            ) : (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <line x1="4" y1="7" x2="20" y2="7" />
                <line x1="4" y1="12" x2="20" y2="12" />
                <line x1="4" y1="17" x2="20" y2="17" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {menuOpen && (
        <nav id="mobile-nav-drawer" className="mobile-drawer" aria-label="Mobile navigation">
          <div className="container mobile-drawer-inner">
            {NAV_ITEMS.map((item) => {
              const active = currentPath === item.path;
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`mobile-nav-link ${active ? "active" : ""}`}
                  aria-current={active ? "page" : undefined}
                  onClick={() => setMenuOpen(false)}
                >
                  {item.label}
                </Link>
              );
            })}
          </div>
        </nav>
      )}
    </header>
  );
}
