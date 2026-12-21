import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { encodeFunctionData, getAddress } from "viem";
import { chainClients } from "../src/chain/client.js";
import { EMBERVEIL_ITEMS_ABI } from "../src/chain/abis.js";
import { TransactionTracker } from "../src/chain/tracker.js";
import { appConfig, CATALOGUE } from "../src/config.js";
import { compileAll, loadArtifact } from "./lib/compile.js";

/**
 * Deploys the Emberveil economy to Base Mainnet (or any EVM chain — the same
 * script deploys to Robinhood Chain by changing RPC/chain-id configuration):
 *   1. EmberveilShards  — EMBR ERC-20, initial supply minted to the treasury.
 *   2. EmberveilItems   — ERC-1155 item collection, MINTER_ROLE granted to the
 *                         backend signer, per-token caps configured from the
 *                         token catalogue.
 * Writes deployments/<env>.json; never logs the deployer key.
 */
async function main() {
  if (!process.env.DEPLOYER_PRIVATE_KEY || !/^0x[0-9a-fA-F]{64}$/.test(process.env.DEPLOYER_PRIVATE_KEY)) {
    throw new Error("DEPLOYER_PRIVATE_KEY must be set to the backend deployer key (64-hex, 0x-prefixed).");
  }
  const config = appConfig();
  if (!existsSync("artifacts/EmberveilShards.json") || !existsSync("artifacts/EmberveilItems.json")) {
    console.log("Artifacts missing — compiling contracts…");
    compileAll();
  }
  const shards = loadArtifact("EmberveilShards");
  const items = loadArtifact("EmberveilItems");

  const { publicClient, walletClient } = chainClients({
    rpcUrl: config.rpcUrl,
    chainId: config.chainId,
    privateKey: process.env.DEPLOYER_PRIVATE_KEY as `0x${string}`,
  });

  const tracker = new TransactionTracker();
  const deployment = {
    env: config.envId,
    chainId: config.chainId,
    deployedAt: new Date().toISOString(),
    deployer: walletClient.account.address,
    treasury: config.treasuryAddress,
    backendMinter: config.backendMinterAddress,
    contracts: {} as Record<string, { address: string; txHash: string }>,
  };

  console.log(`Deploying EmberveilShards (EMBR) to chain ${config.chainId}…`);
  const shardsHash = await walletClient.deployContract({
    abi: shards.abi as never,
    bytecode: shards.bytecode as `0x${string}`,
    args: [config.treasuryAddress],
  });
  tracker.track({ hash: shardsHash, kind: "deploy:EmberveilShards", details: { treasury: config.treasuryAddress } });
  const shardsReceipt = await publicClient.waitForTransactionReceipt({ hash: shardsHash });
  tracker.recordReceipt(shardsHash, shardsReceipt.status, shardsReceipt.blockNumber);
  if (!shardsReceipt.contractAddress) throw new Error("EmberveilShards deployment failed.");
  const embrAddress = getAddress(shardsReceipt.contractAddress);
  deployment.contracts.EmberveilShards = { address: embrAddress, txHash: shardsHash };
  console.log(`  EMBR at ${embrAddress}`);

  console.log("Deploying EmberveilItems (ERC-1155)…");
  const itemsHash = await walletClient.deployContract({
    abi: items.abi as never,
    bytecode: items.bytecode as `0x${string}`,
    args: [config.treasuryAddress, config.backendMinterAddress, config.metadataBaseUrl.replace(/\/$/, "") + "/"],
  });
  tracker.track({ hash: itemsHash, kind: "deploy:EmberveilItems", details: { minter: config.backendMinterAddress } });
  const itemsReceipt = await publicClient.waitForTransactionReceipt({ hash: itemsHash });
  tracker.recordReceipt(itemsHash, itemsReceipt.status, itemsReceipt.blockNumber);
  if (!itemsReceipt.contractAddress) throw new Error("EmberveilItems deployment failed.");
  const itemsAddress = getAddress(itemsReceipt.contractAddress);
  deployment.contracts.EmberveilItems = { address: itemsAddress, txHash: itemsHash };
  console.log(`  Items at ${itemsAddress}`);

  console.log("Configuring item caps from the token catalogue…");
  for (const fixture of CATALOGUE.nfts) {
    const cap = BigInt(fixture.metadata.cap ?? 1);
    const data = encodeFunctionData({
      abi: EMBERVEIL_ITEMS_ABI,
      functionName: "configureItem",
      args: [BigInt(fixture.tokenId), cap, fixture.category],
    });
    const hash = await walletClient.sendTransaction({ to: itemsAddress, data });
    tracker.track({ hash, kind: "configureItem", details: { tokenId: fixture.tokenId, cap: cap.toString() } });
    const receipt = await publicClient.waitForTransactionReceipt({ hash });
    tracker.recordReceipt(hash, receipt.status, receipt.blockNumber);
    if (receipt.status !== "success") throw new Error(`configureItem failed for token ${fixture.tokenId}.`);
    console.log(`  Token ${fixture.tokenId} (${fixture.category}) cap ${cap}`);
  }

  const outDir = join("deployments");
  mkdirSync(outDir, { recursive: true });
  const outFile = join(outDir, `${config.envId}.json`);
  writeFileSync(outFile, JSON.stringify(deployment, null, 2) + "\n");

  console.log("\nDeployment complete. Tracked transactions:");
  for (const tx of tracker.all()) console.log(`  [${tx.state}] ${tx.kind} ${tx.hash}`);
  console.log(`\nDeployment record written to ${outFile}`);
  console.log("Set these in .env before running other scripts:");
  console.log(`  EMBR_CONTRACT_ADDRESS=${embrAddress}`);
  console.log(`  ITEMS_CONTRACT_ADDRESS=${itemsAddress}`);
}

main().catch((error) => {
  console.error("deploy failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
