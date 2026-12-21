/**
 * AI agents are development and operational assistants — never unrestricted
 * authorities over player assets. Each class documents and enforces its
 * restrictions. None of these agents sign transactions or hold credentials:
 * all signing happens with the backend signer key, and all production
 * mutations go through an authorized approval workflow.
 */

import type { BaseOperations } from "../chain/operations.js";
import type { TransactionTracker } from "../chain/tracker.js";
import { classifyState } from "../chain/tracker.js";
import { CATALOGUE } from "../config.js";
import {
  buildTokenMetadata,
  currencyMetadata,
  validateMetadata,
  type TokenMetadata,
} from "../metadata/generator.js";
import type { EconomyService } from "../services/economy.js";
import type { CraftingService } from "../services/crafting.js";

export interface ApprovalWorkflow {
  /** Returns true only when an authorized human operator approved the action. */
  approve(action: string, context: Record<string, unknown>): Promise<boolean>;
}

export class DenyByDefaultApproval implements ApprovalWorkflow {
  async approve(): Promise<boolean> {
    return false;
  }
}

/** Agent 1 — Chain Integration Agent (Base, expandable to Robinhood Chain). */
export class ChainIntegrationAgent {
  constructor(
    private readonly ops: BaseOperations,
    private readonly tracker: TransactionTracker,
    private readonly approval: ApprovalWorkflow,
  ) {}

  async prepareAndSubmitItemMint(
    recipient: string,
    tokenId: number,
    amount: bigint,
  ): Promise<{ hash: string; state: string }> {
    if (!(await this.approval.approve("EmberveilItems.mint", { recipient, tokenId, amount: amount.toString() }))) {
      throw new Error("Mint rejected: no authorized approval for a production transaction.");
    }
    const tx = await this.ops.mintItem(recipient, tokenId, amount);
    return { hash: tx.hash, state: tx.state };
  }

  /** Never report success before the receipt confirms it. */
  async statusOf(hash: string): Promise<string> {
    const tracked = this.tracker.get(hash);
    const state = tracked?.state ?? "UNKNOWN";
    if (state !== "SUCCESS") {
      return `Transaction ${hash} is ${classifyState(tracked?.state)} — not yet confirmed; do not treat it as committed.`;
    }
    return `Transaction ${hash} is confirmed on-chain.`;
  }
}

/** Agent 2 — Game Economy Agent: analysis and recommendations only. */
export class GameEconomyAgent {
  constructor(private readonly economy: EconomyService) {}

  report(): ReturnType<EconomyService["report"]> {
    return this.economy.report();
  }

  anomalies(): ReturnType<EconomyService["anomalies"]> {
    return this.economy.anomalies();
  }

  recommendSink(currentTotalSinks: bigint, currentTotalRewards: bigint): string | null {
    const sinkRatio = currentTotalRewards > 0n ? Number((currentTotalSinks * 100n) / currentTotalRewards) : 0;
    if (sinkRatio < 40) {
      return `Sinks cover only ${sinkRatio}% of rewards. Recommend tuning crafting/upgrade/repair fees upward — requires operator approval before any production change.`;
    }
    if (sinkRatio > 95) {
      return `Sinks at ${sinkRatio}% of rewards risk starving new players. Recommend slight reward-rate review — requires operator approval.`;
    }
    return null;
  }

  /** Hard restriction: this agent cannot mint. */
  async mint(): Promise<never> {
    throw new Error("GameEconomyAgent cannot mint currency. Minting requires the treasury workflow.");
  }
}

/** Agent 3 — NFT Metadata Agent */
export class NftMetadataAgent {
  constructor(private readonly options: { siteBaseUrl: string; metadataBaseUrl: string }) {}

  generateForToken(tokenId: number): TokenMetadata {
    const fixture = CATALOGUE.nfts.find((n) => n.tokenId === tokenId);
    if (!fixture) throw new Error(`No fixture for token ${tokenId}.`);
    const metadata = buildTokenMetadata(fixture, this.options);
    validateMetadata(metadata, tokenId);
    return metadata;
  }

  generateForCurrency(): TokenMetadata {
    const metadata = currencyMetadata(CATALOGUE, this.options.siteBaseUrl);
    validateMetadata(metadata, CATALOGUE.currency.tokenId);
    return metadata;
  }

  checkMediaUrls(metadata: TokenMetadata): string[] {
    const broken: string[] = [];
    if (metadata.fallback_image && !metadata.fallback_image.startsWith("https://")) {
      broken.push(metadata.fallback_image);
    }
    for (const m of metadata.media) {
      if (!m.uri.startsWith("https://")) broken.push(m.uri);
    }
    return broken;
  }

  /** Hard restriction: no overwriting published metadata without approval. */
  async overwritePublished(): Promise<never> {
    throw new Error("Overwriting published metadata requires explicit operator approval.");
  }
}

/** Agent 4 — Crafting Agent: validation and preparation only. */
export class CraftingAgent {
  constructor(private readonly service: CraftingService) {}

  validateAndPrepare(options: Parameters<CraftingService["craft"]>[0]): ReturnType<CraftingService["craft"]> {
    return this.service.craft(options);
  }
}

/** Agent 5 — Marketplace Agent: listing/purchase assistance and reporting. */
export class MarketplaceAgent {
  constructor(private readonly ops: BaseOperations) {}

  async verifyItemExists(tokenId: number): Promise<boolean> {
    return this.ops.itemExists(tokenId);
  }

  async itemBalance(wallet: string, tokenId: number): Promise<bigint> {
    return this.ops.itemBalance(wallet, tokenId);
  }

  async embrBalance(wallet: string): Promise<bigint> {
    return this.ops.embrBalance(wallet);
  }

  /** Hard restriction: never sign with client credentials. */
  async signPurchase(): Promise<never> {
    throw new Error("MarketplaceAgent cannot sign transactions. Purchases go through the backend signer workflow.");
  }
}
