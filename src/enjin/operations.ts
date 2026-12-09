import type {
  AttributeInput,
  CreateTokenParams,
  MintTokenParams,
  MutationResponse,
} from "../types.js";
import type { EnjinClient } from "./client.js";
import { EnjinApiError } from "./client.js";

/**
 * All operations use GraphQL variables — dynamic values are never injected
 * into query text. Operations return the transaction id and state; callers
 * must poll to FINALIZED before treating anything as committed (see
 * waitForTransaction in tracker.ts).
 */

const CREATE_COLLECTION = /* GraphQL */ `
  mutation CreateCollection($attributes: [AttributeInput]) {
    CreateCollection(attributes: $attributes) {
      id
      state
      encodedData
    }
  }
`;

const CREATE_TOKEN = /* GraphQL */ `
  mutation CreateToken($collectionId: BigInt!, $recipient: String!, $params: CreateTokenParams!) {
    CreateToken(collectionId: $collectionId, recipient: $recipient, params: $params) {
      id
      state
      encodedData
    }
  }
`;

const MINT_TOKEN = /* GraphQL */ `
  mutation MintToken($collectionId: BigInt!, $recipient: String!, $params: MintTokenParams!) {
    MintToken(collectionId: $collectionId, recipient: $recipient, params: $params) {
      id
      state
      encodedData
    }
  }
`;

const TRANSFER_TOKEN = /* GraphQL */ `
  mutation TransferToken($collectionId: BigInt!, $recipient: String!, $params: TransferTokenParams!) {
    TransferToken(collectionId: $collectionId, recipient: $recipient, params: $params) {
      id
      state
      encodedData
    }
  }
`;

const GET_TRANSACTION = /* GraphQL */ `
  query GetTransaction($id: Int!) {
    GetTransaction(id: $id) {
      id
      state
      method
      wallet {
        address
      }
    }
  }
`;

const GET_TOKEN = /* GraphQL */ `
  query GetToken($collectionId: BigInt!, $tokenId: BigInt!) {
    GetToken(collectionId: $collectionId, tokenId: $tokenId) {
      tokenId
      supply
      cap
      capAmount
      metadata
    }
  }
`;

const GET_WALLET_BALANCE = /* GraphQL */ `
  query GetWallet($account: String!, $collectionId: BigInt!) {
    GetWallet(account: $account) {
      balances(collectionId: $collectionId) {
        tokenId
        amount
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

export class EnjinOperations {
  constructor(private readonly client: EnjinClient) {}

  async createCollection(attributes: AttributeInput[]): Promise<MutationResponse> {
    return this.client.request<{ CreateCollection: MutationResponse }>(CREATE_COLLECTION, { attributes }).then(
      (d) => d.CreateCollection,
    );
  }

  async createToken(
    collectionId: string,
    recipient: string,
    params: CreateTokenParams,
  ): Promise<MutationResponse> {
    assertSs58Address(recipient, "recipient");
    return this.client
      .request<{ CreateToken: MutationResponse }>(CREATE_TOKEN, { collectionId, recipient, params })
      .then((d) => d.CreateToken);
  }

  async mintToken(
    collectionId: string,
    recipient: string,
    params: MintTokenParams,
  ): Promise<MutationResponse> {
    assertSs58Address(recipient, "recipient");
    return this.client
      .request<{ MintToken: MutationResponse }>(MINT_TOKEN, { collectionId, recipient, params })
      .then((d) => d.MintToken);
  }

  async transferToken(
    collectionId: string,
    recipient: string,
    params: { tokenId: { integer: number }; amount: string },
  ): Promise<MutationResponse> {
    assertSs58Address(recipient, "recipient");
    return this.client
      .request<{ TransferToken: MutationResponse }>(TRANSFER_TOKEN, { collectionId, recipient, params })
      .then((d) => d.TransferToken);
  }

  async getTransaction(id: number): Promise<{ id: number; state: string; method?: string } | null> {
    try {
      const data = await this.client.request<{
        GetTransaction: { id: number; state: string; method?: string } | null;
      }>(GET_TRANSACTION, { id });
      return data.GetTransaction;
    } catch (error) {
      if (error instanceof EnjinApiError && error.status && error.status >= 500) {
        return null;
      }
      throw error;
    }
  }

  async tokenExists(collectionId: string, tokenId: number): Promise<boolean> {
    try {
      const data = await this.client.request<{ GetToken: unknown }>(GET_TOKEN, {
        collectionId,
        tokenId: String(tokenId),
      });
      return data.GetToken != null;
    } catch (error) {
      if (error instanceof EnjinApiError && error.status === 404) {
        return false;
      }
      throw error;
    }
  }

  async walletBalances(
    account: string,
    collectionId: string,
  ): Promise<{ tokenId: string; amount: string }[]> {
    assertSs58Address(account, "account");
    const data = await this.client.request<{
      GetWallet: { balances: { tokenId: string; amount: string }[] } | null;
    }>(GET_WALLET_BALANCE, { account, collectionId });
    return data.GetWallet?.balances ?? [];
  }
}
