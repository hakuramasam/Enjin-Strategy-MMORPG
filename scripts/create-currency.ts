import { loadConfig, CATALOGUE } from "../src/config.js";
import { EnjinClient } from "../src/enjin/client.js";
import { EnjinOperations, assertSs58Address } from "../src/enjin/operations.js";
import { TransactionTracker } from "../src/enjin/tracker.js";
import { currencyMetadata, validateMetadata } from "../src/metadata/generator.js";

/**
 * Step 3: create the EMBR currency (token ID 1). CreateToken includes the
 * initial mint, so the treasury receives the full initial supply.
 *
 * Usage: ENJIN_API_TOKEN=... ENJIN_COLLECTION_ID=... npx tsx scripts/create-currency.ts
 */
async function main() {
  const config = loadConfig();
  assertSs58Address(config.treasuryAddress, "ENJIN_TREASURY_ADDRESS");
  const client = new EnjinClient(config.graphqlUrl, config.apiToken);
  const ops = new EnjinOperations(client);
  const tracker = new TransactionTracker();
  const currency = CATALOGUE.currency;

  if (await ops.tokenExists(config.collectionId, currency.tokenId)) {
    console.log(`Token ${currency.tokenId} already exists in collection ${config.collectionId}; skipping.`);
    return;
  }

  const meta = currencyMetadata(CATALOGUE, "https://emberveil.example");
  validateMetadata(meta, currency.tokenId);

  const tx = await ops.createToken(config.collectionId, config.treasuryAddress, {
    tokenId: { integer: currency.tokenId },
    initialSupply: currency.initialSupply,
    metadata: {
      name: currency.name,
      symbol: currency.symbol,
      decimalCount: currency.decimalCount,
    },
    attributes: [
      { key: "name", value: currency.name },
      { key: "description", value: currency.description },
      { key: "category", value: "currency" },
      { key: "uri", value: `${config.metadataBaseUrl}/${currency.tokenId}.json` },
    ],
  });

  tracker.track({
    id: tx.id,
    state: tx.state,
    collectionId: config.collectionId,
    kind: "CreateToken",
    submittedAt: new Date().toISOString(),
    idempotencyKey: `${config.envId}:create-currency`,
  });

  console.log(`CreateToken (EMBR) submitted: transaction ${tx.id} (state ${tx.state}).`);
  await tracker.waitForTransaction(ops, tx.id);
  console.log(`FINALIZED. EMBR initial supply ${currency.initialSupply} minted to treasury ${config.treasuryAddress}.`);
}

main().catch((error) => {
  console.error("create-currency failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
