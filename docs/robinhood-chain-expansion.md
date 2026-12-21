# Robinhood Chain Expansion

Emberveil runs on **Base Mainnet** today and is designed to expand to
**Robinhood Chain** — Robinhood's permissionless Ethereum L2 built on the
Arbitrum Orbit stack (public mainnet live since July 1, 2026, EVM-compatible,
ETH for gas, Chainlink as its official oracle layer).

## Why the migration is cheap

Both chains are EVM, and the Emberveil contracts use only standard Solidity and
OpenZeppelin components:

- `EmberveilShards` (ERC-20) and `EmberveilItems` (ERC-1155) compile to chain-
  agnostic bytecode. There are no precompiles, L1-specific addresses, or
  chain-locked dependencies in either contract.
- `npm run deploy` takes its target from `BASE_RPC_URL` / `BASE_CHAIN_ID`. A
  Robinhood Chain deployment is a configuration change (new RPC URL, chain id,
  funded deployer), not a code change.

## Expansion model

| Aspect | Approach |
| --- | --- |
| Contract deployment | Same bytecode, second deployment via the same scripts |
| Supply model | Fixed per-chain issuance (1,000,000 EMBR per chain); no owner can bridge inflation implicitly |
| Item identity | Token IDs stay `1001`–`1008` on every chain; asset identity is `(chainId, contractAddress, tokenId)` |
| Cross-chain assets | Bridge layer added later; Chainlink CCIP is the natural candidate because Robinhood adopted it as the chain's official cross-chain oracle, and CCIP supports both Base and Arbitrum Orbit chains |
| Backend | `src/services/` logic is chain-agnostic; `src/chain/` is the only chain-coupled layer |

## Sequencing

1. Ship on Base; accumulate players and liquidity there.
2. Watch Robinhood Chain's builder tooling and bridge ecosystem maturity —
   the chain is new and its long-term fee/economics model is still settling.
3. When expanding, deploy the identical contracts, configure the per-chain
   treasury, and connect the chains through CCIP (or the flagship bridge of
   the moment) only for explicitly player-authorized transfers.

## What this design deliberately avoids

- **No cross-chain minting logic in the contracts.** Mint authority stays
  per-chain, backend-controlled, and capped on-chain.
- **No assumptions about gas tokens or fee markets.** The contracts never
  read gas prices or balances of native currency.
- **No off-chain metadata lock-in.** `baseUri` is updateable by the admin so
  each chain's deployment can point at its own metadata host if needed.
