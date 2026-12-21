import type { StatusResponse } from "../api";

interface FooterCaveatsProps {
  status: StatusResponse | null;
}

export function FooterCaveats({ status }: FooterCaveatsProps) {
  return (
    <footer>
      <div className="container stack" style={{ gap: 10 }}>
        <div>
          <strong>Prior-Storage Caveat (verbatim, <code>soroban-sdk v30.1.0 address.rs:334-354</code>):</strong>{" "}
          <code>Address::executable()</code> does NOT guarantee prior storage written before an
          upgrade; it is safe only for checking a callee immediately before invocation. Upgrading a
          buggy token does not automatically repair corrupted historical balances or allowances.
        </div>
        <div>
          <strong>Honesty &amp; Trust Boundaries:</strong> Single-org demo keepers in P0;{" "}
          classic SDEX <code>/order_book</code> depth is an off-chain keeper snapshot (not a
          trustless onchain read). Production requires independent keeper organizations and a
          multisig/timelock admin. <code>R-XLM-012</code> (CometDEX $717.5K) is excluded from the
          P0 headline (<code>~$10.12M–$11.09M</code>). Not an audit certificate.
        </div>
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
          <a href="https://github.com/velkang/taronfinance" target="_blank" rel="noreferrer">
            GitHub Repo
          </a>
          {status && (
            <>
              <a
                href={`https://stellar.expert/explorer/testnet/contract/${status.contracts.taronGuard}`}
                target="_blank"
                rel="noreferrer"
              >
                TaronGuard on stellar.expert
              </a>
              <a
                href={`https://stellar.expert/explorer/testnet/contract/${status.contracts.demoLender}`}
                target="_blank"
                rel="noreferrer"
              >
                DemoLender on stellar.expert
              </a>
              <a
                href={`https://stellar.expert/explorer/testnet/contract/${status.contracts.reflectorCexDex}`}
                target="_blank"
                rel="noreferrer"
              >
                Reflector CEX/DEX
              </a>
            </>
          )}
          <span className="mono">
            Cron: {status?.cronStatus ?? "loading"} · Network: TESTNET ONLY
          </span>
        </div>
      </div>
    </footer>
  );
}
