import * as fs from "fs";
import * as path from "path";
import { ethers } from "ethers";

type NetworkName = "anvil" | "localhost" | "sepolia";

function parseArgs(): { network: NetworkName; rpcUrl: string; privateKey: string } {
  const argv = process.argv.slice(2);
  let network: NetworkName = "anvil";
  for (let i = 0; i < argv.length; i++) {
    if ((argv[i] === "--network" || argv[i] === "-n") && argv[i + 1]) {
      network = argv[i + 1] as NetworkName;
    }
  }
  const rpcUrl = process.env.KEEPER_RPC_URL
    || (network === "sepolia" ? "https://sepolia.infura.io/v3/" + (process.env.INFURA_API_KEY || "") : "http://127.0.0.1:8545");
  const privateKey = process.env.KEEPER_PRIVATE_KEY || "";
  if (!privateKey) {
    console.error("[keeper] Missing KEEPER_PRIVATE_KEY env.");
    process.exit(1);
  }
  return { network, rpcUrl, privateKey };
}

function loadDeployment(network: NetworkName): { address: string; abi: any } {
  const file = path.resolve(__dirname, `../deployments/${network}/Reminder.json`);
  if (!fs.existsSync(file)) {
    console.error(`[keeper] deployment not found: ${file}`);
    process.exit(1);
  }
  const json = JSON.parse(fs.readFileSync(file, "utf-8"));
  const address: string = json.address;
  const abi: any = json.abi;
  if (!address || !address.startsWith("0x")) {
    console.error(`[keeper] invalid address in deployment: ${address}`);
    process.exit(1);
  }
  return { address, abi };
}

async function main() {
  const { network, rpcUrl, privateKey } = parseArgs();
  const { address, abi } = loadDeployment(network);

  const provider = new ethers.JsonRpcProvider(rpcUrl);
  const wallet = new ethers.Wallet(privateKey, provider);
  const contract = new ethers.Contract(address, abi, provider);
  const writer = contract.connect(wallet);

  console.log(`[keeper] network=${network} address=${address} signer=${await wallet.getAddress()}`);

  // Track known task ids from TaskCreated events
  const known = new Set<bigint>();
  const idFromLog = (log: any): bigint => (log.args?.id as bigint) ?? BigInt(0);

  const bootstrap = async () => {
    const current = await provider.getBlockNumber();
    const from = Math.max(0, current - 100_000);
    const logs = await contract.queryFilter(contract.filters.TaskCreated, from, current);
    logs.forEach((l: any) => known.add(idFromLog(l)));
    console.log(`[keeper] bootstrap known tasks: ${known.size}`);
  };

  await bootstrap();

  contract.on(contract.filters.TaskCreated, (id: bigint) => {
    known.add(id);
  });

  const tick = async () => {
    try {
      const now = Math.floor(Date.now() / 1000);
      const due: bigint[] = [];
      for (const id of known) {
        try {
          const t = await contract.getTask(id);
          const triggerAt = Number(t[1]);
          const cancelled = Boolean(t[2]);
          const triggered = Boolean(t[3]);
          if (!cancelled && !triggered && triggerAt <= now) {
            due.push(id);
          }
        } catch (_) {
          // skip
        }
        if (due.length >= 20) break; // avoid too large batch
      }
      if (due.length > 0) {
        console.log(`[keeper] triggering ${due.length} tasks: ${due.map(String).join(",")}`);
        const tx = await writer.triggerDue(due);
        await tx.wait();
        console.log(`[keeper] triggered tx=${tx.hash}`);
      }
    } catch (e) {
      console.error(`[keeper] tick error: ${(e as Error).message}`);
    }
  };

  setInterval(tick, 5_000);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});


