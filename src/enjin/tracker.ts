import type { TransactionRecord } from "../types.js";
import type { EnjinOperations } from "./operations.js";

export type TxState = "PENDING" | "FINALIZED" | "FAILED" | "UNKNOWN";

const TERMINAL_STATES = new Set(["FINALIZED"]);
const FAILURE_STATES = new Set(["FAILED", "DROPPED", "INVALID", "ABORTED"]);

export function classifyState(state: string | undefined): TxState {
  if (!state) return "UNKNOWN";
  if (TERMINAL_STATES.has(state)) return "FINALIZED";
  if (FAILURE_STATES.has(state)) return "FAILED";
  return "PENDING";
}

export class TransactionTracker {
  private readonly records = new Map<string, TransactionRecord>();

  track(record: TransactionRecord): TransactionRecord {
    this.records.set(record.uuid, record);
    return record;
  }

  get(uuid: string): TransactionRecord | undefined {
    return this.records.get(uuid);
  }

  all(): TransactionRecord[] {
    return [...this.records.values()];
  }

  /** A transaction must reach FINALIZED before anything is treated as committed. */
  async waitForTransaction(
    ops: EnjinOperations,
    uuid: string,
    options: { pollMs?: number; timeoutMs?: number } = {},
  ): Promise<TransactionRecord> {
    const pollMs = options.pollMs ?? 4000;
    const timeoutMs = options.timeoutMs ?? 300_000;
    const deadline = Date.now() + timeoutMs;
    const record = this.records.get(uuid);

    while (Date.now() < deadline) {
      const tx = await ops.getTransaction(uuid);
      const state = classifyState(tx?.state);
      if (state === "FINALIZED") {
        if (record) {
          record.state = "FINALIZED";
          record.finalizedAt = new Date().toISOString();
        }
        return record ?? { uuid, state: "FINALIZED", kind: "CreateToken", submittedAt: "", idempotencyKey: "" };
      }
      if (state === "FAILED") {
        throw new Error(`Transaction ${uuid} failed: ${tx?.error ?? tx?.state}`);
      }
      await sleep(pollMs);
    }
    throw new Error(`Timed out waiting for transaction ${uuid} to finalize.`);
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
