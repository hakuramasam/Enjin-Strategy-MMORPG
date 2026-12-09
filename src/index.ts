/**
 * Emberveil: Shattered Realms — public API surface.
 * The game backend imports from here; credentials stay server-side.
 */
export { loadConfig, CATALOGUE, GAME_NAME, CURRENCY, nftFixtures } from "./config.js";
export type { AppConfig } from "./config.js";
export { EnjinClient, EnjinApiError } from "./enjin/client.js";
export {
  EnjinOperations,
  assertSs58Address,
} from "./enjin/operations.js";
export { TransactionTracker, classifyState } from "./enjin/tracker.js";
export { InventoryService } from "./services/inventory.js";
export { EconomyService } from "./services/economy.js";
export { CraftingService } from "./services/crafting.js";
export { MarketplaceService } from "./services/marketplace.js";
export {
  buildTokenMetadata,
  currencyMetadata,
  validateMetadata,
  MetadataValidationError,
} from "./metadata/generator.js";
export type { TokenMetadata } from "./metadata/generator.js";
export {
  EnjinIntegrationAgent,
  GameEconomyAgent,
  NftMetadataAgent,
  CraftingAgent,
  MarketplaceAgent,
  DenyByDefaultApproval,
} from "./agents/index.js";
export type { ApprovalWorkflow } from "./agents/index.js";
