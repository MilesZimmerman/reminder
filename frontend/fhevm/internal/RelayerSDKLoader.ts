import { SDK_CDN_URL } from "./constants";

export type FhevmRelayerSDKType = {
  initSDK: (options?: unknown) => Promise<boolean>;
  createInstance: (config: unknown) => Promise<any>;
  SepoliaConfig: Record<string, unknown> & { aclContractAddress: `0x${string}` };
  __initialized__?: boolean;
};

export type FhevmWindowType = Window & { relayerSDK: FhevmRelayerSDKType };

type TraceType = (message?: unknown, ...optionalParams: unknown[]) => void;

export class RelayerSDKLoader {
  private _trace?: TraceType;

  constructor(options: { trace?: TraceType }) {
    this._trace = options.trace;
  }

  public isLoaded() {
    if (typeof window === "undefined") {
      throw new Error("RelayerSDKLoader: can only be used in the browser.");
    }
    return isFhevmWindowType(window, this._trace);
  }

  public load(): Promise<void> {
    if (typeof window === "undefined") {
      return Promise.reject(new Error("RelayerSDKLoader: can only be used in the browser."));
    }
    if ("relayerSDK" in window) {
      if (!isFhevmRelayerSDKType((window as any).relayerSDK, this._trace)) {
        throw new Error("RelayerSDKLoader: Unable to load FHEVM Relayer SDK");
      }
      return Promise.resolve();
    }

    return new Promise((resolve, reject) => {
      const existingScript = document.querySelector(`script[src="${SDK_CDN_URL}"]`);
      if (existingScript) {
        if (!isFhevmWindowType(window, this._trace)) {
          reject(new Error("RelayerSDKLoader: invalid window.relayerSDK object."));
        }
        resolve();
        return;
      }

      const script = document.createElement("script");
      script.src = SDK_CDN_URL;
      script.type = "text/javascript";
      script.async = true;
      script.onload = () => {
        if (!isFhevmWindowType(window, this._trace)) {
          reject(new Error("RelayerSDKLoader: relayer SDK script loaded but object invalid."));
        }
        resolve();
      };
      script.onerror = () => reject(new Error(`RelayerSDKLoader: failed to load ${SDK_CDN_URL}`));
      document.head.appendChild(script);
    });
  }
}

export function isFhevmWindowType(win: unknown, trace?: TraceType): win is FhevmWindowType {
  if (typeof win !== "object" || win === null) {
    trace?.("RelayerSDKLoader: window invalid");
    return false;
  }
  if (!("relayerSDK" in win)) {
    trace?.("RelayerSDKLoader: missing relayerSDK");
    return false;
  }
  return isFhevmRelayerSDKType((win as any).relayerSDK, trace);
}

export function isFhevmRelayerSDKType(o: unknown, trace?: TraceType): o is FhevmRelayerSDKType {
  if (!o || typeof o !== "object") return false;
  if (!("initSDK" in o) || typeof (o as any).initSDK !== "function") return false;
  if (!("createInstance" in o) || typeof (o as any).createInstance !== "function") return false;
  if (!("SepoliaConfig" in o) || typeof (o as any).SepoliaConfig !== "object") return false;
  return true;
}


