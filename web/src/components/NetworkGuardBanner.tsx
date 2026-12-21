import type { NetworkCheckResult } from "../walletGuard";
import { IconAlert } from "./Icons";

interface NetworkGuardBannerProps {
  networkCheck: NetworkCheckResult | null;
  onRecheck: () => void;
}

export function NetworkGuardBanner({ networkCheck, onRecheck }: NetworkGuardBannerProps) {
  if (!networkCheck || !networkCheck.mismatch) return null;

  return (
    <div className="network-banner" role="alert" data-testid="network-mismatch-banner">
      <div className="container network-banner-inner">
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <IconAlert size={16} />
          <strong>Wrong network — switch Freighter to Stellar Testnet.</strong>
          <span style={{ fontWeight: 400, opacity: 0.94 }}>
            Signing is blocked. Expected <code>Test SDF Network ; September 2015</code>
            {networkCheck.networkPassphrase ? ` (got "${networkCheck.networkPassphrase}")` : ""}.
          </span>
        </div>
        <button type="button" className="btn btn-secondary" onClick={onRecheck}>
          Recheck Network
        </button>
      </div>
    </div>
  );
}
