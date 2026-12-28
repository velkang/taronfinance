import { useState } from "react";
import { shortAddr } from "../api";
import { Link } from "../router";
import { IconX } from "./Icons";

interface TopBarProps {
  currentPath: string;
  ledgerSeq?: number;
  globalPaused?: boolean;
  walletAddress: string | null;
  connecting: boolean;
  onConnect: () => void;
  onDisconnect: () => void;
}

export const NAV_ITEMS = [
  { path: "/", label: "Home" },
  { path: "/integrate", label: "Try it" },
  { path: "/#how-it-works", label: "How it works" },
  { path: "/market-depth", label: "Live prices" },
  { path: "/developers", label: "For developers" },
];

const DEVELOPER_PATHS: readonly string[] = ["/developers", "/safety", "/proofs"];

/** Pages without a menu item of their own highlight the closest one. */
export function isNavActive(itemPath: string, currentPath: string): boolean {
  if (itemPath === "/developers") return DEVELOPER_PATHS.includes(currentPath);
  if (itemPath === "/market-depth" && currentPath === "/mainnet") return true;
  return itemPath === currentPath;
}

function NetworkChip({ ledgerSeq, globalPaused }: { ledgerSeq?: number; globalPaused?: boolean }) {
  return (
    <span className={`net-chip${globalPaused ? " paused" : ""}`}>
      <span>{globalPaused ? "GUARD PAUSED" : "TESTNET ONLY"}</span>
      {ledgerSeq ? <span className="mono net-ledger">#{ledgerSeq.toLocaleString("en-US")}</span> : null}
    </span>
  );
}

function MenuIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <line x1="4" y1="7" x2="20" y2="7" />
      <line x1="4" y1="12" x2="20" y2="12" />
      <line x1="4" y1="17" x2="20" y2="17" />
    </svg>
  );
}

export function TopBar(props: TopBarProps) {
  const { currentPath, ledgerSeq, globalPaused, walletAddress, connecting, onConnect, onDisconnect } = props;
  const [menuOpen, setMenuOpen] = useState(false);
  const close = () => setMenuOpen(false);

  const walletControl = walletAddress ? (
    <button type="button" className="btn btn-ghost btn-sm" onClick={onDisconnect} aria-label="Disconnect wallet">
      <span className="mono">{shortAddr(walletAddress, 4, 4)}</span>
      <span aria-hidden="true">×</span>
    </button>
  ) : (
    <button
      type="button"
      className="btn btn-primary btn-sm"
      onClick={onConnect}
      disabled={connecting}
      aria-label={connecting ? "Connecting wallet" : "Connect Wallet"}
    >
      <span className="hide-xs">{connecting ? "Connecting…" : "Connect Wallet"}</span>
      <span className="show-xs">{connecting ? "…" : "Connect"}</span>
    </button>
  );

  return (
    <header className="topbar">
      <div className="shell topbar-inner">
        <Link to="/" className="brand" onClick={close}>
          <span className="brand-mark" aria-hidden="true">T</span>
          <span className="brand-name">TaronFi</span>
          <span className="brand-sub">Taron Finance</span>
        </Link>

        <nav className="nav" aria-label="Primary">
          {NAV_ITEMS.map((item) => (
            <Link
              key={item.path}
              to={item.path}
              className={`nav-link${isNavActive(item.path, currentPath) ? " active" : ""}`}
              aria-current={isNavActive(item.path, currentPath) ? "page" : undefined}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="topbar-actions">
          <NetworkChip ledgerSeq={ledgerSeq} globalPaused={globalPaused} />
          {walletControl}
          <button
            type="button"
            className="menu-btn"
            onClick={() => setMenuOpen((o) => !o)}
            aria-expanded={menuOpen}
            aria-controls="mobile-nav-drawer"
            aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
          >
            {menuOpen ? <IconX size={18} /> : <MenuIcon />}
          </button>
        </div>
      </div>

      {menuOpen && (
        <nav id="mobile-nav-drawer" className="drawer" aria-label="Mobile navigation">
          {NAV_ITEMS.map((item) => (
            <Link
              key={item.path}
              to={item.path}
              className={`drawer-link${isNavActive(item.path, currentPath) ? " active" : ""}`}
              aria-current={isNavActive(item.path, currentPath) ? "page" : undefined}
              onClick={close}
            >
              {item.label}
            </Link>
          ))}
          <div className="drawer-meta">
            <NetworkChip ledgerSeq={ledgerSeq} globalPaused={globalPaused} />
            <button
              type="button"
              className={`btn btn-block ${walletAddress ? "btn-ghost" : "btn-primary"}`}
              disabled={connecting}
              onClick={() => {
                close();
                if (walletAddress) onDisconnect();
                else onConnect();
              }}
            >
              {walletAddress ? `Disconnect ${shortAddr(walletAddress, 4, 4)}` : "Connect Wallet"}
            </button>
          </div>
        </nav>
      )}
    </header>
  );
}
