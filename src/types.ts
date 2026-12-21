export interface CurrencyFixture {
  tokenId: number;
  name: string;
  symbol: string;
  type: "fungible";
  initialSupply: string;
  decimalCount: number;
  description: string;
}

export interface NftFixture {
  tokenId: number;
  name: string;
  category: string;
  rarity: string;
  description: string;
  metadata: {
    /** Maximum total supply configured on-chain at deployment (default 1). */
    cap?: number;
    attributes: Record<string, unknown>;
  };
}

export interface TokenCatalogue {
  game: {
    name: string;
    type: string;
    blockchain: string;
    deployment: {
      baseChainId: number;
      baseRpcUrl: string;
      explorerUrl: string;
      nativeCurrency: string;
      expandableTo: string[];
    };
  };
  currency: CurrencyFixture;
  nfts: NftFixture[];
}
