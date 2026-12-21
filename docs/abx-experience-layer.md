# ABX Experience Layer

Planned second layer of Emberveil on Base: on-chain programmable game objects
built with [ABX](https://docs.abx.io) (Art Blocks' programmable-object
protocol), interoperating with the Emberveil economy contracts.

Shipped **after** the economy core (PR #2) is deployed and verified. ABX has
canonical deployments on Base (chain 8453, production) and Robinhood Chain
(chain 4663, beta), so the expansion story carries over unchanged.

## Architecture

```
Emberveil economy core (PR #2)
    EmberveilShards (ERC-20 EMBR)
    EmberveilItems  (ERC-1155, ids 1001–1008)
        ▲ same-chain interop via ABX hooks
ABX experience layer
    Code projects: playable tokens whose programs live onchain
    Hooks: mint/transfer/burn trigger calls into the economy contracts
```

## Planned first build: Emberveil Dungeon Runs

A self-contained, fully on-chain mini-game in the Marfa Run pattern:

- Each run is an ABX code token; the program replays the run from the token's
  seed (deterministic, verifiable).
- Each completed run mints a "run card" recording the outcome.
- A top-score crown token passes to whoever beats the record.

## Interop with the economy

| Hook action | Economy effect |
| --- | --- |
| Run mint pays an EMBR entry fee to the treasury | New currency sink (`event_entry`) |
| Loot roll on run completion | Backend signs a `EmberveilItems.mint` for the rolled id (caps enforced on-chain) |
| Run card held | Backend grants access to a seasonal event |

Rules the design must respect (from the ABX docs):

- **Hooks spend their own funds, never the holder's wallet.** The entry fee
  flow must collect the player's EMBR approval up front, or the fee is paid by
  the hook's own float and reimbursed through the backend.
- **Seeds are pseudorandom** (block-derived). Loot outcomes with material value
  are decided by the backend, not by the seed; the seed drives cosmetics and
  replay only.
- **Side effects are atomic** — a failed hook rolls back the whole action,
  which we use to guarantee no half-completed run entry.

## Sequencing

1. Deploy and verify the economy core on Base (PR #2).
2. Prototype the dungeon-run code project on **Base Sepolia** (84532) — ABX
   gas sponsorship is available there, so prototyping is near-free.
3. Wire hooks to the live contracts only after the prototype is tested on the
   paired testnet, per the ABX before-you-build guidance.
4. Extend to Robinhood Chain when the expansion happens — same ABX tooling,
   chain id 4663.
