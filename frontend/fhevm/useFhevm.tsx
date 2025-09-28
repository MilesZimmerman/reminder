"use client";

import { ethers } from "ethers";
import { useCallback, useEffect, useRef, useState } from "react";
import { createFhevmInstance } from "./internal/fhevm";

export type FhevmGoState = "idle" | "loading" | "ready" | "error";

export function useFhevm(parameters: {
  provider: string | ethers.Eip1193Provider | undefined;
  chainId: number | undefined;
  enabled?: boolean;
  initialMockChains?: Readonly<Record<number, string>>;
}) {
  const { provider, chainId, initialMockChains, enabled = true } = parameters;

  const [instance, setInstance] = useState<any | undefined>(undefined);
  const [status, setStatus] = useState<FhevmGoState>("idle");
  const [error, setError] = useState<Error | undefined>(undefined);
  const [isRunning, setIsRunning] = useState<boolean>(enabled);
  const [providerChanged, setProviderChanged] = useState<number>(0);
  const abortControllerRef = useRef<AbortController | null>(null);
  const providerRef = useRef<string | ethers.Eip1193Provider | undefined>(provider);
  const chainIdRef = useRef<number | undefined>(chainId);
  const mockChainsRef = useRef<Record<number, string> | undefined>(initialMockChains as Record<number, string> | undefined);

  const refresh = useCallback(() => {
    if (abortControllerRef.current) {
      providerRef.current = undefined;
      chainIdRef.current = undefined;
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    providerRef.current = provider;
    chainIdRef.current = chainId;
    setInstance(undefined);
    setError(undefined);
    setStatus("idle");
    if (provider !== undefined) setProviderChanged((prev) => prev + 1);
  }, [provider, chainId]);

  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => { setIsRunning(enabled); }, [enabled]);

  useEffect(() => {
    if (isRunning === false) {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
      setInstance(undefined);
      setError(undefined);
      setStatus("idle");
      return;
    }
    if (isRunning === true) {
      if (providerRef.current === undefined) {
        setInstance(undefined);
        setError(undefined);
        setStatus("idle");
        return;
      }
      if (!abortControllerRef.current) {
        abortControllerRef.current = new AbortController();
      }
      setStatus("loading");
      setError(undefined);
      const thisSignal = abortControllerRef.current.signal;
      const thisProvider = providerRef.current;
      const thisRpcUrlsByChainId = mockChainsRef.current;
      createFhevmInstance({
        signal: thisSignal,
        provider: thisProvider,
        mockChains: thisRpcUrlsByChainId,
        onStatusChange: (s) => console.log(`[useFhevm] status: ${s}`),
      })
        .then((i) => {
          if (thisSignal.aborted) return;
          setInstance(i);
          setError(undefined);
          setStatus("ready");
        })
        .catch((e) => {
          if (thisSignal.aborted) return;
          setInstance(undefined);
          setError(e);
          setStatus("error");
        });
    }
  }, [isRunning, providerChanged]);

  return { instance, refresh, error, status } as const;
}


