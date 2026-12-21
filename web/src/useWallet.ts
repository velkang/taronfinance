import { useCallback, useState } from "react";
import { connectWallet, recheckWalletNetwork, type NetworkCheckResult } from "./wallet";

export interface WalletState {
  address: string | null;
  networkCheck: NetworkCheckResult | null;
  connecting: boolean;
  error: string | null;
  connect: () => void;
  disconnect: () => void;
  recheck: () => void;
}

export function useWallet(): WalletState {
  const [address, setAddress] = useState<string | null>(null);
  const [networkCheck, setNetworkCheck] = useState<NetworkCheckResult | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const connect = useCallback(async () => {
    setConnecting(true);
    setError(null);
    try {
      const res = await connectWallet();
      setAddress(res.address);
      setNetworkCheck(res.networkCheck);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!msg.toLowerCase().includes("cancel")) setError(msg);
    } finally {
      setConnecting(false);
    }
  }, []);

  const disconnect = useCallback(() => {
    setAddress(null);
    setNetworkCheck(null);
    setError(null);
  }, []);

  const recheck = useCallback(async () => {
    setNetworkCheck(await recheckWalletNetwork());
  }, []);

  return {
    address,
    networkCheck,
    connecting,
    error,
    connect: () => void connect(),
    disconnect,
    recheck: () => void recheck(),
  };
}
