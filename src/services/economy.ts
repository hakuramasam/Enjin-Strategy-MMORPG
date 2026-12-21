import type { TransactionTracker } from "../chain/tracker.js";

/**
 * Economy service: controlled EMBR distribution (rewards) and sink accounting.
 * Reward rates and minting are configuration-driven and audited; the Economy
 * Agent may only *recommend* changes (see src/agents/economy-agent.ts).
 */

export interface RewardRule {
  source: "daily_quest" | "story_quest" | "dungeon" | "boss" | "seasonal_event" | "achievement";
  amount: bigint;
  dailyCap?: bigint;
}

export interface SinkRule {
  sink: "crafting_fee" | "upgrade" | "repair" | "marketplace" | "land_development" | "event_entry";
  amount: bigint;
}

export interface EconomyLedgerEntry {
  at: string;
  accountId: string;
  kind: "reward" | "sink" | "mint";
  rule: string;
  amount: bigint;
  txHash?: string;
  idempotencyKey: string;
}

const EMBR_TOKEN_ID = 1;

export class EconomyService {
  private readonly ledger: EconomyLedgerEntry[] = [];
  private readonly seenIdempotencyKeys = new Set<string>();
  private readonly dailyIssued = new Map<string, bigint>();

  constructor(
    private readonly currencyAssetId: string,
    private readonly tracker?: TransactionTracker,
  ) {}

  /** Asset id of the currency for a given EMBR contract address. */
  static currencyAssetId(embrContractAddress: string): string {
    return `${embrContractAddress.toLowerCase()}-${EMBR_TOKEN_ID}`;
  }

  /** Reward issuance with idempotency and per-player daily caps. */
  reward(
    rule: RewardRule,
    accountId: string,
    walletAddress: string,
    dayKey: string,
    idempotencyKey: string,
    onIssue?: (accountId: string, amount: bigint) => Promise<number | undefined>,
  ): EconomyLedgerEntry {
    if (this.seenIdempotencyKeys.has(idempotencyKey)) {
      throw new Error(`Duplicate reward submission rejected (idempotency key ${idempotencyKey}).`);
    }
    if (rule.dailyCap != null) {
      const capKey = `${accountId}:${rule.source}:${dayKey}`;
      const issued = this.dailyIssued.get(capKey) ?? 0n;
      if (issued + rule.amount > rule.dailyCap) {
        throw new Error(`Daily cap exceeded for ${rule.source} on ${dayKey}.`);
      }
      this.dailyIssued.set(capKey, issued + rule.amount);
    }
    this.seenIdempotencyKeys.add(idempotencyKey);

    const entry: EconomyLedgerEntry = {
      at: new Date().toISOString(),
      accountId,
      kind: "reward",
      rule: rule.source,
      amount: rule.amount,
      idempotencyKey,
    };
    this.ledger.push(entry);
    void onIssue?.(accountId, rule.amount);
    return entry;
  }

  applySink(rule: SinkRule, accountId: string, txHash?: string): EconomyLedgerEntry {
    const entry: EconomyLedgerEntry = {
      at: new Date().toISOString(),
      accountId,
      kind: "sink",
      rule: rule.sink,
      amount: rule.amount,
      txHash,
      idempotencyKey: `sink:${rule.sink}:${accountId}:${Date.now()}`,
    };
    this.ledger.push(entry);
    return entry;
  }

  recordMint(amount: bigint, txHash: string): EconomyLedgerEntry {
    const entry: EconomyLedgerEntry = {
      at: new Date().toISOString(),
      accountId: "treasury",
      kind: "mint",
      rule: "additional_supply",
      amount,
      txHash,
      idempotencyKey: `mint:${txHash}`,
    };
    this.ledger.push(entry);
    return entry;
  }

  report(): { totalRewards: bigint; totalSinks: bigint; totalMinted: bigint; entries: number } {
    let rewards = 0n;
    let sinks = 0n;
    let minted = 0n;
    for (const e of this.ledger) {
      if (e.kind === "reward") rewards += e.amount;
      else if (e.kind === "sink") sinks += e.amount;
      else minted += e.amount;
    }
    return { totalRewards: rewards, totalSinks: sinks, totalMinted: minted, entries: this.ledger.length };
  }

  /** Abnormal-activity detector: rewards far above the mean for a source. */
  anomalies(thresholdMultiplier = 5): EconomyLedgerEntry[] {
    const bySource = new Map<string, { sum: bigint; count: number; max: bigint }>();
    for (const e of this.ledger) {
      if (e.kind !== "reward") continue;
      const agg = bySource.get(e.rule) ?? { sum: 0n, count: 0, max: 0n };
      agg.sum += e.amount;
      agg.count += 1;
      if (e.amount > agg.max) agg.max = e.amount;
      bySource.set(e.rule, agg);
    }
    const flagged: EconomyLedgerEntry[] = [];
    for (const e of this.ledger) {
      if (e.kind !== "reward") continue;
      const agg = bySource.get(e.rule);
      if (!agg || agg.count < 5) continue;
      const mean = agg.sum / BigInt(agg.count);
      if (mean > 0n && e.amount > mean * BigInt(thresholdMultiplier)) {
        flagged.push(e);
      }
    }
    return flagged;
  }
}
