import { loadConfig, CATALOGUE } from "../src/config.js";
import { EnjinClient } from "../src/enjin/client.js";
import { EnjinOperations, assertSs58Address } from "../src/enjin/operations.js";

/**
 * Milestone verification: confirm the collection, EMBR treasury balance and
 * all eight NFTs exist on-chain.
 *
 * Usage: ENJIN_API_TOKEN=... ENJIN_COLLECTION_ID=... ENJIN_TREASURY_ADDRESS=... npx tsx scripts/verify-deployment.ts
 */
async function main() {
  const config = loadConfig();
  assertSs58Address(config.treasuryAddress, "ENJIN_TREASURY_ADDRESS");
  const client = new EnjinClient(config.graphqlUrl, config.apiToken);
  const ops = new EnjinOperations(client, config.network, config.chain);

  const collection = await ops.findCollectionByOwnerAndName(config.treasuryAddress, CATALOGUE.game.name);
  console.log(
    `Collection "${CATALOGUE.game.name}": ${collection ? `EXISTS (id ${collection.collectionId})` : "MISSING"}`,
  );

  const balances = await ops.accountBalances(config.treasuryAddress);
  const embr = balances.find((b) => b.collectionId === config.collectionId && b.tokenId === String(CATALOGUE.currency.tokenId));
  console.log(
    `EMBR treasury balance: ${embr ? embr.amount : "0"} (expected ${CATALOGUE.currency.initialSupply})`,
  );

  const results: { tokenId: number; name: string; exists: boolean }[] = [];
  for (const fixture of CATALOGUE.nfts) {
    results.push({
      tokenId: fixture.tokenId,
      name: fixture.name,
      exists: await ops.tokenExists(config.collectionId, fixture.tokenId),
    });
  }
  for (const r of results) {
    console.log(`Token ${r.tokenId} (${r.name}): ${r.exists ? "EXISTS" : "MISSING"}`);
  }

  const missing = results.filter((r) => !r.exists);
  const ok = collection != null && embr?.amount === CATALOGUE.currency.initialSupply && missing.length === 0;
  console.log(ok ? "\nMilestone checks PASSED." : "\nMilestone checks FAILED — see lines above.");
  if (!ok) process.exitCode = 1;
}

main().catch((error) => {
  console.error("verify-deployment failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
