import type { AttributeInput, CreateTokenParams, MintTokenParams } from "../types.js";
import type { EnjinClient } from "./client.js";

/**
 * Enjin Platform V3 API. All operations route through CreateTransaction with
 * a network/chain target and a TransactionInput action — verified against the
 * live schema at https://platform.enjin.io/graphql (the V2-style
 * CreateCollection/CreateToken/MintToken mutations no longer exist).
 * Values are passed as GraphQL variables — never injected into query text.
 * Operations return a transaction uuid; callers must poll to FINALIZED before
 * treating anything as committed (see waitForTransaction in tracker.ts).
 */

const CREATE_TX = /* GraphQL */ `
  mutation CreateTransactionTx(
    $network: Network!
    $chain: Chain!
    $idempotencyKey: String
    $transaction: TransactionInput!
  ) {
    CreateTransaction(network: $network, chain: $chain, idempotencyKey: $idempotencyKey, transaction: $transaction) {
      uuid
      state
      idempotencyKey
    }
  }
`;

const GET_TRANSACTION = /* GraphQL */ `
  query GetTransaction($network: Network!, $chain: Chain!, $uuid: String!) {
    GetTransaction(network: $network, chain: $chain, uuid: $uuid) {
      uuid
      state
      error
    }
  }
`;

const GET_COLLECTIONS_BY_OWNER = /* GraphQL */ `
  query GetCollectionsByOwner($network: Network!, $chain: Chain!, $address: String) {
    GetCollections(network: $network, chain: $chain, address: $address) {
      id
      owner {
        address
      }
      attributes {
        key
        value
      }
    }
  }
`;

const GET_TOKEN = /* GraphQL */ `
  query GetToken($network: Network!, $chain: Chain!, $collectionId: BigInt!, $tokenId: BigInt!) {
    GetToken(network: $network, chain: $chain, collectionId: $collectionId, tokenId: $tokenId) {
      tokenId
      supply
      isNonFungible
    }
  }
`;

const GET_ACCOUNT_BALANCES = /* GraphQL */ `
  query GetAccountBalances($network: Network!, $chain: Chain!, $address: String!) {
    GetAccount(network: $network, chain: $chain, address: $address) {
      address
      balance
      tokens {
        balance
        token {
          tokenId
          collection {
            id
          }
        }
      }
    }
  }
`;

const SS58_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{47,48}$/;

export function assertSs58Address(address: string, label = "wallet address"): void {
  if (!SS58_ADDRESS.test(address)) {
    throw new Error(`Invalid ${label}: expected an SS58 address.`);
  }
}

export type EnjinNetwork = "CANARY" | "ENJIN";
export type EnjinChain = "MATRIX" | "RELAY";

export interface TransactionResult {
  uuid: string;
  state: string;
  idempotencyKey?: string;
}

export interface CollectionSummary {
  collectionId: string;
  name?: string | null;
  ownerAddress?: string | null;
}

export interface AccountBalance {
  collectionId: string;
  tokenId: string;
  amount: string;
}

export class EnjinOperations {
  constructor(
    private readonly client: EnjinClient,
    private readonly network: EnjinNetwork = "CANARY",
    private readonly chain: EnjinChain = "MATRIX",
  ) {}

  private async createTransactionAction(
    transaction: Record<string, unknown>,
    idempotencyKey: string,
  ): Promise<TransactionResult> {
    return this.client.request<{ CreateTransaction: TransactionResult }>(CREATE_TX, {
      network: this.network,
      chain: this.chain,
      idempotencyKey,
      transaction,
    }).then((d) => d.CreateTransaction);
  }

  /**
   * Creates the game collection. Returns the transaction uuid — the actual
   * collectionId is assigned on-chain at finalization and read back with
   * findCollectionByOwner.
   */
  async createCollection(
    attributes: AttributeInput[],
    idempotencyKey = `create-collection:${Date.now()}`,
  ): Promise<TransactionResult> {
    return this.createTransactionAction(
      {
        createCollection: {
          attributes,
          forceCollapsingSupply: false,
        },
      },
      idempotencyKey,
    );
  }

  /** Creates a token (fungible currency or NFT) — includes the initial mint. */
  async createToken(
    recipient: string,
    collectionId: string,
    params: CreateTokenParams,
    idempotencyKey = `create-token:${collectionId}:${params.tokenId.integer}:${Date.now()}`,
  ): Promise<TransactionResult> {
    assertSs58Address(recipient, "recipient");
    return this.createTransactionAction(
      {
        createToken: {
          recipient,
          collectionId,
          tokenId: params.tokenId.integer,
          initialSupply: params.initialSupply,
          listingForbidden: false,
          infusion: "0",
          anyoneCanInfuse: false,
          isLendable: false,
          ...(params.cap ? { cap: params.cap } : {}),
          ...(params.attributes ? { attributes: params.attributes } : {}),
        },
      },
      idempotencyKey,
    );
  }

  /** Mints additional supply of an existing token. */
  async mintToken(
    recipient: string,
    collectionId: string,
    params: MintTokenParams,
    idempotencyKey = `mint-token:${collectionId}:${params.tokenId.integer}:${Date.now()}`,
  ): Promise<TransactionResult> {
    assertSs58Address(recipient, "recipient");
    return this.createTransactionAction(
      {
        mintToken: {
          recipient,
          collectionId,
          tokenId: params.tokenId.integer,
          amount: params.amount,
        },
      },
      idempotencyKey,
    );
  }

  /** Transfers tokens between wallets. */
  async transferToken(
    recipient: string,
    collectionId: string,
    params: { tokenId: { integer: number }; amount: string },
    idempotencyKey = `transfer-token:${collectionId}:${params.tokenId.integer}:${Date.now()}`,
  ): Promise<TransactionResult> {
    assertSs58Address(recipient, "recipient");
    return this.createTransactionAction(
      {
        transferToken: {
          recipient,
          collectionId,
          tokenId: params.tokenId.integer,
          amount: params.amount,
        },
      },
      idempotencyKey,
    );
  }

  async getTransaction(uuid: string): Promise<{ uuid: string; state: string; error?: string | null } | null> {
    const data = await this.client.request<{
      GetTransaction: { uuid: string; state: string; error?: string | null } | null;
    }>(GET_TRANSACTION, { network: this.network, chain: this.chain, uuid });
    return data.GetTransaction;
  }

  /** Lists collections owned by an address (the created collectionId is on-chain-assigned). */
  async listCollectionsByOwner(ownerAddress: string): Promise<CollectionSummary[]> {
    const data = await this.client.request<{
      GetCollections: {
        id: string;
        owner: { address: string } | null;
        attributes: { key: string; value?: string | null }[];
      }[];
    }>(GET_COLLECTIONS_BY_OWNER, { network: this.network, chain: this.chain, address: ownerAddress });
    return (data.GetCollections ?? []).map((c) => ({
      collectionId: c.id,
      name: c.attributes.find((a) => a.key === "name")?.value ?? null,
      ownerAddress: c.owner?.address ?? null,
    }));
  }

  async findCollectionByOwnerAndName(ownerAddress: string, name: string): Promise<CollectionSummary | null> {
    const collections = await this.listCollectionsByOwner(ownerAddress);
    return collections.find((c) => c.name === name) ?? null;
  }

  async tokenExists(collectionId: string, tokenId: number): Promise<boolean> {
    const data = await this.client.request<{ GetToken: { tokenId: string } | null }>(GET_TOKEN, {
      network: this.network,
      chain: this.chain,
      collectionId,
      tokenId: String(tokenId),
    });
    return data.GetToken != null;
  }

  async accountBalances(address: string): Promise<AccountBalance[]> {
    assertSs58Address(address, "account");
    const data = await this.client.request<{
      GetAccount: {
        address: string;
        balance?: string | null;
        tokens: { balance: string; token: { tokenId: string; collection: { id: string } } }[];
      } | null;
    }>(GET_ACCOUNT_BALANCES, { network: this.network, chain: this.chain, address });
    return (data.GetAccount?.tokens ?? []).map((t) => ({
      collectionId: t.token.collection.id,
      tokenId: t.token.tokenId,
      amount: t.balance,
    }));
  }
}
