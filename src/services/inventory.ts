/**
 * Authoritative inventory service. The backend is the source of truth for
 * balances shown in gameplay; on-chain balances are verified via RPC reads for ownership-sensitive operations.
 */

export interface PlayerHolding {
  accountId: string;
  walletAddress: string;
  /** Asset identifier in "contractAddress-tokenId" format. */
  assetId: string;
  amount: bigint;
  metadataUri?: string;
}

export class InventoryService {
  private readonly holdings = new Map<string, PlayerHolding>();

  private key(accountId: string, assetId: string): string {
    return `${accountId}::${assetId}`;
  }

  assetId(contractAddress: string, tokenId: number | string): string {
    return `${contractAddress.toLowerCase()}-${tokenId.toString()}`;
  }

  getHolding(accountId: string, assetId: string): PlayerHolding | undefined {
    return this.holdings.get(this.key(accountId, assetId));
  }

  setWallet(accountId: string, walletAddress: string): void {
    for (const holding of this.holdings.values()) {
      if (holding.accountId === accountId) holding.walletAddress = walletAddress;
    }
    if (!this.hasAny(accountId)) {
      this.holdings.set(`${accountId}::wallet`, {
        accountId,
        walletAddress,
        assetId: "wallet",
        amount: 0n,
      });
    }
  }

  private hasAny(accountId: string): boolean {
    for (const holding of this.holdings.values()) {
      if (holding.accountId === accountId) return true;
    }
    return false;
  }

  credit(accountId: string, walletAddress: string, assetId: string, amount: bigint, metadataUri?: string): void {
    if (amount <= 0n) throw new Error("Credit amount must be positive.");
    const key = this.key(accountId, assetId);
    const existing = this.holdings.get(key);
    if (existing) {
      existing.amount += amount;
      if (metadataUri) existing.metadataUri = metadataUri;
    } else {
      this.holdings.set(key, { accountId, walletAddress, assetId, amount, metadataUri });
    }
  }

  /** Debit with a hard balance check — never trust client-submitted results. */
  debit(accountId: string, assetId: string, amount: bigint): void {
    if (amount <= 0n) throw new Error("Debit amount must be positive.");
    const holding = this.holdings.get(this.key(accountId, assetId));
    if (!holding || holding.amount < amount) {
      throw new Error(`Insufficient balance for ${accountId} on asset ${assetId}.`);
    }
    holding.amount -= amount;
  }

  balancesFor(accountId: string): PlayerHolding[] {
    return [...this.holdings.values()].filter(
      (h) => h.accountId === accountId && h.assetId !== "wallet",
    );
  }
}
