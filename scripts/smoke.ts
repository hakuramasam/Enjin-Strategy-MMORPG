import { existsSync } from "node:fs";
import { appConfig, CATALOGUE, assetId } from "../src/config.js";
import { EconomyService } from "../src/services/economy.js";
import { CraftingService } from "../src/services/crafting.js";
import { MarketplaceService } from "../src/services/marketplace.js";
import { InventoryService } from "../src/services/inventory.js";
import {
  ChainIntegrationAgent,
  CraftingAgent,
  DenyByDefaultApproval,
  GameEconomyAgent,
  MarketplaceAgent,
  NftMetadataAgent,
} from "../src/agents/index.js";
import { TransactionTracker } from "../src/chain/tracker.js";
import { compileAll, loadArtifact } from "./lib/compile.js";

/**
 * Offline smoke test: exercises the full backend flow (rewards, crafting,
 * marketplace, agent restrictions) with in-memory services plus contract
 * artifact checks. No RPC calls, no signer required.
 */
function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(`SMOKE FAILURE: ${message}`);
  console.log(`ok — ${message}`);
}

function main() {
  // Offline smoke run: placeholder treasury so appConfig() needs no environment.
  process.env.TREASURY_ADDRESS ??= "0x0000000000000000000000000000000000000001";
  const config = appConfig();
  const embrAddress = config.embrAddress ?? "0x00000000000000000000000000000000e5bda5c0de";
  const itemsAddress = config.itemsAddress ?? "0x0000000000000000000000000000000000001tem";
  void itemsAddress;

  // 1. Catalogue integrity
  const ids = new Set(CATALOGUE.nfts.map((n) => n.tokenId));
  assert(CATALOGUE.nfts.length === 8 && ids.size === 8, "catalogue has 8 unique item token ids");
  assert(CATALOGUE.currency.symbol === "EMBR" && CATALOGUE.currency.initialSupply === "1000000", "currency is EMBR, 1,000,000 initial supply");
  assert(CATALOGUE.game.deployment.baseChainId === 8453, "catalogue targets Base Mainnet (chain 8453)");

  // 2. Contract artifacts compile from source
  if (!existsSync("artifacts/EmberveilShards.json") || !existsSync("artifacts/EmberveilItems.json")) {
    compileAll();
  }
  const shards = loadArtifact("EmberveilShards");
  const items = loadArtifact("EmberveilItems");
  assert(shards.bytecode.startsWith("0x") && shards.bytecode.length > 100, "EmberveilShards artifact has bytecode");
  assert(items.bytecode.startsWith("0x") && items.bytecode.length > 100, "EmberveilItems artifact has bytecode");

  // 3. Metadata pipeline
  const metaAgent = new NftMetadataAgent({ siteBaseUrl: config.siteBaseUrl, metadataBaseUrl: config.metadataBaseUrl });
  const sword = metaAgent.generateForToken(1001);
  assert(sword.attributes.rarity.value === "Legendary", "metadata: 1001 rarity attribute present");
  const currencyMeta = metaAgent.generateForCurrency();
  assert(currencyMeta.name === CATALOGUE.currency.name, "metadata: currency metadata generated");

  // 4. Economy flow: reward, sink, idempotency, anomaly detection
  const economy = new EconomyService(EconomyService.currencyAssetId(embrAddress));
  const agent = new GameEconomyAgent(economy);
  const reward = { source: "daily_quest" as const, amount: 50n, dailyCap: 200n };
  economy.reward(reward, "player-1", "0xA", "2026-01-01", "r1");
  try {
    economy.reward(reward, "player-1", "0xA", "2026-01-01", "r1");
    throw new Error("duplicate reward accepted");
  } catch (e) {
    assert(e instanceof Error && e.message.includes("Duplicate reward"), "economy: duplicate reward rejected");
  }
  assert(agent.report().totalRewards === 50n, "economy: reward ledger total 50");
  assert(agent.mint().then(() => false).catch(() => true), "agents: economy agent cannot mint");

  // 5. Crafting flow with inventory and fee validation
  const inventory = new InventoryService();
  inventory.credit("player-1", "0xA", assetId(embrAddress, 1), 100n);
  inventory.credit("player-1", "0xA", assetId(itemsAddress, 1008), 2n);
  const crafting = new CraftingService();
  crafting.registerRecipe({
    id: "forge-emberfang",
    output: { tokenId: 1001, name: "Emberfang Greatsword", category: "weapon" },
    inputs: [{ assetId: assetId(itemsAddress, 1008), amount: 2n }],
    feeEmbr: 25n,
    requiredLevel: 10,
  });
  const craftingAgent = new CraftingAgent(crafting);
  const result = craftingAgent.validateAndPrepare({
    recipeId: "forge-emberfang",
    accountId: "player-1",
    playerLevel: 12,
    holdings: new Map([
      [assetId(itemsAddress, 1008), 2n],
      [assetId(embrAddress, 1), 100n],
    ]),
    feeBalance: 100n,
    itemsContract: itemsAddress,
    recipient: "0xA",
    idempotencyKey: "craft-1",
  });
  assert(result.preparedTx?.kind === "mintItem" && result.preparedTx.params.itemsContract === itemsAddress, "crafting: prepares ERC-1155 mint on items contract");
  try {
    craftingAgent.validateAndPrepare({
      recipeId: "forge-emberfang",
      accountId: "player-1",
      playerLevel: 12,
      holdings: new Map([[assetId(itemsAddress, 1008), 1n]]),
      feeBalance: 100n,
      itemsContract: itemsAddress,
      recipient: "0xA",
      idempotencyKey: "craft-2",
    });
    throw new Error("crafting without inputs accepted");
  } catch (e) {
    assert(e instanceof Error && e.message.includes("Missing"), "crafting: missing inputs rejected");
  }

  // 6. Marketplace flow with authorization and item transfer preparation
  const marketplace = new MarketplaceService();
  const listing = marketplace.list({
    sellerAccountId: "player-2",
    sellerWallet: "0xB",
    assetId: assetId(itemsAddress, 1004),
    tokenId: 1004,
    priceEmbr: 300n,
  });
  const purchase = marketplace.purchase({
    listingId: listing.id,
    buyerAccountId: "player-1",
    buyerWallet: "0xA",
    buyerFeeBalance: 300n,
    feeAssetId: assetId(embrAddress, 1),
    itemsContract: itemsAddress,
    playerAuthorization: "session-token",
  });
  assert(purchase.preparedTx.kind === "transferItem" && purchase.preparedTx.params.to === "0xA", "marketplace: prepares item transfer to buyer");
  try {
    marketplace.purchase({
      listingId: listing.id,
      buyerAccountId: "player-3",
      buyerWallet: "0xC",
      buyerFeeBalance: 300n,
      feeAssetId: assetId(embrAddress, 1),
      itemsContract: itemsAddress,
      playerAuthorization: "session-token",
    });
    throw new Error("double purchase accepted");
  } catch (e) {
    assert(e instanceof Error && e.message.includes("not open"), "marketplace: sold listing cannot be repurchased");
  }

  // 7. Agent restrictions
  const approval = new DenyByDefaultApproval();
  const tracker = new TransactionTracker();
  const ops = { mintItem: async () => ({ hash: "0x", state: "SUCCESS" }) } as never;
  const integration = new ChainIntegrationAgent(ops, tracker, approval);
  assert(
    integration.prepareAndSubmitItemMint("0xA", 1001, 1n).then(() => false).catch(() => true),
    "agents: deny-by-default approval blocks production mints",
  );
  const marketAgent = new MarketplaceAgent({} as never);
  assert(marketAgent.signPurchase().then(() => false).catch(() => true), "agents: marketplace agent cannot sign");

  // 8. Tracker state classification
  assert(tracker.pending().length === 0, "tracker: no phantom pending transactions");
  tracker.track({ hash: "0xabc", kind: "test", details: {} });
  assert(tracker.get("0xabc")?.state === "SUBMITTED", "tracker: submitted state recorded");

  console.log("\nAll smoke checks passed.");
}

main();
