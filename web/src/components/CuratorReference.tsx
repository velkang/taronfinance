import type { StatusResponse } from "../api";
import { ContractLink } from "./ui";

interface CuratorReferenceProps {
  status: StatusResponse;
}

/** Exact contract IDs, WASM hashes and quorum settings for pool curators and integrators. */
export function CuratorReference({ status }: CuratorReferenceProps) {
  const { contracts, wasmHashes, globalConfig } = status;
  const items = [
    { label: "TaronGuard", value: <ContractLink id={contracts.taronGuard} head={10} tail={8} /> },
    { label: "DemoLender", value: <ContractLink id={contracts.demoLender} head={10} tail={8} /> },
    { label: "Reflector CEX/DEX (1e14)", value: <ContractLink id={contracts.reflectorCexDex} head={10} tail={8} /> },
    { label: "Circle USDC SAC", value: <ContractLink id={contracts.circleUsdcSac} head={10} tail={8} /> },
    {
      label: "Keeper quorum · future skew",
      value: <span className="mono">{globalConfig.quorumK}-of-{globalConfig.keepers.length} · max {globalConfig.maxFutureSkewS}s</span>,
    },
    {
      label: "yusdc_v2 WASM",
      value: <span className="mono" title={wasmHashes.yusdcV2}>{wasmHashes.yusdcV2.slice(0, 16)}…</span>,
    },
  ];
  return (
    <div className="curator" role="region" aria-label="Curator contract reference">
      <dl className="kv-grid">
        {items.map((it) => (
          <div key={it.label} className="kv">
            <dt>{it.label}</dt>
            <dd>{it.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
