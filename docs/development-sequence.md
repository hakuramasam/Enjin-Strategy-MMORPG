# Development Sequence

| Step | Task | Command / location | Expected result |
| --- | --- | --- | --- |
| 1 | Fund a deployer wallet with ETH on Base; configure `.env` | Base Mainnet (chain 8453) | Ready to sign transactions |
| 2 | Deploy contracts | `npm run compile` + `npm run deploy` | `EmberveilShards` + `EmberveilItems` deployed; EMBR minted to treasury; addresses in `deployments/` |
| 3 | Create EMBR currency | `npm run setup:currency` | Token 1 created; initial supply minted to treasury |
| 4 | Create NFT assets | `npm run setup:nfts` | Token IDs 1001–1008 created (existing IDs skipped) |
| 5 | Publish metadata JSON | `npm run metadata:generate`, host `public/metadata/` | Public metadata URLs resolvable |
| 6 | Connect game backend | `src/index.ts` exports | Base integration service usable |
| 7 | Implement player inventory | `src/services/inventory.ts` | Ownership and balance tracking |
| 8 | Implement rewards | `src/services/economy.ts` | Controlled EMBR distribution |
| 9 | Implement crafting | `src/services/crafting.ts` | Resource consumption and item creation |
| 10 | Implement marketplace | `src/services/marketplace.ts` | Purchases and player trading |
| 11 | Test all transactions | `npm run smoke` + `npm run verify` | Verified end-to-end flows |
| 12 | Deploy production configuration | Production `.env`, separate credentials | Live game economy |

## Milestone completion criteria

- The Emberveil: Shattered Realms collection exists.
- EMBR is created and its initial supply is held by the treasury.
- All eight example NFTs are created.
- Metadata is published and resolvable.
- The game backend can verify ownership and balances.
- Reward and crafting operations are validated server-side.
- Transactions can be tracked from submission to finalization.
