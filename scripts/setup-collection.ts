import { loadConfig, CATALOGUE } from "../src/config.js";
import { EnjinClient } from "../src/enjin/client.js";
import { EnjinOperations } from "../src/enjin/operations.js";
import { TransactionTracker } from "../src/enjin/tracker.js";

/**
 * Step 2 of the development sequence: create the game collection (Enjin
 * Platform V3 — CreateTransaction with the createCollection action). Prints
 * the collection ID read back from the chain after finalization — never
 * assume an example collection ID is the real one.
 *
 * Usage: ENJIN_API_TOKEN=... ENJIN_TREASURY_ADDRESS=... npx tsx scripts/setup-collection.ts
 */
async function main() {
  const config = loadConfig({ collectionId: "pending" });
  const client = new EnjinClient(config.graphqlUrl, config.apiToken);
  const ops = new EnjinOperations(client, config.network, config.chain);
  const tracker = new TransactionTracker();

  const uri = `${config.metadataBaseUrl}/{id}.json`;
  const tx = await ops.createCollection(
    [
      { key: "name", value: CATALOGUE.game.name, immutable: false },
      { key: "uri", value: uri, immutable: false },
    ],
    `${config.envId}:create-collection`,
  );

  tracker.track({
    uuid: tx.uuid,
    state: tx.state,
    kind: "CreateCollection",
    submittedAt: new Date().toISOString(),
    idempotencyKey: `${config.envId}:create-collection`,
  });

  console.log(`CreateCollection submitted: transaction ${tx.uuid} (state ${tx.state}).`);
  const record = await tracker.waitForTransaction(ops, tx.uuid);

  const collection = await ops.findCollectionByOwnerAndName(config.treasuryAddress, CATALOGUE.game.name);
  if (!collection) {
    console.log(
      `Transaction ${record.uuid} FINALIZED, but no collection named "${CATALOGUE.game.name}" was found owned by ${config.treasuryAddress} yet. Retry scripts/verify-deployment.ts shortly.`,
    );
    process.exitCode = 1;
    return;
  }
  console.log(`FINALIZED. Collection ID: ${collection.collectionId}`);
  console.log(`Set this in ENJIN_COLLECTION_ID: ${collection.collectionId}`);
}

main().catch((error) => {
  console.error("setup-collection failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
