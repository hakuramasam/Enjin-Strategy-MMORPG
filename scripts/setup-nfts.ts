import { getAddress } from "viem";
import { chainClients } from "../src/chain/client.js";
import { BaseOperations } from "../src/chain/operations.js";
import { TransactionTracker } from "../src/chain/tracker.js";
import { appConfig, CATALOGUE } from "../src/config.js";

/**
 * Mints the initial supply of every catalogue item to the treasury.
 * Idempotent: tokens already fully minted are skipped, partial minting resumes
 * from totalMinted. Requires EMBR_CONTRACT_ADDRESS, ITEMS_CONTRACT_ADDRESS and
 * DEPLOYER_PRIVATE_KEY (the backend minter) in the environment.
 */
async function main() {
  if (!process.env.DEPLOYER_PRIVATE_KEY || !/^0x[0-9a-fA-F]{64}$/.test(process.env.DEPLOYER_PRIVATE_KEY)) {
    throw new Error("DEPLOYER_PRIVATE_KEY must be set to the backend minter key.");
  }
  const config = appConfig();
  if (!config.embrAddress || !config.itemsAddress) {
    throw new Error("Set EMBR_CONTRACT_ADDRESS and ITEMS_CONTRACT_ADDRESS (see deployments/<env>.json).");
  }

  const { publicClient, walletClient } = chainClients({
    rpcUrl: config.rpcUrl,
    chainId: config.chainId,
    privateKey: process.env.DEPLOYER_PRIVATE_KEY as `0x${string}`,
  });
  const ops = new BaseOperations(publicClient, walletClient, config.embrAddress, config.itemsAddress, new TransactionTracker());
  const treasury = getAddress(config.treasuryAddress);

  for (const fixture of CATALOGUE.nfts) {
    const cap = BigInt(fixture.metadata.cap ?? 1);
    const minted = await ops.itemTotalMinted(fixture.tokenId);
    const remaining = cap - minted;
    if (remaining <= 0n) {
      console.log(`Token ${fixture.tokenId} (${fixture.name}) already fully minted — skipping.`);
      continue;
    }
    if (cap === 0n) {
      console.log(`Token ${fixture.tokenId} not configured on-chain — run deploy first.`);
      continue;
    }
    console.log(`Minting ${remaining} × token ${fixture.tokenId} (${fixture.name}) to treasury…`);
    const tx = await ops.mintItem(treasury, fixture.tokenId, remaining);
    console.log(`  confirmed: ${tx.hash}`);
  }

  console.log("\nTreasury holdings after setup:");
  for (const fixture of CATALOGUE.nfts) {
    const balance = await ops.itemBalance(treasury, fixture.tokenId);
    console.log(`  ${fixture.tokenId} ${fixture.name}: ${balance}`);
  }
  console.log(`  EMBR: ${await ops.embrBalance(treasury)}`);
}

main().catch((error) => {
  console.error("setup:nfts failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
