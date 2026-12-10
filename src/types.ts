export interface AttributeInput {
  key: string;
  value: string;
  immutable?: boolean;
}

export interface TokenMetadataInput {
  name: string;
  symbol?: string;
  decimalCount?: number;
}

export interface CreateTokenParams {
  tokenId: { integer: number };
  initialSupply: string;
  metadata?: TokenMetadataInput;
  cap?: { type: "COLLAPSING_SUPPLY" | "SUPPLY"; supply?: string };
  attributes?: AttributeInput[];
}

export interface MintTokenParams {
  tokenId: { integer: number };
  amount: string;
}

export interface TransactionRecord {
  /** Platform transaction uuid (V3 CreateTransaction). */
  uuid: string;
  state: string;
  collectionId?: string;
  tokenId?: string;
  kind: "CreateCollection" | "CreateToken" | "MintToken" | "TransferToken";
  submittedAt: string;
  finalizedAt?: string;
  idempotencyKey: string;
}

export interface NftFixture {
  tokenId: number;
  name: string;
  category: string;
  rarity: string;
  description: string;
  metadata: {
    attributes: Record<string, unknown>;
  };
}

export interface CurrencyFixture {
  tokenId: number;
  name: string;
  symbol: string;
  type: string;
  initialSupply: string;
  decimalCount: number;
  description: string;
}

export interface TokenCatalogue {
  game: {
    name: string;
    type: string;
    blockchain: string;
    graphqlEndpoint: string;
  };
  currency: CurrencyFixture;
  nfts: NftFixture[];
  notes: string[];
}
