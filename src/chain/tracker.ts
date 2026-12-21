/**
 * Transaction tracker: every mutation submitted to Base is recorded with its
 * hash and receipt status. Nothing is reported as committed until the receipt
 * confirms success (Base is instant-finality via OP Stack, but we still verify
 * the receipt rather than assume a submitted tx landed).
 */

export type TxState = "SUBMITTED" | "SUCCESS" | "REVERTED" | "UNKNOWN";

export interface TrackedTransaction {
  hash: string;
  kind: string;
  details: Record<string, unknown>;
  submittedAt: string;
  state: TxState;
  blockNumber?: bigint;
}

export function classifyState(status: string | undefined): TxState {
  if (status === "success") return "SUCCESS";
  if (status === "reverted") return "REVERTED";
  if (status == null) return "UNKNOWN";
  return "SUBMITTED";
}

export class TransactionTracker {
  private readonly transactions = new Map<string, TrackedTransaction>();

  track(input: {
    hash: string;
    kind: string;
    details: Record<string, unknown>;
    submittedAt?: string;
    state?: TxState;
  }): TrackedTransaction {
    const tx: TrackedTransaction = {
      hash: input.hash,
      kind: input.kind,
      details: input.details,
      submittedAt: input.submittedAt ?? new Date().toISOString(),
      state: input.state ?? "SUBMITTED",
    };
    this.transactions.set(tx.hash, tx);
    return tx;
  }

  /** Update a tracked transaction from a receipt; returns the new state. */
  recordReceipt(hash: string, status: string | undefined, blockNumber?: bigint): TxState {
    const tx = this.transactions.get(hash);
    const state = classifyState(status);
    if (tx) {
      tx.state = state;
      tx.blockNumber = blockNumber;
    }
    return state;
  }

  get(hash: string): TrackedTransaction | undefined {
    return this.transactions.get(hash);
  }

  all(): TrackedTransaction[] {
    return [...this.transactions.values()];
  }

  pending(): TrackedTransaction[] {
    return this.all().filter((t) => t.state === "SUBMITTED" || t.state === "UNKNOWN");
  }
}
