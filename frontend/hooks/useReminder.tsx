"use client";

import { ethers } from "ethers";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FhevmDecryptionSignature, GenericStringStorage } from "../fhevm/FhevmDecryptionSignature";
import { ReminderABI } from "../abi/ReminderABI";
import { ReminderAddresses } from "../abi/ReminderAddresses";

export type ReminderValueType = { handle: string; clear?: string | bigint };

function getReminderByChainId(chainId: number | undefined) {
  if (!chainId) return { abi: ReminderABI.abi } as const;
  const entry = (ReminderAddresses as any)[String(chainId)];
  if (!entry || !("address" in entry)) return { abi: ReminderABI.abi, chainId } as const;
  return { address: entry.address as `0x${string}`, chainId: entry.chainId as number, chainName: entry.chainName as string, abi: ReminderABI.abi } as const;
}

export function useReminder(parameters: {
  instance: any | undefined;
  ethersSigner: ethers.JsonRpcSigner | undefined;
  ethersReadonlyProvider: ethers.ContractRunner | undefined;
  chainId: number | undefined;
  sameChain: React.RefObject<(chainId: number | undefined) => boolean>;
  sameSigner: React.RefObject<(s: ethers.JsonRpcSigner | undefined) => boolean>;
}) {
  const { instance, ethersSigner, ethersReadonlyProvider, chainId, sameChain, sameSigner } = parameters;

  const [message, setMessage] = useState<string>("");
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [isTriggering, setIsTriggering] = useState(false);
  const [taskIds, setTaskIds] = useState<bigint[] | undefined>(undefined);
  const [tasks, setTasks] = useState<Record<string, any>>({});
  const [contentClear, setContentClear] = useState<Record<string, ReminderValueType>>({});

  // Local delete (hide) support
  const hiddenIdsRef = useRef<Set<string>>(new Set());
  const [hiddenTick, setHiddenTick] = useState(0);

  const storage = useRef(new GenericStringStorage());
  const refRefreshing = useRef(false);
  const refCreating = useRef(false);
  const refTriggering = useRef(false);
  const reminderRef = useRef<ReturnType<typeof getReminderByChainId> | undefined>(undefined);

  const reminder = useMemo(() => {
    const r = getReminderByChainId(chainId);
    reminderRef.current = r;
    return r;
  }, [chainId]);

  // Load hidden ids from localStorage
  useEffect(() => {
    try {
      const raw = localStorage.getItem("reminder.hiddenIds");
      if (raw) {
        const arr = JSON.parse(raw) as string[];
        hiddenIdsRef.current = new Set(arr);
        setHiddenTick((v) => v + 1);
      }
    } catch (_) {}
  }, []);

  const hideTaskLocally = useCallback((id: bigint) => {
    const key = String(id);
    if (!hiddenIdsRef.current.has(key)) {
      hiddenIdsRef.current.add(key);
      try {
        localStorage.setItem("reminder.hiddenIds", JSON.stringify(Array.from(hiddenIdsRef.current)));
      } catch (_) {}
      setHiddenTick((v) => v + 1);
    }
  }, []);

  // Encode text into 32 bytes: [len(1 byte)] + content bytes (<=31), zero-padded
  const encodeTextToUint256 = useCallback((text: string): bigint => {
    const bytes = ethers.toUtf8Bytes(text);
    const len = Math.min(bytes.length, 31);
    const arr = new Uint8Array(32);
    arr[0] = len;
    for (let i = 0; i < len; i++) arr[1 + i] = bytes[i];
    const hex = ethers.hexlify(arr);
    return BigInt(hex);
  }, []);

  // Decode 32-byte value back to text using the same scheme; fallback to decimal string
  const tryDecodeUint256ToText = useCallback((value: bigint | string): string => {
    let v: bigint;
    try {
      v = typeof value === "bigint" ? value : BigInt(value);
    } catch {
      return String(value);
    }
    const hex = ethers.toBeHex(v, 32);
    const arr = ethers.getBytes(hex);
    const len = Math.min(arr[0] ?? 0, 31);
    if (len === 0) return "";
    try {
      const slice = arr.slice(1, 1 + len);
      return ethers.toUtf8String(slice);
    } catch {
      return String(v);
    }
  }, []);

  const formatEpochSeconds = useCallback((seconds: any): string => {
    const n = Number(seconds ?? 0);
    if (!Number.isFinite(n) || n <= 0) return "";
    const d = new Date(n * 1000);
    const pad = (x: number) => String(x).padStart(2, "0");
    const Y = d.getFullYear();
    const M = pad(d.getMonth() + 1);
    const D = pad(d.getDate());
    const h = pad(d.getHours());
    const m = pad(d.getMinutes());
    const s = pad(d.getSeconds());
    return `${Y}-${M}-${D} ${h}:${m}:${s}`;
  }, []);

  const contractRunner = useMemo(() => {
    if (!reminder.address || !ethersReadonlyProvider) return undefined;
    return new ethers.Contract(reminder.address, reminder.abi, ethersReadonlyProvider);
  }, [reminder.address, reminder.abi, ethersReadonlyProvider]);

  const contractWriter = useMemo(() => {
    if (!reminder.address || !ethersSigner) return undefined;
    return new ethers.Contract(reminder.address, reminder.abi, ethersSigner);
  }, [reminder.address, reminder.abi, ethersSigner]);

  const refreshMyTaskIds = useCallback(() => {
    if (refRefreshing.current) return;
    if (!reminder.address) { setTaskIds(undefined); return; }
    refRefreshing.current = true; setIsRefreshing(true);
    const thisAddress = reminder.address; const thisChainId = reminder.chainId;
    const signerAddress = (ethersSigner as any)?.address as string | undefined;
    const call = () => {
      if (contractWriter) {
        return (contractWriter as any).getMyTaskIds();
      }
      if (contractRunner && signerAddress) {
        return (contractRunner as any).getMyTaskIds({ from: signerAddress });
      }
      return Promise.resolve([] as bigint[]);
    };
    call().then((ids: bigint[]) => {
      if (!sameChain.current(thisChainId) || thisAddress !== reminderRef.current?.address) return;
      setTaskIds(ids);
    }).finally(() => { refRefreshing.current = false; setIsRefreshing(false); });
  }, [contractRunner, contractWriter, reminder.address, reminder.chainId, sameChain, ethersSigner]);

  useEffect(() => { refreshMyTaskIds(); }, [refreshMyTaskIds]);

  const refreshTask = useCallback((id: bigint) => {
    if (!contractRunner) return;
    const thisAddress = reminder.address; const thisChainId = reminder.chainId;
    contractRunner.getTask(id).then((res: any) => {
      if (!sameChain.current(thisChainId) || thisAddress !== reminderRef.current?.address) return;
      setTasks((prev) => ({ ...prev, [String(id)]: res }));
    });
  }, [contractRunner, reminder.address, reminder.chainId, sameChain]);

  useEffect(() => { (taskIds ?? []).forEach((id) => refreshTask(id)); }, [taskIds, refreshTask]);

  // Listen chain events to auto-refresh and show toast when triggered
  useEffect(() => {
    if (!contractRunner) return;
    const onTriggered = (id: bigint) => { refreshTask(id); };
    const filter = (contractRunner as any).filters?.ReminderTriggered;
    let listener: any;
    if (filter) {
      listener = (contractRunner as any).on(filter, onTriggered);
    } else {
      (contractRunner as any).on("ReminderTriggered", onTriggered);
    }
    return () => {
      try {
        if (filter) (contractRunner as any).off(filter, onTriggered);
        else (contractRunner as any).off("ReminderTriggered", onTriggered);
      } catch (_) {}
    };
  }, [contractRunner, refreshTask]);

  // Auto-detect due tasks locally and prompt user to sign trigger transaction
  const promptedIdsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!contractWriter) return;
    const timer = setInterval(() => {
      if (refTriggering.current) return;
      const now = Math.floor(Date.now() / 1000);
      const ids = (taskIds ?? []).slice();
      for (const id of ids) {
        const t = tasks[String(id)];
        if (!t) continue;
        const triggerAt = Number(t[1]);
        const cancelled = Boolean(t[2]);
        const triggered = Boolean(t[3]);
        const key = String(id);
        if (!cancelled && !triggered && triggerAt > 0 && triggerAt <= now && !promptedIdsRef.current.has(key)) {
          promptedIdsRef.current.add(key);
          try { alert(`Reminder ${key} is due. Click OK to open wallet and trigger the transaction.`); } catch (_) {}
          (async () => {
            refTriggering.current = true; setIsTriggering(true);
            try {
              const tx = await (contractWriter as any).triggerDue([id]);
              await tx.wait();
              refreshTask(id);
            } catch (_) {
              // ignore
            } finally {
              refTriggering.current = false; setIsTriggering(false);
            }
          })();
          break; // one at a time
        }
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [contractWriter, taskIds, tasks, refreshTask]);

  const createTask = useCallback(async (triggerAt: number, plainText: string) => {
    if (refCreating.current) return; if (!contractWriter || !instance || !ethersSigner) return;
    refCreating.current = true; setIsCreating(true); setMessage("Encrypting & creating task...");
    try {
      const input = instance.createEncryptedInput(reminder.address, ethersSigner.address);
      const encoded = encodeTextToUint256(plainText);
      input.add256(encoded);
      const enc = await input.encrypt();
      const tx = await contractWriter.createTask(BigInt(triggerAt), enc.handles[0], enc.inputProof);
      await tx.wait();
      setMessage(`Created task tx=${tx.hash}`);
      refreshMyTaskIds();
    } catch (e) {
      setMessage("Create failed: " + (e as Error).message);
    } finally {
      refCreating.current = false; setIsCreating(false);
    }
  }, [contractWriter, instance, ethersSigner, reminder.address, refreshMyTaskIds, encodeTextToUint256]);

  const cancelTask = useCallback(async (id: bigint) => {
    if (!contractWriter) return; setMessage("Cancelling...");
    const tx = await contractWriter.cancelTask(id); await tx.wait();
    refreshTask(id);
  }, [contractWriter, refreshTask]);

  const decryptContent = useCallback(async (id: bigint) => {
    const t = tasks[String(id)]; if (!t || !instance || !ethersSigner || !reminder.address) return;
    const handle = t[4] as string; // content handle position per getTask returns
    const sig = await FhevmDecryptionSignature.loadOrSign(
      instance,
      [reminder.address as `0x${string}`],
      ethersSigner,
      storage.current
    );
    if (!sig) { setMessage("Unable to build decryption signature"); return; }
    const res = await instance.userDecrypt(
      [{ handle, contractAddress: reminder.address }],
      sig.privateKey,
      sig.publicKey,
      sig.signature,
      sig.contractAddresses,
      sig.userAddress,
      sig.startTimestamp,
      sig.durationDays
    );
    const raw = res[handle];
    const decoded = tryDecodeUint256ToText(raw);
    setContentClear((prev) => ({ ...prev, [String(id)]: { handle, clear: decoded } }));
  }, [tasks, instance, ethersSigner, reminder.address]);

  const triggerDue = useCallback(async (ids: bigint[]) => {
    if (refTriggering.current) return; if (!contractWriter) return;
    refTriggering.current = true; setIsTriggering(true);
    try {
      const tx = await contractWriter.triggerDue(ids);
      await tx.wait();
      ids.forEach((id) => refreshTask(id));
    } finally {
      refTriggering.current = false; setIsTriggering(false);
    }
  }, [contractWriter, refreshTask]);

  const CreateForm = (props: any) => {
    const [whenLocal, setWhenLocal] = useState<string>("");
    const [text, setText] = useState<string>("");
    return (
      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Reminder Date & Time
          </label>
          <input 
            type="datetime-local" 
            step="1" 
            className="input-field"
            value={whenLocal} 
            onChange={(e) => setWhenLocal(e.target.value)} 
          />
        </div>
        
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Reminder Content
          </label>
          <textarea 
            placeholder="Enter your reminder message..."
            className="input-field resize-none h-24"
            value={text} 
            onChange={(e) => setText(e.target.value)} 
          />
        </div>
        
        <button
          disabled={isCreating}
          className="btn-primary w-full flex items-center justify-center gap-2"
          onClick={() => {
            if (!whenLocal) { setMessage("Please select date and time"); return; }
            const ms = new Date(whenLocal).getTime();
            if (Number.isNaN(ms)) { setMessage("Invalid date and time"); return; }
            const seconds = Math.floor(ms / 1000);
            createTask(seconds, text);
          }}
        >
          {isCreating ? (
            <>
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
              Creating...
            </>
          ) : (
            <>
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
              Create Reminder
            </>
          )}
        </button>
        
        {message && (
          <div className={`p-3 rounded-lg text-sm ${
            message.includes('Created') ? 'bg-green-50 text-green-800 border border-green-200' :
            message.includes('failed') || message.includes('Invalid') ? 'bg-red-50 text-red-800 border border-red-200' :
            'bg-blue-50 text-blue-800 border border-blue-200'
          }`}>
            {message}
          </div>
        )}
      </div>
    );
  };

  const TaskList = (props: any) => {
    const ids = Array.from(taskIds ?? [])
      .filter((id) => !hiddenIdsRef.current.has(String(id)))
      .sort((a, b) => (a === b ? 0 : a < b ? 1 : -1));
    return (
      <div className="space-y-4">
        {ids.length === 0 ? (
          <div className="text-center py-12">
            <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <svg className="w-8 h-8 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
              </svg>
            </div>
            <h3 className="text-lg font-medium text-gray-900 mb-2">No Reminders Yet</h3>
            <p className="text-gray-600">Create your first encrypted reminder to get started.</p>
          </div>
        ) : (
          ids.map((id) => {
            const t = tasks[String(id)];
            const clear = contentClear[String(id)];
            const handle = t?.[4];
            const isTriggered = Boolean(t?.[3]);
            const isCancelled = Boolean(t?.[2]);
            const triggerTime = formatEpochSeconds(t?.[1]);
            const now = Math.floor(Date.now() / 1000);
            const triggerAt = Number(t?.[1]);
            const isPastDue = triggerAt > 0 && triggerAt <= now;
            
            return (
              <div key={String(id)} className="bg-white border border-gray-200 rounded-lg p-6 hover:shadow-md transition-shadow">
                <div className="flex items-start justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <div className={`w-3 h-3 rounded-full ${
                      isCancelled ? 'bg-red-400' :
                      isTriggered ? 'bg-blue-400' :
                      isPastDue ? 'bg-orange-400' : 'bg-green-400'
                    }`}></div>
                    <div>
                      <h4 className="font-medium text-gray-900">Reminder #{String(id)}</h4>
                      <p className="text-sm text-gray-600">
                        {triggerTime ? `Scheduled for ${triggerTime}` : 'No schedule set'}
                      </p>
                    </div>
                  </div>
                  
                  <div className="flex items-center gap-2">
                    {isCancelled && <span className="status-cancelled">Cancelled</span>}
                    {isTriggered && <span className="status-completed">Triggered</span>}
                    {!isCancelled && !isTriggered && isPastDue && <span className="status-pending">Due</span>}
                    {!isCancelled && !isTriggered && !isPastDue && <span className="status-active">Scheduled</span>}
                  </div>
                </div>

                {isTriggered && (
                  <div className="mb-4 p-4 bg-gray-50 rounded-lg">
                    <div className="text-sm text-gray-600 mb-2">
                      <strong>Content Handle:</strong> {handle}
                    </div>
                    <div className="text-sm">
                      <strong className="text-gray-700">Decrypted Content:</strong>
                      <div className="mt-1 p-2 bg-white border rounded text-gray-900">
                        {clear?.clear ? String(clear.clear) : (
                          <span className="text-gray-500 italic">Click "Decrypt" to view content</span>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                 <div className="flex items-center gap-3">
                  <button 
                    onClick={() => decryptContent(id)}
                    className="btn-secondary flex items-center gap-2"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                    </svg>
                    Decrypt
                  </button>
                  
                  {!isCancelled && !isTriggered && (
                    <button 
                      onClick={() => cancelTask(id)}
                      className="btn-danger flex items-center gap-2"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                      Cancel
                    </button>
                  )}

                   <button
                     onClick={() => hideTaskLocally(id)}
                     className="btn-outline flex items-center gap-2"
                   >
                     <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                       <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                     </svg>
                     Delete(hide from list)
                   </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    );
  };

  const TriggerPanel = (props: any) => {
    const [ids, setIds] = useState<string>("");
    return (
      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Reminder IDs (comma separated)
          </label>
          <input 
            placeholder="e.g., 1, 2, 3"
            className="input-field"
            value={ids} 
            onChange={(e) => setIds(e.target.value)} 
          />
          <p className="text-xs text-gray-500 mt-1">
            Enter the IDs of reminders you want to trigger manually. Only past due reminders that are not cancelled and not triggered can be triggered.
          </p>
        </div>
        
        <button 
          disabled={isTriggering || !ids.trim()}
          className="btn-primary flex items-center justify-center gap-2"
          onClick={() => triggerDue(ids.split(",").filter(Boolean).map((s) => BigInt(s.trim())))}
        >
          {isTriggering ? (
            <>
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
              Triggering...
            </>
          ) : (
            <>
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.828 14.828a4 4 0 01-5.656 0M9 10h1.586a1 1 0 01.707.293l2.414 2.414a1 1 0 00.707.293H15M9 10V9a2 2 0 012-2h2a2 2 0 012 2v1M9 10v5a2 2 0 002 2h2a2 2 0 002-2v-5" />
              </svg>
              Trigger Reminders
            </>
          )}
        </button>
      </div>
    );
  };

  const canUse = useMemo(() => Boolean(reminder.address && instance && ethersSigner), [reminder.address, instance, ethersSigner]);

  return { reminderAddress: reminder.address, canUse, CreateForm, TaskList, TriggerPanel, message } as const;
}


