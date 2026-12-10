import { loadConfig, CATALOGUE } from "../src/config.js";
import { EnjinClient } from "../src/enjin/client.js";
import { EnjinOperations, assertSs58Address } from "../src/enjin/operations.js";
import { TransactionTracker } from "../src/enjin/tracker.js";
import { buildTokenMetadata, validateMetadata } from "../src/metadata/generator.js";

/**
 * Step 4: create NFT assets 1001-1008 (Enjin Platform V3). One
 * CreateTransaction request per token ID, each with initial supply 1 and a
 * COLLAPSING_SUPPLY cap of 1. Token IDs are checked for existence first;
 * existing tokens are skipped.
 *
 * Usage: ENJIN_API_TOKEN=... ENJIN_COLLECTION_ID=... ENJIN_TREASURY_ADDRESS=... npx tsx scripts/create-nfts.ts
 */
async function main() {
  const config = loadConfig();
  assertSs58Address(config.treasuryAddress, "ENJIN_TREASURY_ADDRESS");
  const client = new EnjinClient(config.graphqlUrl, config.apiToken);
  const ops = new EnjinOperations(client, config.network, config.chain);
  const tracker = new TransactionTracker();
  const siteBaseUrl = "https://emberveil.example";
  const uuids: { uuid: string; tokenId: number }[] = [];

  for (const fixture of CATALOGUE.nfts) {
    if (await ops.tokenExists(config.collectionId, fixture.tokenId)) {
      console.log(`Token ${fixture.tokenId} (${fixture.name}) already exists; skipping.`);
      continue;
    }

    const metadata = buildTokenMetadata(fixture, { siteBaseUrl, metadataBaseUrl: config.metadataBaseUrl });
    validateMetadata(metadata, fixture.tokenId);

    const tx = await ops.createToken(
      config.treasuryAddress,
      config.collectionId,
      {
        tokenId: { integer: fixture.tokenId },
        initialSupply: "1",
        cap: { type: "COLLAPSING_SUPPLY", supply: "1" },
        attributes: [
          { key: "name", value: fixture.name, immutable: false },
          { key: "description", value: fixture.description, immutable: false },
          { key: "category", value: fixture.category, immutable: false },
          { key: "rarity", value: fixture.rarity, immutable: false },
          { key: "uri", value: `${config.metadataBaseUrl}/${fixture.tokenId}.json`, immutable: false },
        ],
      },
      `${config.envId}:create-nft:${fixture.tokenId}`,
    );

    tracker.track({
      uuid: tx.uuid,
      state: tx.state,
      collectionId: config.collectionId,
      tokenId: String(fixture.tokenId),
      kind: "CreateToken",
      submittedAt: new Date().toISOString(),
      idempotencyKey: `${config.envId}:create-nft:${fixture.tokenId}`,
    });
    uuids.push({ uuid: tx.uuid, tokenId: fixture.tokenId });
    console.log(`CreateToken ${fixture.tokenId} (${fixture.name}) submitted: transaction ${tx.uuid}.`);
  }

  for (const { uuid, tokenId } of uuids) {
    await tracker.waitForTransaction(ops, uuid);
    console.log(`Transaction ${uuid} (token ${tokenId}) FINALIZED.`);
  }
}

main().catch((error) => {
  console.error("create-nfts failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
