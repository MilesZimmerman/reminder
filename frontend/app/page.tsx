"use client";

import { useFhevm } from "../fhevm/useFhevm";
import { useMetaMask } from "../hooks/useMetaMask";
import { useReminder } from "../hooks/useReminder";
import { WalletIcon, ShieldIcon, BellIcon, LoadingSpinner } from "../components/Icons";

export default function Page() {
  const {
    provider,
    chainId,
    ethersSigner,
    ethersReadonlyProvider,
    sameChain,
    sameSigner,
    connect,
    isConnected,
  } = useMetaMask();

  const { instance, status, error } = useFhevm({ provider, chainId, enabled: true });

  const reminder = useReminder({
    instance,
    ethersSigner,
    ethersReadonlyProvider,
    chainId,
    sameChain,
    sameSigner,
  });

  if (!isConnected) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <div className="max-w-md w-full">
          <div className="text-center mb-8">
            <div className="mx-auto w-16 h-16 bg-primary-100 rounded-full flex items-center justify-center mb-4">
              <WalletIcon className="w-8 h-8 text-primary-600" />
            </div>
            <h1 className="text-3xl font-bold text-gray-900 mb-2">FHEVM Reminder</h1>
            <p className="text-gray-600">Secure, private reminders on the blockchain</p>
          </div>
          
          <div className="card text-center">
            <div className="mb-6">
              <ShieldIcon className="w-12 h-12 text-primary-500 mx-auto mb-4" />
              <h2 className="text-xl font-semibold text-gray-900 mb-2">Connect Your Wallet</h2>
              <p className="text-gray-600 text-sm">
                Connect MetaMask to start creating secure, encrypted reminders powered by Zama's FHEVM technology.
              </p>
            </div>
            
            <button 
              onClick={connect} 
              className="btn-primary w-full flex items-center justify-center gap-2"
            >
              <WalletIcon className="w-5 h-5" />
              Connect MetaMask
            </button>
          </div>
          
          <div className="mt-8 text-center text-sm text-gray-500">
            <p>Powered by Zama FHEVM • Fully Homomorphic Encryption</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      {/* Header */}
      <header className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 bg-primary-600 rounded-lg flex items-center justify-center">
                <BellIcon className="w-5 h-5 text-white" />
              </div>
              <h1 className="text-xl font-bold text-gray-900">FHEVM Reminder</h1>
            </div>
            
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2">
                <div className={`w-2 h-2 rounded-full ${
                  status === 'ready' ? 'bg-green-400' : 
                  status === 'loading' ? 'bg-yellow-400' : 'bg-red-400'
                }`}></div>
                <span className="text-sm text-gray-600">
                  FHE Status: {status}
                  {status === 'loading' && <LoadingSpinner className="w-4 h-4 ml-2 inline" />}
                </span>
              </div>
              
              {chainId && (
                <div className="px-3 py-1 bg-gray-100 rounded-full text-sm text-gray-600">
                  Chain: {chainId}
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {error && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg">
            <div className="flex items-center gap-2">
              <div className="w-5 h-5 bg-red-500 rounded-full flex items-center justify-center">
                <span className="text-white text-xs">!</span>
              </div>
              <span className="text-red-800 font-medium">Error:</span>
              <span className="text-red-700">{error.message}</span>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Create Task Section */}
          <div className="lg:col-span-1">
            <div className="card">
              <div className="flex items-center gap-3 mb-6">
                <div className="w-10 h-10 bg-primary-100 rounded-lg flex items-center justify-center">
                  <BellIcon className="w-5 h-5 text-primary-600" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold text-gray-900">Create Reminder</h2>
                  <p className="text-sm text-gray-600">Set up a new encrypted reminder</p>
                </div>
              </div>
              <reminder.CreateForm {...reminder} />
            </div>
          </div>

          {/* Tasks List Section */}
          <div className="lg:col-span-2">
            <div className="card">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center">
                    <ShieldIcon className="w-5 h-5 text-green-600" />
                  </div>
                  <div>
                    <h2 className="text-lg font-semibold text-gray-900">My Reminders</h2>
                    <p className="text-sm text-gray-600">Manage your encrypted reminders</p>
                  </div>
                </div>
              </div>
              <reminder.TaskList {...reminder} />
            </div>
          </div>
        </div>

        {/* Trigger Panel */}
        <div className="mt-8">
          <div className="card">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 bg-orange-100 rounded-lg flex items-center justify-center">
                <BellIcon className="w-5 h-5 text-orange-600" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-gray-900">Manual Trigger</h2>
                <p className="text-sm text-gray-600">Manually trigger specific reminders</p>
              </div>
            </div>
            <reminder.TriggerPanel {...reminder} />
          </div>
        </div>
      </main>
    </div>
  );
}


