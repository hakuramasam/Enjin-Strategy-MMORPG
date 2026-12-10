/**
 * AI agents are development and operational assistants — never unrestricted
 * authorities over player assets. Each class documents and enforces its
 * restrictions. None of these agents sign transactions or hold credentials:
 * all signing happens in the Wallet Daemon, and all production mutations go
 * through an authorized approval workflow.
 */

import type { EnjinOperations } from "../enjin/operations.js";
import type { TransactionTracker } from "../enjin/tracker.js";
import { classifyState } from "../enjin/tracker.js";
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

/** Agent 1 — Enjin Integration Agent */
export class EnjinIntegrationAgent {
  constructor(
    private readonly ops: EnjinOperations,
    private readonly tracker: TransactionTracker,
    private readonly approval: ApprovalWorkflow,
  ) {}

  async prepareAndSubmitCreateToken(
    collectionId: string,
    recipient: string,
    params: Parameters<EnjinOperations["createToken"]>[2],
  ): Promise<{ uuid: string; state: string }> {
    if (!(await this.approval.approve("CreateTransaction:createToken", { collectionId, params }))) {
      throw new Error("CreateTransaction rejected: no authorized approval for a production transaction.");
    }
    const tx = await this.ops.createToken(recipient, collectionId, params);
    this.tracker.track({
      uuid: tx.uuid,
      state: tx.state,
      collectionId,
      kind: "CreateToken",
      submittedAt: new Date().toISOString(),
      idempotencyKey: `create:${collectionId}:${params.tokenId.integer}`,
    });
    return { uuid: tx.uuid, state: tx.state };
  }

  /** Never report success before finalization. */
  async statusOf(uuid: string): Promise<string> {
    const tx = await this.ops.getTransaction(uuid);
    const state = classifyState(tx?.state);
    if (state !== "FINALIZED") {
      return `Transaction ${uuid} is ${state} — not yet finalized; do not treat it as committed.`;
    }
    return `Transaction ${uuid} is FINALIZED.`;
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
  constructor(
    private readonly ops: EnjinOperations,
    private readonly collectionId: string,
  ) {}

  async verifyItemExists(tokenId: number): Promise<boolean> {
    return this.ops.tokenExists(this.collectionId, tokenId);
  }

  async accountBalances(wallet: string): Promise<{ collectionId: string; tokenId: string; amount: string }[]> {
    return this.ops.accountBalances(wallet);
  }

  /** Hard restriction: never sign with client credentials. */
  async signPurchase(): Promise<never> {
    throw new Error("MarketplaceAgent cannot sign transactions. Purchases go through the Wallet Daemon.");
  }
}
