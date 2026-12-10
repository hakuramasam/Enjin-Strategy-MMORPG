import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { NftFixture, TokenCatalogue } from "./types.js";

const cataloguePath = fileURLToPath(new URL("../fixtures/token-catalogue.json", import.meta.url));
export const CATALOGUE = JSON.parse(readFileSync(cataloguePath, "utf8")) as unknown as TokenCatalogue;

export const GAME_NAME = CATALOGUE.game.name;
export const CURRENCY = CATALOGUE.currency;

export function nftFixtures(): NftFixture[] {
  return CATALOGUE.nfts;
}

const required = (key: string, value: string | undefined): string => {
  if (!value || value === "YOUR_API_TOKEN" || value.startsWith("INSERT_") || value.startsWith("REPLACE_")) {
    throw new Error(
      `Missing configuration value: ${key}. Copy .env.example to .env and set real server-side values.`,
    );
  }
  return value;
};

export interface AppConfig {
  graphqlUrl: string;
  apiToken: string;
  collectionId: string;
  treasuryAddress: string;
  metadataBaseUrl: string;
  envId: string;
  nodeEnv: string;
  network: "CANARY" | "ENJIN";
  chain: "MATRIX" | "RELAY";
}

export function loadConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  const env = process.env;
  const network = (overrides.network ?? env.ENJIN_NETWORK ?? "CANARY").toUpperCase() as AppConfig["network"];
  return {
    graphqlUrl: overrides.graphqlUrl ?? env.ENJIN_GRAPHQL_URL ?? "https://platform.enjin.io/graphql",
    apiToken: required("ENJIN_API_TOKEN", overrides.apiToken ?? env.ENJIN_API_TOKEN),
    collectionId: required("ENJIN_COLLECTION_ID", overrides.collectionId ?? env.ENJIN_COLLECTION_ID),
    treasuryAddress: required(
      "ENJIN_TREASURY_ADDRESS",
      overrides.treasuryAddress ?? env.ENJIN_TREASURY_ADDRESS,
    ),
    metadataBaseUrl: (overrides.metadataBaseUrl ?? env.ENJIN_METADATA_BASE_URL ?? "https://emberveil.example/metadata").replace(/\/$/, ""),
    envId: overrides.envId ?? env.EMBERVEIL_ENV_ID ?? "dev",
    nodeEnv: overrides.nodeEnv ?? env.NODE_ENV ?? "development",
    network,
    chain: (overrides.chain ?? env.ENJIN_CHAIN ?? "MATRIX").toUpperCase() as AppConfig["chain"],
  };
}
