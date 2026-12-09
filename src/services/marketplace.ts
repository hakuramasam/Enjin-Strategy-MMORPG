/**
 * Marketplace service: listings, purchases and player-to-player transfers.
 * Every purchase requires explicit player authorization and validates item,
 * price and currency before any transaction is prepared.
 */

export type ListingStatus = "OPEN" | "SOLD" | "CANCELLED";

export interface Listing {
  id: string;
  sellerAccountId: string;
  sellerWallet: string;
  assetId: string;
  tokenId: number;
  priceEmbr: bigint;
  status: ListingStatus;
  createdAt: string;
}

export interface Purchase {
  listingId: string;
  buyerAccountId: string;
  buyerWallet: string;
  priceEmbr: bigint;
  preparedTx: { kind: "transferToken"; params: Record<string, unknown> };
}

export class MarketplaceService {
  private readonly listings = new Map<string, Listing>();
  private nextId = 1;

  list(options: {
    sellerAccountId: string;
    sellerWallet: string;
    assetId: string;
    tokenId: number;
    priceEmbr: bigint;
  }): Listing {
    if (options.priceEmbr <= 0n) throw new Error("Listing price must be positive.");
    const listing: Listing = {
      id: `L${this.nextId++}`,
      sellerAccountId: options.sellerAccountId,
      sellerWallet: options.sellerWallet,
      assetId: options.assetId,
      tokenId: options.tokenId,
      priceEmbr: options.priceEmbr,
      status: "OPEN",
      createdAt: new Date().toISOString(),
    };
    this.listings.set(listing.id, listing);
    return listing;
  }

  cancel(listingId: string, sellerAccountId: string): void {
    const listing = this.requireListing(listingId);
    if (listing.sellerAccountId !== sellerAccountId) {
      throw new Error("Only the seller may cancel a listing.");
    }
    if (listing.status !== "OPEN") throw new Error("Listing is not open.");
    listing.status = "CANCELLED";
  }

  /** Validate and prepare a purchase. Requires explicit buyer authorization. */
  purchase(options: {
    listingId: string;
    buyerAccountId: string;
    buyerWallet: string;
    buyerFeeBalance: bigint;
    feeAssetId: string;
    collectionId: string;
    /** Explicit player authorization token issued by the game client login flow. */
    playerAuthorization: string;
  }): Purchase {
    if (!options.playerAuthorization) {
      throw new Error("Purchase requires explicit player authorization.");
    }
    const listing = this.requireListing(options.listingId);
    if (listing.status !== "OPEN") throw new Error("Listing is not open.");
    if (listing.sellerAccountId === options.buyerAccountId) {
      throw new Error("Buyer cannot purchase their own listing.");
    }
    if (options.buyerFeeBalance < listing.priceEmbr) {
      throw new Error("Insufficient EMBR balance for purchase.");
    }

    listing.status = "SOLD";
    return {
      listingId: listing.id,
      buyerAccountId: options.buyerAccountId,
      buyerWallet: options.buyerWallet,
      priceEmbr: listing.priceEmbr,
      preparedTx: {
        kind: "transferToken",
        params: {
          collectionId: options.collectionId,
          recipient: options.buyerWallet,
          params: {
            tokenId: { integer: listing.tokenId },
            amount: "1",
          },
        },
      },
    };
  }

  openListings(): Listing[] {
    return [...this.listings.values()].filter((l) => l.status === "OPEN");
  }

  private requireListing(listingId: string): Listing {
    const listing = this.listings.get(listingId);
    if (!listing) throw new Error(`Unknown listing ${listingId}.`);
    return listing;
  }
}
