# Emberveil: Shattered Realms — Economy Design

## Currency: Emberglass Shards (EMBR)

| Property | Value |
| --- | --- |
| Token ID | 1 |
| Type | Fungible |
| Initial supply | 1,000,000 |
| Decimal count | 0 |
| Treasury | Game treasury wallet |

EMBR is used for quest/dungeon rewards, marketplace purchases, crafting fees,
repair and upgrade fees, land development, special event rewards and other
game-controlled sinks. The initial supply is a starting configuration, not a
final balance: monitor issuance and player spending before increasing supply.

## Currency sources

- Daily quests
- Main story quests
- Dungeon completion
- Boss encounters
- Seasonal events
- Player achievements

## Currency sinks

- Crafting fees
- Item upgrades
- Equipment repairs
- Marketplace purchases
- Land development
- Special event participation

Target: sinks should absorb roughly 40–95% of gross issuance. The
`GameEconomyAgent` monitors the ratio and flags drift, but can only
*recommend* changes — production reward rates and minting always require
operator approval.

## NFT acquisition

- **Gameplay** — boss drops, quest rewards and achievements (backend-validated eligibility).
- **Purchases** — player marketplace and game store (explicit player authorization).
- **Crafting** — consumes resources + EMBR to create new items (server-side recipe validation).

## Backend authority

The backend validates eligibility, inventory, crafting recipes and payment
before initiating any blockchain operation. Player-facing balances come from
`InventoryService`; on-chain balances are verified through on-chain RPC reads
for ownership-sensitive operations.

## Asset identifiers

Assets use the `contractAddress-tokenId` format, e.g. `<itemsContract>-1001`. The mapping
between player account ID, wallet address, contract address, token ID, token
balance, metadata URI, transaction ID and transaction status lives in the
backend database.
