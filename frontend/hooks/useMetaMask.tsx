"use client";

import { ethers } from "ethers";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

export function useMetaMask() {
  const [provider, setProvider] = useState<ethers.Eip1193Provider | undefined>(undefined);
  const [chainId, setChainId] = useState<number | undefined>(undefined);
  const [accounts, setAccounts] = useState<string[] | undefined>(undefined);
  const [ethersSigner, setEthersSigner] = useState<ethers.JsonRpcSigner | undefined>(undefined);
  const [ethersReadonlyProvider, setEthersReadonlyProvider] = useState<ethers.ContractRunner | undefined>(undefined);

  const connect = useCallback(async () => {
    const eth = (window as any).ethereum;
    if (!eth) throw new Error("MetaMask not found");
    const accs = await eth.request({ method: "eth_requestAccounts" });
    const chainIdHex = await eth.request({ method: "eth_chainId" });
    setAccounts(accs);
    setChainId(parseInt(chainIdHex, 16));
    setProvider(eth);
  }, []);

  useEffect(() => {
    if (!provider) return;
    const web3 = new ethers.BrowserProvider(provider);
    web3.getSigner().then(setEthersSigner);
    setEthersReadonlyProvider(web3);
  }, [provider]);

  const sameChain = useRef<(id: number | undefined) => boolean>(() => true);
  sameChain.current = (id) => id === chainId;

  const sameSigner = useRef<(s: ethers.JsonRpcSigner | undefined) => boolean>(() => true);
  sameSigner.current = (s) => s?.address === ethersSigner?.address;

  const isConnected = useMemo(() => Boolean(accounts?.length), [accounts]);

  return {
    provider,
    chainId,
    accounts,
    ethersSigner,
    ethersReadonlyProvider,
    sameChain,
    sameSigner,
    connect,
    isConnected,
  } as const;
}


