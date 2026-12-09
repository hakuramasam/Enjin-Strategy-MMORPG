import { loadConfig, CATALOGUE } from "../src/config.js";
import { EnjinClient } from "../src/enjin/client.js";
import { EnjinOperations } from "../src/enjin/operations.js";
import { TransactionTracker } from "../src/enjin/tracker.js";

/**
 * Step 2 of the development sequence: create the game collection.
 * Prints the collection ID from the finalized transaction — never assume an
 * example collection ID is the real one.
 *
 * Usage: ENJIN_API_TOKEN=... npx tsx scripts/setup-collection.ts
 */
async function main() {
  const config = loadConfig({ collectionId: "pending" });
  const client = new EnjinClient(config.graphqlUrl, config.apiToken);
  const ops = new EnjinOperations(client);
  const tracker = new TransactionTracker();

  const uri = `${config.metadataBaseUrl}/{id}.json`;
  const tx = await ops.createCollection([
    { key: "name", value: CATALOGUE.game.name },
    { key: "uri", value: uri },
  ]);

  tracker.track({
    id: tx.id,
    state: tx.state,
    kind: "CreateCollection",
    submittedAt: new Date().toISOString(),
    idempotencyKey: `${config.envId}:create-collection`,
  });

  console.log(`CreateCollection submitted: transaction ${tx.id} (state ${tx.state}).`);
  const record = await tracker.waitForTransaction(ops, tx.id);
  console.log(`FINALIZED. Store this in ENJIN_COLLECTION_ID: transaction ${record.id} events carry the collection ID.`);
  console.log(
    "Retrieve the collection ID from the transaction events (Enjin Platform UI or GetTransaction) and set ENJIN_COLLECTION_ID before creating tokens.",
  );
}

main().catch((error) => {
  console.error("setup-collection failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
