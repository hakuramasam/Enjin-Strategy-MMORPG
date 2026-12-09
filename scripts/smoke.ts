import { CATALOGUE } from "../src/config.js";
import { InventoryService } from "../src/services/inventory.js";
import { EconomyService } from "../src/services/economy.js";
import { CraftingService } from "../src/services/crafting.js";
import { MarketplaceService } from "../src/services/marketplace.js";
import {
  buildTokenMetadata,
  currencyMetadata,
  validateMetadata,
} from "../src/metadata/generator.js";
import {
  EnjinIntegrationAgent,
  GameEconomyAgent,
  MarketplaceAgent,
  NftMetadataAgent,
  DenyByDefaultApproval,
} from "../src/agents/index.js";

/**
 * Offline smoke test: exercises backend services and agent restrictions
 * without network access or credentials.
 */
async function main() {
  let failures = 0;
  const check = (name: string, fn: () => void | Promise<void>) =>
    Promise.resolve()
      .then(fn)
      .then(() => console.log(`PASS ${name}`))
      .catch((e: unknown) => {
        failures++;
        console.log(`FAIL ${name}: ${e instanceof Error ? e.message : String(e)}`);
      });

  const collectionId = "9999";
  const inv = new InventoryService();
  const embrAsset = EconomyService.currencyAssetId(collectionId);

  await check("inventory credit/debit and overdraft rejection", () => {
    inv.credit("p1", "wallet1", embrAsset, 1000n);
    inv.debit("p1", embrAsset, 400n);
    try {
      inv.debit("p1", embrAsset, 9999n);
      throw new Error("overdraft was not rejected");
    } catch (e) {
      if (!(e instanceof Error) || !e.message.includes("Insufficient")) throw e;
    }
  });

  await check("economy rewards with idempotency + daily cap", () => {
    const economy = new EconomyService(embrAsset);
    const rule = { source: "daily_quest" as const, amount: 50n, dailyCap: 100n };
    economy.reward(rule, "p1", "wallet1", "2025-01-01", "k1");
    try {
      economy.reward(rule, "p1", "wallet1", "2025-01-01", "k1");
      throw new Error("duplicate reward was not rejected");
    } catch (e) {
      if (!(e instanceof Error) || !e.message.includes("Duplicate")) throw e;
    }
    economy.reward(rule, "p1", "wallet1", "2025-01-01", "k2");
    try {
      economy.reward(rule, "p1", "wallet1", "2025-01-01", "k3");
      throw new Error("daily cap was not enforced");
    } catch (e) {
      if (!(e instanceof Error) || !e.message.includes("cap")) throw e;
    }
  });

  const crafting = new CraftingService();
  crafting.registerRecipe({
    id: "emberfang-reforge",
    output: { tokenId: 1001, name: "Emberfang Greatsword", category: "weapon" },
    inputs: [{ assetId: `${collectionId}-1008`, amount: 2n }],
    feeEmbr: 250n,
    requiredLevel: 50,
  });

  await check("crafting validation (level, resources, fee)", () => {
    const holdings = new Map([[`${collectionId}-1008`, 1n]]);
    try {
      crafting.craft({
        recipeId: "emberfang-reforge",
        accountId: "p1",
        playerLevel: 50,
        holdings,
        feeAssetId: embrAsset,
        feeBalance: 600n,
        collectionId,
        recipient: "wallet1",
        idempotencyKey: "c1",
      });
      throw new Error("missing resources were not rejected");
    } catch (e) {
      if (!(e instanceof Error) || !e.message.includes("Missing")) throw e;
    }
    const ok = crafting.craft({
      recipeId: "emberfang-reforge",
      accountId: "p1",
      playerLevel: 50,
      holdings: new Map([[`${collectionId}-1008`, 2n]]),
      feeAssetId: embrAsset,
      feeBalance: 600n,
      collectionId,
      recipient: "wallet1",
      idempotencyKey: "c2",
    });
    if (ok.outputAssetId !== `${collectionId}-1001`) throw new Error("bad output asset id");
  });

  await check("marketplace purchase validation and authorization", () => {
    const market = new MarketplaceService();
    const listing = market.list({
      sellerAccountId: "p2",
      sellerWallet: "wallet2",
      assetId: `${collectionId}-1005`,
      tokenId: 1005,
      priceEmbr: 300n,
    });
    try {
      market.purchase({
        listingId: listing.id,
        buyerAccountId: "p1",
        buyerWallet: "wallet1",
        buyerFeeBalance: 300n,
        feeAssetId: embrAsset,
        collectionId,
        playerAuthorization: "",
      });
      throw new Error("purchase without authorization was not rejected");
    } catch (e) {
      if (!(e instanceof Error) || !e.message.includes("authorization")) throw e;
    }
    const purchase = market.purchase({
      listingId: listing.id,
      buyerAccountId: "p1",
      buyerWallet: "wallet1",
      buyerFeeBalance: 300n,
      feeAssetId: embrAsset,
      collectionId,
      playerAuthorization: "session-token",
    });
    if (purchase.preparedTx.kind !== "transferToken") throw new Error("unexpected prepared tx");
  });

  await check("metadata generation validates every catalogue token", () => {
    const opts = { siteBaseUrl: "https://emberveil.example", metadataBaseUrl: "https://emberveil.example/metadata" };
    validateMetadata(currencyMetadata(CATALOGUE, opts.siteBaseUrl), CATALOGUE.currency.tokenId);
    for (const fixture of CATALOGUE.nfts) {
      validateMetadata(buildTokenMetadata(fixture, opts), fixture.tokenId);
    }
  });

  await check("agents enforce restrictions (deny-by-default, no mint, no signing)", async () => {
    const economy = new EconomyService(embrAsset);
    const agent2 = new GameEconomyAgent(economy);
    try {
      await agent2.mint();
      throw new Error("economy agent mint was not blocked");
    } catch (e) {
      if (!(e instanceof Error) || !e.message.includes("cannot mint")) throw e;
    }

    const marketAgent = new MarketplaceAgent({} as never, collectionId);
    try {
      await marketAgent.signPurchase();
      throw new Error("marketplace agent signing was not blocked");
    } catch (e) {
      if (!(e instanceof Error) || !e.message.includes("cannot sign")) throw e;
    }

    const metadataAgent = new NftMetadataAgent({
      siteBaseUrl: "https://emberveil.example",
      metadataBaseUrl: "https://emberveil.example/metadata",
    });
    try {
      await metadataAgent.overwritePublished();
      throw new Error("metadata overwrite was not blocked");
    } catch (e) {
      if (!(e instanceof Error) || !e.message.includes("approval")) throw e;
    }

    const integration = new EnjinIntegrationAgent(
      { createToken: async () => ({ id: 1, state: "PENDING" }) } as never,
      { track: (r: unknown) => r } as never,
      new DenyByDefaultApproval(),
    );
    try {
      await integration.prepareAndSubmitCreateToken(collectionId, "wallet1", {
        tokenId: { integer: 1001 },
        initialSupply: "1",
      });
      throw new Error("unapproved CreateToken was not blocked");
    } catch (e) {
      if (!(e instanceof Error) || !e.message.includes("approval")) throw e;
    }
  });

  if (failures > 0) {
    throw new Error(`${failures} smoke check(s) failed.`);
  }
  console.log("\nAll smoke checks passed.");
}

main().catch((error) => {
  console.error("smoke failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
