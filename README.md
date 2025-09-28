# FHEVM Reminder

Encrypted on-chain reminders using Zama FHEVM. This repository contains:
- `backend`: Hardhat project with the Zama FHEVM plugin and a `Reminder` smart contract
- `frontend`: Next.js DApp that creates, lists, triggers, and decrypts reminders

The app stores reminder content as encrypted handles and only reveals content upon user-authorized decryption.


## Prerequisites
- Node.js >= 20 and npm >= 7
- Git
- MetaMask (desktop browser)
- Windows, macOS, or Linux

Notes:
- On Windows, run commands in PowerShell or your preferred terminal. The frontend script does not auto-start a node on Windows, so start the Hardhat node manually.


## Repo Structure
- `backend/`: Hardhat + FHEVM plugin, deployment scripts, TypeChain, keeper script
- `frontend/`: Next.js app, FHEVM Relayer SDK or mock instance, hooks and UI
- `demo.mp4`: Short demo video


## Quick Start (Local Development)
This flow runs everything against a local Hardhat node at `http://127.0.0.1:8545` with chainId `31337` and uses the FHEVM mock instance exposed by the Hardhat node.

### 1) Install dependencies
In two terminals, one for each package:

```bash
# Terminal A (backend)
cd backend
npm install

# Terminal B (frontend)
cd frontend
npm install
```

### 2) Start a local Hardhat node with the FHEVM plugin
From `backend`:

```bash
npx hardhat node
```

Keep this running. The node (with @fhevm/hardhat-plugin) exposes `fhevm_relayer_metadata` which lets the frontend use a local FHEVM mock instance for encryption/decryption.

### 3) Deploy the contract to the local node
In a new terminal from `backend`:

```bash
# Option A (explicit):
npx hardhat deploy --network localhost

# Option B (package script - points to localhost:8545):
npm run deploy:localhost
```

This generates `backend/deployments/localhost/Reminder.json` used by the frontend ABI/address generator.

### 4) Generate ABI and addresses (frontend)
From `frontend`:

```bash
npm run genabi
```

This writes:
- `frontend/abi/ReminderABI.ts`
- `frontend/abi/ReminderAddresses.ts`

The script searches for `backend/deployments/{localhost|anvil}/Reminder.json` and prefers local deployments.

### 5) Run the frontend (Next.js)
From `frontend`:

```bash
npm run dev
```

Open the URL printed by Next.js (typically `http://localhost:3000`).

### 6) Connect MetaMask to the local chain
- Add a network in MetaMask:
  - Name: Hardhat (local)
  - RPC URL: `http://127.0.0.1:8545`
  - Chain ID: `31337`
  - Currency symbol: `ETH`
- Import one of the private keys printed by `npx hardhat node` so your account has test ETH.
- Click “Connect MetaMask” in the app.

### 7) Use the app
- Create a reminder: pick a date/time and enter content
- Wait until the scheduled time, then the app will prompt you to trigger the reminder transaction, or use the “Manual Trigger” panel to trigger by IDs
- Click “Decrypt” to decrypt the encrypted content handle (uses the local FHEVM mock instance)


## Optional: Auto-Trigger with Keeper
A small script monitors created tasks and triggers any that are due.

Environment variables (PowerShell examples shown):
```powershell
# Use one of the Hardhat local accounts (from `hardhat node` output)
$env:KEEPER_PRIVATE_KEY = "0xYOUR_LOCAL_PRIVATE_KEY"

# For local (defaults to http://127.0.0.1:8545):
npm run keeper --prefix backend -- --network localhost
```

You can also specify RPC explicitly:
```powershell
$env:KEEPER_PRIVATE_KEY = "0xYOUR_LOCAL_PRIVATE_KEY"
$env:KEEPER_RPC_URL = "http://127.0.0.1:8545"
npm run keeper --prefix backend -- --network localhost
```

The keeper prints triggering batches and transaction hashes when it fires reminders.


## Deploy to Sepolia (Testnet)
1) Configure Hardhat variables (persisted via Hardhat vars):
```bash
cd backend
npx hardhat vars set MNEMONIC "seed phrase for deployer"
npx hardhat vars set INFURA_API_KEY "your_infura_key"
# Optional for contract verification:
npx hardhat vars set ETHERSCAN_API_KEY "your_etherscan_key"
```

2) Deploy:
```bash
npm run deploy:sepolia
```

3) Regenerate frontend ABI/addresses:
```bash
cd ../frontend
npm run genabi
```

4) Switch MetaMask to Sepolia, fund your account with test ETH, and run the frontend:
```bash
npm run dev
```

Notes:
- When connected to Sepolia, the frontend loads the Relayer SDK from Zama CDN and uses `SepoliaConfig` for the FHEVM system. The `ReminderAddresses.ts` file will contain the deployed Sepolia address.


## Troubleshooting
- Frontend says it cannot find deployments:
  - Run the backend deployment first. Ensure `backend/deployments/localhost/Reminder.json` (or `anvil`) exists before running `npm run dev` in `frontend`.
- Local encryption/decryption not working:
  - Make sure you started the Hardhat node from the `backend` project so the FHEVM plugin exposes relayer metadata. The frontend relies on that to create a local FHEVM mock instance.
- MetaMask shows the wrong network:
  - Switch to the 31337 local network or Sepolia to match your target.
- On Windows, the frontend will not try to auto-start a node:
  - Always start the node manually with `npx hardhat node`.
- TypeChain/types missing or stale:
  - From `backend`, run `npm run compile` or `npm run typechain`.
- Contract address is `0x000...` on Sepolia in the frontend:
  - Deploy the contract to Sepolia and run `npm run genabi` again in `frontend`.


## Scripts Reference
Backend (from `backend/`):
- `npm run compile`: Compile contracts
- `npm run deploy`: Deploy to the in-process Hardhat network (ephemeral)
- `npm run deploy:localhost`: Deploy to local node at `http://localhost:8545` (chainId 31337)
- `npm run test`: Run tests
- `npm run typechain`: Generate TypeChain types
- `npm run keeper`: Start the auto-trigger process (requires `KEEPER_PRIVATE_KEY`)

Frontend (from `frontend/`):
- `npm run dev`: Generate ABI & start Next.js dev server (Turbopack)
- `npm run dev-webpack`: Same as dev but using Webpack
- `npm run genabi`: Generate ABI/addresses from backend deployments
- `npm run build` / `npm run start`: Production build/start


## License
This project is licensed under the BSD-3-Clause-Clear license.
