import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { TokenCatalogue } from "./types.js";

/**
 * Server-side configuration for the Emberveil economy on Base Mainnet.
 * Secrets (deployer key) never leave the backend process; nothing here is
 * safe to expose to game clients.
 */

export const BASE_CHAIN_ID = 8453;
export const BASE_RPC_URL = "https://mainnet.base.org";
export const BASE_EXPLORER_URL = "https://basescan.org";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));

export function loadCatalogue(): TokenCatalogue {
  const raw = readFileSync(`${repoRoot}fixtures/token-catalogue.json`, "utf8");
  return JSON.parse(raw) as TokenCatalogue;
}

export const CATALOGUE: TokenCatalogue = loadCatalogue();

export interface AppConfig {
  chainId: number;
  rpcUrl: string;
  explorerUrl: string;
  /** Address holding the initial EMBR supply and admin roles. */
  treasuryAddress: `0x${string}`;
  /** Backend signer allowed to mint items (MINTER_ROLE). */
  backendMinterAddress: `0x${string}`;
  embrAddress?: `0x${string}`;
  itemsAddress?: `0x${string}`;
  metadataBaseUrl: string;
  siteBaseUrl: string;
  envId: string;
}

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable ${name} (see .env.example).`);
  return value;
}

function asAddress(value: string | undefined): `0x${string}` | undefined {
  return value && /^0x[a-fA-F0-9]{40}$/.test(value) ? (value as `0x${string}`) : undefined;
}

export function appConfig(): AppConfig {
  const treasuryAddress = asAddress(requireEnv("TREASURY_ADDRESS"));
  if (!treasuryAddress) throw new Error("TREASURY_ADDRESS must be a valid EVM address.");

  const backendMinter = asAddress(process.env.BACKEND_MINTER_ADDRESS) ?? treasuryAddress;

  return {
    chainId: Number(process.env.BASE_CHAIN_ID ?? BASE_CHAIN_ID),
    rpcUrl: process.env.BASE_RPC_URL ?? BASE_RPC_URL,
    explorerUrl: process.env.BASE_EXPLORER_URL ?? BASE_EXPLORER_URL,
    treasuryAddress,
    backendMinterAddress: backendMinter,
    embrAddress: asAddress(process.env.EMBR_CONTRACT_ADDRESS),
    itemsAddress: asAddress(process.env.ITEMS_CONTRACT_ADDRESS),
    metadataBaseUrl: process.env.METADATA_BASE_URL ?? "https://emberveil.example/metadata",
    siteBaseUrl: process.env.SITE_BASE_URL ?? "https://emberveil.example",
    envId: process.env.EMBERVEIL_ENV_ID ?? "dev",
  };
}

/** Asset identifier format: "<contractAddress>-<tokenId>" (lowercased address). */
export function assetId(contractAddress: string, tokenId: number | string): string {
  return `${contractAddress.toLowerCase()}-${tokenId.toString()}`;
}
