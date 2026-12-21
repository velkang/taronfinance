import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

export interface DeploymentConfig {
  network: string;
  rpcUrl: string;
  horizonUrl: string;
  deployedAt: string;
  contracts: {
    taronGuard: string;
    demoLender: string;
    yusdcFixture: string;
    authFirstFixture: string;
    mockPool: string;
    circleUsdcSac: string;
    nativeXlmSac: string;
    reflectorCexDex: string;
  };
  wasmHashes: {
    yusdcBad: string;
    yusdcPatched: string;
    yusdcV2: string;
  };
  accounts: {
    admin: string;
    keepers: string[];
    borrower: string;
  };
  quorumK: number;
}

const __dirname = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_DEPLOYMENTS_PATH = resolve(__dirname, "../../deployments/testnet.json");
export const DEFAULT_HORIZON_URL = "https://horizon-testnet.stellar.org";
export const CIRCLE_TESTNET_USDC_ISSUER =
  "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";

export const XLM_USDC_ORDERBOOK_PATH =
  `/order_book?selling_asset_type=native&buying_asset_type=credit_alphanum4` +
  `&buying_asset_code=USDC&buying_asset_issuer=${CIRCLE_TESTNET_USDC_ISSUER}&limit=200`;

export function loadConfig(): DeploymentConfig {
  const path = process.env.TARON_DEPLOYMENTS_PATH ?? DEFAULT_DEPLOYMENTS_PATH;
  const raw = JSON.parse(readFileSync(path, "utf8")) as Omit<DeploymentConfig, "horizonUrl">;
  return {
    ...raw,
    rpcUrl: process.env.TARON_RPC_URL ?? raw.rpcUrl,
    horizonUrl: process.env.TARON_HORIZON_URL ?? DEFAULT_HORIZON_URL,
  };
}
