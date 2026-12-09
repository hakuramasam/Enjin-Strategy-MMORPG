import { loadConfig } from "../src/config.js";
import { EnjinClient } from "../src/enjin/client.js";
import { EnjinOperations, assertSs58Address } from "../src/enjin/operations.js";
import { TransactionTracker } from "../src/enjin/tracker.js";
import { buildTokenMetadata, validateMetadata } from "../src/metadata/generator.js";

/**
 * Step 4: create NFT assets 1001-1008. One creation request per token ID,
 * each with initial supply 1 and COLLAPSING_SUPPLY cap 1. Token IDs are
 * checked for existence first; existing tokens are skipped.
 *
 * Usage: ENJIN_API_TOKEN=... ENJIN_COLLECTION_ID=... npx tsx scripts/create-nfts.ts
 */
async function main() {
  const config = loadConfig();
  assertSs58Address(config.treasuryAddress, "ENJIN_TREASURY_ADDRESS");
  const client = new EnjinClient(config.graphqlUrl, config.apiToken);
  const ops = new EnjinOperations(client);
  const tracker = new TransactionTracker();

  const { CATALOGUE } = await import("../src/config.js");
  const siteBaseUrl = "https://emberveil.example";
  const txIds: number[] = [];

  for (const fixture of CATALOGUE.nfts) {
    if (await ops.tokenExists(config.collectionId, fixture.tokenId)) {
      console.log(`Token ${fixture.tokenId} (${fixture.name}) already exists; skipping.`);
      continue;
    }

    const metadata = buildTokenMetadata(fixture, { siteBaseUrl, metadataBaseUrl: config.metadataBaseUrl });
    validateMetadata(metadata, fixture.tokenId);

    const tx = await ops.createToken(config.collectionId, config.treasuryAddress, {
      tokenId: { integer: fixture.tokenId },
      initialSupply: "1",
      cap: { type: "COLLAPSING_SUPPLY", amount: "1" },
      attributes: [
        { key: "name", value: fixture.name },
        { key: "description", value: fixture.description },
        { key: "category", value: fixture.category },
        { key: "rarity", value: fixture.rarity },
        { key: "uri", value: `${config.metadataBaseUrl}/${fixture.tokenId}.json` },
      ],
    });

    tracker.track({
      id: tx.id,
      state: tx.state,
      collectionId: config.collectionId,
      tokenId: String(fixture.tokenId),
      kind: "CreateToken",
      submittedAt: new Date().toISOString(),
      idempotencyKey: `${config.envId}:create-nft:${fixture.tokenId}`,
    });
    txIds.push(tx.id);
    console.log(`CreateToken ${fixture.tokenId} (${fixture.name}) submitted: transaction ${tx.id}.`);
  }

  for (const txId of txIds) {
    const record = await tracker.waitForTransaction(ops, txId);
    console.log(`Transaction ${record.id} (token ${record.tokenId}) FINALIZED.`);
  }
}

main().catch((error) => {
  console.error("create-nfts failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
