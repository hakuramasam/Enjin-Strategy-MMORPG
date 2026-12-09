# Emberveil: Shattered Realms

RPG / MMORPG economy on **Enjin Mainnet** using Enjin MultiTokens. This repository
holds the game's Enjin integration service, token catalogue, metadata pipeline,
backend economy services and AI agent modules.

- **Game:** Emberveil: Shattered Realms
- **Blockchain:** Enjin Mainnet (`https://platform.enjin.io/graphql`)
- **Collection:** Emberveil: Shattered Realms (ID assigned by Enjin at creation)
- **Currency:** Emberglass Shards (**EMBR**), token ID `1`, initial supply `1,000,000`, 0 decimals, treasury-held
- **Assets:** unique NFTs for weapons, armour, characters, skins, pets, land and collectibles (token IDs `1001`–`1008`)

## Repository layout

```
fixtures/token-catalogue.json   Token catalogue (currency + NFT fixtures)
src/config.ts                   Server-side configuration loading
src/enjin/                      GraphQL client, operations, transaction tracker
src/services/                   Inventory, economy, crafting, marketplace services
src/metadata/                   Universal Metadata Standard generator + validator
src/agents/                     AI agent modules with enforced restrictions
scripts/                        Setup, verification, metadata and smoke scripts
public/metadata/                Generated metadata JSON (one file per token ID)
docs/                           Economy, security and development-sequence docs
```

## Setup

```bash
npm install
cp .env.example .env    # fill in server-side values; never commit .env
```

Required environment values (server-side only, never client-side):

| Variable | Purpose |
| --- | --- |
| `ENJIN_GRAPHQL_URL` | `https://platform.enjin.io/graphql` |
| `ENJIN_API_TOKEN` | Enjin Platform API token (Settings → API Tokens) |
| `ENJIN_COLLECTION_ID` | Set after the collection transaction finalizes |
| `ENJIN_TREASURY_ADDRESS` | SS58 treasury wallet receiving the initial EMBR supply |
| `ENJIN_METADATA_BASE_URL` | Public base URL hosting `public/metadata/` |

## Development sequence

| Step | Command | Result |
| --- | --- | --- |
| 1 | Configure Enjin account + Wallet Daemon | Ready to sign transactions |
| 2 | `npm run setup:collection` | Collection created; store its ID in `ENJIN_COLLECTION_ID` |
| 3 | `npm run setup:currency` | EMBR created; initial supply minted to treasury |
| 4 | `npm run setup:nfts` | NFTs `1001`–`1008` created (existing IDs skipped) |
| 5 | `npm run metadata:generate` + publish `public/metadata/` | Public metadata URLs |
| 6–10 | Integrate the backend services (`src/services/`) | Inventory, rewards, crafting, marketplace |
| 11 | `npm run verify` | On-chain milestone checks |
| 12 | Production configuration | Live game economy |

Scripts require a funded, authorized Wallet Daemon; they submit requests through
the Enjin Platform API and poll every transaction to `FINALIZED` before treating
anything as committed. `npm run smoke` exercises all services and agent
restrictions offline, with no credentials.

## Token catalogue

Token ID `1` is the fungible EMBR currency. Token IDs `1001`–`1008` are the
initial NFT fixtures: Emberfang Greatsword (weapon, legendary), Cinderplate
Aegis (armour, epic), Ashen Sovereign (character, legendary), Veil of
Whispering Glass (skin, rare), Glasswing Slyvern (pet, epic), Emberveil
Homestead (land, rare), Crown of the Last Ember (collectible, mythic) and
Emberglass Ore (resource, uncommon). See `fixtures/token-catalogue.json`.
Token IDs are checked for existence before creation; never assume an example
ID is free in the live collection.

Emberglass Ore is a unique NFT for provenance tracking. Common stackable
crafting materials should be fungible tokens instead; use unique NFTs only for
rare, individually identifiable resources.

## AI agents

Five agent modules (`src/agents/`) act as development and operational
assistants — never as unrestricted authorities over player assets:

1. **Enjin Integration Agent** — prepares and submits GraphQL operations behind a deny-by-default approval workflow; never reports success before finalization.
2. **Game Economy Agent** — analyzes issuance/spending and recommends sink changes; cannot mint.
3. **NFT Metadata Agent** — generates and validates metadata; cannot overwrite published metadata without approval.
4. **Crafting Agent** — validates recipes, inventory and fees; prepares (never signs) mint operations.
5. **Marketplace Agent** — validates listings, items and balances; never signs purchases.

## Security rules

See [docs/security.md](docs/security.md). In short: credentials stay
server-side, all player actions are validated on the backend, transactions use
idempotency keys and are tracked to finalization, and all minting and transfers
are auditable. Do not commit real secrets.

## Docs

- [docs/economy.md](docs/economy.md) — currency sources/sinks, NFT acquisition, balance guidance
- [docs/security.md](docs/security.md) — operational and credential rules
- [docs/development-sequence.md](docs/development-sequence.md) — step-by-step rollout table
