import {
  encodeFunctionData,
  getAddress,
  type Address,
  type PublicClient,
  type WalletClient,
} from "viem";
import { EMBERVEIL_ITEMS_ABI, EMBERVEIL_SHARDS_ABI } from "./abis.js";
import { classifyState, TransactionTracker } from "./tracker.js";

/**
 * Chain operations for the Emberveil economy. Every mutation is submitted by
 * the backend signer, tracked through the TransactionTracker, and only treated
 * as committed after its receipt confirms success. Callers must have validated
 * eligibility server-side before invoking anything here.
 */
export class BaseOperations {
  constructor(
    readonly publicClient: PublicClient,
    readonly walletClient: WalletClient,
    readonly embrAddress: Address,
    readonly itemsAddress: Address,
    readonly tracker: TransactionTracker,
  ) {
    if (!walletClient.account) throw new Error("BaseOperations requires a wallet client with a signer account.");
  }

  private async submit(kind: string, to: Address, data: `0x${string}`, details: Record<string, unknown>) {
    const hash = await this.walletClient.sendTransaction({
      to,
      data,
      account: this.walletClient.account!,
      chain: this.walletClient.chain,
    });
    this.tracker.track({ hash, kind, details });
    const receipt = await this.publicClient.waitForTransactionReceipt({ hash });
    const state = this.tracker.recordReceipt(hash, receipt.status, receipt.blockNumber);
    if (state !== "SUCCESS") {
      throw new Error(`${kind} failed: transaction ${hash} is ${classifyState(receipt.status)}.`);
    }
    return { hash, state };
  }

  async mintEmbr(to: string, amount: bigint) {
    const data = encodeFunctionData({
      abi: EMBERVEIL_SHARDS_ABI,
      functionName: "mint",
      args: [getAddress(to), amount],
    });
    return this.submit("EmberveilShards.mint", this.embrAddress, data, { to, amount: amount.toString() });
  }

  async transferEmbr(from: string, to: string, amount: bigint) {
    const data = encodeFunctionData({
      abi: EMBERVEIL_SHARDS_ABI,
      functionName: "transfer",
      args: [getAddress(to), amount],
    });
    return this.submit("EmberveilShards.transfer", this.embrAddress, data, {
      from,
      to,
      amount: amount.toString(),
    });
  }

  async configureItem(tokenId: number, cap: bigint, category: string) {
    const data = encodeFunctionData({
      abi: EMBERVEIL_ITEMS_ABI,
      functionName: "configureItem",
      args: [BigInt(tokenId), cap, category],
    });
    return this.submit("EmberveilItems.configureItem", this.itemsAddress, data, {
      tokenId,
      cap: cap.toString(),
      category,
    });
  }

  async mintItem(to: string, tokenId: number, amount: bigint) {
    const data = encodeFunctionData({
      abi: EMBERVEIL_ITEMS_ABI,
      functionName: "mint",
      args: [getAddress(to), BigInt(tokenId), amount],
    });
    return this.submit("EmberveilItems.mint", this.itemsAddress, data, {
      to,
      tokenId,
      amount: amount.toString(),
    });
  }

  async transferItem(from: string, to: string, tokenId: number, amount: bigint) {
    const data = encodeFunctionData({
      abi: EMBERVEIL_ITEMS_ABI,
      functionName: "safeTransferFrom",
      args: [getAddress(from), getAddress(to), BigInt(tokenId), amount, "0x"],
    });
    return this.submit("EmberveilItems.safeTransferFrom", this.itemsAddress, data, {
      from,
      to,
      tokenId,
      amount: amount.toString(),
    });
  }

  // Reads

  async embrBalance(wallet: string): Promise<bigint> {
    return this.publicClient.readContract({
      address: this.embrAddress,
      abi: EMBERVEIL_SHARDS_ABI,
      functionName: "balanceOf",
      args: [getAddress(wallet)],
    });
  }

  async embrTotalSupply(): Promise<bigint> {
    return this.publicClient.readContract({
      address: this.embrAddress,
      abi: EMBERVEIL_SHARDS_ABI,
      functionName: "totalSupply",
    });
  }

  async itemBalance(wallet: string, tokenId: number): Promise<bigint> {
    return this.publicClient.readContract({
      address: this.itemsAddress,
      abi: EMBERVEIL_ITEMS_ABI,
      functionName: "balanceOf",
      args: [getAddress(wallet), BigInt(tokenId)],
    });
  }

  async itemCap(tokenId: number): Promise<bigint> {
    return this.publicClient.readContract({
      address: this.itemsAddress,
      abi: EMBERVEIL_ITEMS_ABI,
      functionName: "maxSupply",
      args: [BigInt(tokenId)],
    });
  }

  async itemTotalMinted(tokenId: number): Promise<bigint> {
    return this.publicClient.readContract({
      address: this.itemsAddress,
      abi: EMBERVEIL_ITEMS_ABI,
      functionName: "totalMinted",
      args: [BigInt(tokenId)],
    });
  }

  /** An item "exists" once it has been configured with a cap. */
  async itemExists(tokenId: number): Promise<boolean> {
    return (await this.itemCap(tokenId)) > 0n;
  }

  async itemUri(tokenId: number): Promise<string> {
    return this.publicClient.readContract({
      address: this.itemsAddress,
      abi: EMBERVEIL_ITEMS_ABI,
      functionName: "uri",
      args: [BigInt(tokenId)],
    });
  }

  async hasMinterRole(wallet: string): Promise<boolean> {
    return this.publicClient.readContract({
      address: this.itemsAddress,
      abi: EMBERVEIL_ITEMS_ABI,
      functionName: "hasRole",
      args: [
        await this.publicClient.readContract({
          address: this.itemsAddress,
          abi: EMBERVEIL_ITEMS_ABI,
          functionName: "MINTER_ROLE",
        }),
        getAddress(wallet),
      ],
    });
  }
}
