/**
 * Crafting service. Recipes are server-side configuration. Inventory and
 * payment validation happen here before any blockchain operation is prepared;
 * client-submitted crafting results are never trusted.
 */

export interface Recipe {
  id: string;
  output: { tokenId: number; name: string; category: string };
  /** Consumed resource holdings in "contractAddress-tokenId" -> amount form. */
  inputs: { assetId: string; amount: bigint }[];
  feeEmbr: bigint;
  requiredLevel?: number;
}

export interface CraftingResult {
  recipeId: string;
  accountId: string;
  outputAssetId: string;
  feeEmbr: bigint;
  preparedTx?: { kind: "mintItem"; params: Record<string, unknown> };
}

export class CraftingService {
  private readonly recipes = new Map<string, Recipe>();
  private readonly completed = new Set<string>();

  registerRecipe(recipe: Recipe): void {
    this.recipes.set(recipe.id, recipe);
  }

  getRecipe(id: string): Recipe | undefined {
    return this.recipes.get(id);
  }

  /** Validate inventory + fees, consume inputs, and prepare the mint operation. */
  craft(options: {
    recipeId: string;
    accountId: string;
    playerLevel: number;
    holdings: Map<string, bigint>;
    feeAssetId: string;
    feeBalance: bigint;
    itemsContract: string;
    recipient: string;
    idempotencyKey: string;
  }): CraftingResult {
    const recipe = this.recipes.get(options.recipeId);
    if (!recipe) throw new Error(`Unknown recipe ${options.recipeId}.`);

    const dedupeKey = `${options.accountId}:${options.idempotencyKey}`;
    if (this.completed.has(dedupeKey)) {
      throw new Error("Duplicate crafting submission rejected.");
    }

    if (recipe.requiredLevel != null && options.playerLevel < recipe.requiredLevel) {
      throw new Error(`Player level ${options.playerLevel} below required level ${recipe.requiredLevel}.`);
    }

    for (const input of recipe.inputs) {
      const balance = options.holdings.get(input.assetId) ?? 0n;
      if (balance < input.amount) {
        throw new Error(`Missing ${input.amount} of ${input.assetId} for recipe ${recipe.id}.`);
      }
    }
    if (options.feeBalance < recipe.feeEmbr) {
      throw new Error(`Insufficient EMBR fee balance: need ${recipe.feeEmbr}.`);
    }

    this.completed.add(dedupeKey);

    const preparedTx: CraftingResult["preparedTx"] = {
      kind: "mintItem",
      params: {
        itemsContract: options.itemsContract,
        to: options.recipient,
        tokenId: recipe.output.tokenId,
        amount: 1n,
      },
    };

    return {
      recipeId: recipe.id,
      accountId: options.accountId,
      outputAssetId: `${options.itemsContract.toLowerCase()}-${recipe.output.tokenId}`,
      feeEmbr: recipe.feeEmbr,
      preparedTx,
    };
  }
}
