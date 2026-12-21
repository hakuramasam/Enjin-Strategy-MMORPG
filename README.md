# Emberveil: Shattered Realms

RPG / MMORPG economy on **Base Mainnet** using standard EVM contracts (ERC-20 +
ERC-1155). This repository holds the game's on-chain contracts, Base integration
service, token catalogue, metadata pipeline, backend economy services and AI
agent modules.

- **Game:** Emberveil: Shattered Realms
- **Blockchain:** Base Mainnet (chain `8453`, `https://mainnet.base.org`)
- **Currency:** Emberglass Shards (**EMBR**) — ERC-20 `EmberveilShards`, initial supply `1,000,000`, 0 decimals, treasury-held, hard-capped at 10,000,000
- **Assets:** ERC-1155 `EmberveilItems` — unique NFTs for weapons, armour, characters, skins, pets, land and collectibles (token IDs `1001`–`1008`), stackable crafting materials supported by the same collection
- **Expansion:** the same contracts deploy unchanged to **Robinhood Chain** (Arbitrum Orbit L2, EVM) — see [docs/robinhood-chain-expansion.md](docs/robinhood-chain-expansion.md)
- **Experience layer (planned):** ABX on-chain mini-game objects interoperating with the economy — see [docs/abx-experience-layer.md](docs/abx-experience-layer.md)

## Repository layout

```
contracts/                      Solidity contracts (EmberveilShards, EmberveilItems)
fixtures/token-catalogue.json   Token catalogue (currency + NFT fixtures, chain config)
src/config.ts                   Server-side configuration loading
src/chain/                      viem clients, ABIs, operations, transaction tracker
src/services/                   Inventory, economy, crafting, marketplace services
src/metadata/                   Metadata generator + validator (ERC-1155 standard)
src/agents/                     AI agent modules with enforced restrictions
scripts/                        Compile, deploy, mint, verification and smoke scripts
public/metadata/                Generated metadata JSON (one file per token ID)
docs/                           Economy, security, expansion and sequence docs
```

## Setup

```bash
npm install
cp .env.example .env    # fill in server-side values; never commit .env
npm run compile         # compile Solidity to artifacts/
```

Required environment values (server-side only, never client-side):

| Variable | Purpose |
| --- | --- |
| `TREASURY_ADDRESS` | EVM treasury wallet holding initial EMBR supply and admin roles |
| `DEPLOYER_PRIVATE_KEY` | Backend signer key (secrets manager in production; keep the treasury key cold) |
| `EMBR_CONTRACT_ADDRESS` | Set from `deployments/<env>.json` after deploy |
| `ITEMS_CONTRACT_ADDRESS` | Set from `deployments/<env>.json` after deploy |
| `METADATA_BASE_URL` | Public base URL hosting `public/metadata/` (written into the ERC-1155 `uri`) |

## Development sequence

| Step | Command | Result |
| --- | --- | --- |
| 1 | Fund the deployer wallet with ETH on Base | Ready to sign transactions |
| 2 | `npm run deploy` | Both contracts deployed; caps configured; record in `deployments/` |

**Zero-raw-keys alternative (Privy):** if you use a Privy agent wallet
([agents.privy.io](https://agents.privy.io)), no private key is ever handled by
this repository — set `TREASURY_ADDRESS` to your Privy wallet, run
`npm run deploy:privy` to generate `privy/deploy-emberveil.sh` + payload files,
then execute the script on **your machine** (where the Privy session lives).
It requests one `eth_sendTransaction` approval per step (18 total: 2 deploys,
8 cap configs, 8 initial mints) and extracts the deployed addresses from
public-RPC receipts into `deployments/`.
| 3 | `npm run metadata:generate` + publish `public/metadata/` | Metadata resolvable at `METADATA_BASE_URL` |
| 4 | `npm run setup:nfts` | Initial item supplies minted to the treasury (idempotent) |
| 5 | `npm run verify` | Milestone checks against the live contracts |
| 6 | Wire the game backend | Services in `src/services/` validate all player actions server-side |

## Verification

```bash
npm run typecheck       # strict TypeScript
npm run smoke           # offline end-to-end service + agent restriction checks
npm run verify          # on-chain milestone checks (read-only)
```

## Security model

- All player actions are validated in the backend before any transaction.
- The deployer key holds `DEFAULT_ADMIN_ROLE`; a separate backend key holds
  only `MINTER_ROLE` for game operations.
- Nothing is reported as committed until the transaction receipt confirms it.
- See [docs/security.md](docs/security.md).
