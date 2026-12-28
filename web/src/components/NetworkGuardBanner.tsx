import type { NetworkCheckResult } from "../walletGuard";

interface NetworkGuardBannerProps {
  networkCheck: NetworkCheckResult | null;
  onRecheck: () => void;
}

export function NetworkGuardBanner({ networkCheck, onRecheck }: NetworkGuardBannerProps) {
  if (!networkCheck || !networkCheck.mismatch) return null;

  return (
    <div className="mismatch" role="alert" data-testid="network-mismatch-banner">
      <div className="shell mismatch-inner">
        <div className="mismatch-copy">
          <strong>Wrong network — switch your wallet to Stellar Testnet.</strong>
          <span>
            All signing is blocked. Expected <code>Test SDF Network ; September 2015</code>
            {networkCheck.networkPassphrase ? ` — wallet reports "${networkCheck.networkPassphrase}"` : ""}.
          </span>
        </div>
        <button type="button" className="btn btn-sm btn-danger" onClick={onRecheck}>
          Recheck network
        </button>
      </div>
    </div>
  );
}
