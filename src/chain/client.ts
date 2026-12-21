import { createPublicClient, createWalletClient, http, type Account, type Chain, type PublicClient, type WalletClient } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { base } from "viem/chains";

export interface ChainClients {
  chain: Chain;
  publicClient: PublicClient;
  walletClient: WalletClient;
  account: Account;
}

/**
 * Build viem clients for the deployment/backend signer. The private key is
 * read from the environment inside this module only; it must never be logged,
 * serialized, or sent to any game client.
 */
export function chainClients(options: {
  rpcUrl: string;
  chainId: number;
  privateKey: `0x${string}`;
}): ChainClients {
  const chain: Chain =
    options.chainId === base.id
      ? base
      : {
          ...base,
          id: options.chainId,
          name: `Emberveil L2 (${options.chainId})`,
          rpcUrls: { default: { http: [options.rpcUrl] } },
        };

  const publicClient = createPublicClient({ chain, transport: http(options.rpcUrl) });
  const account: Account = privateKeyToAccount(options.privateKey);
  const walletClient = createWalletClient({ chain, transport: http(options.rpcUrl), account });
  return { chain, publicClient, walletClient, account };
}
