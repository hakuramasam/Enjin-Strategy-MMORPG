# Security and Operational Rules

1. Keep API tokens and signing credentials server-side. Game clients and AI agents never see them.
2. Validate all player actions on the backend before any blockchain operation.
3. Use idempotency keys (reward, crafting, and setup scripts all carry one) to avoid duplicate submissions.
4. Store transaction IDs and finalization status; `TransactionTracker` records both.
5. Handle retries without duplicating rewards — duplicate idempotency keys are rejected.
6. Validate wallet addresses (EVM checksum format, `getAddress`) before submitting operations.
7. Keep an auditable record of all minting and transfers (`EconomyService` ledger).
8. Separate development and production credentials (`EMBERVEIL_ENV_ID`, `NODE_ENV`).
9. Require approval for exceptional minting — `ChainIntegrationAgent` uses a deny-by-default `ApprovalWorkflow`.
10. Never treat a submitted transaction as finalized until its result is confirmed — all scripts poll to `FINALIZED`.

## Transaction signing

The backend signer (a dedicated EVM key holding only `MINTER_ROLE`; the treasury/admin key stays cold) is responsible for signing and broadcasting. No code in this
repository signs transactions or stores private keys.

## Secret handling

- Configuration lives in `.env` (gitignored) — only `.env.example` is committed.
- `loadConfig` refuses placeholder values (`YOUR_API_TOKEN`, `INSERT_…`, `REPLACE_…`).
- Never print, log or commit tokens; the chain client reports credential rejection without echoing the token.
