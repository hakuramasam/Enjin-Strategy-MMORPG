import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { CATALOGUE } from "../src/config.js";
import {
  buildTokenMetadata,
  currencyMetadata,
  validateMetadata,
} from "../src/metadata/generator.js";

/**
 * Step 5: generate metadata JSON files (one per token ID) into public/metadata/.
 * Publish this folder at METADATA_BASE_URL (the URI written into the ERC-1155
 * baseUri), e.g. via the website publisher or CDN, before or right after minting.
 *
 * Usage: npx tsx scripts/generate-metadata.ts [outputDir] [siteBaseUrl]
 */
async function main() {
  const outDir = process.argv[2] ?? "public/metadata";
  const siteBaseUrl = (process.argv[3] ?? "https://emberveil.example").replace(/\/$/, "");
  const metadataBaseUrl = process.argv[4] ?? "https://emberveil.example/metadata";

  mkdirSync(outDir, { recursive: true });

  const currencyMeta = currencyMetadata(CATALOGUE, siteBaseUrl);
  validateMetadata(currencyMeta, CATALOGUE.currency.tokenId);
  const currencyPath = join(outDir, `${CATALOGUE.currency.tokenId}.json`);
  writeFileSync(currencyPath, JSON.stringify(currencyMeta, null, 2) + "\n");
  console.log(`Wrote ${currencyPath}`);

  for (const fixture of CATALOGUE.nfts) {
    const metadata = buildTokenMetadata(fixture, { siteBaseUrl, metadataBaseUrl });
    validateMetadata(metadata, fixture.tokenId);
    const path = join(outDir, `${fixture.tokenId}.json`);
    writeFileSync(path, JSON.stringify(metadata, null, 2) + "\n");
    console.log(`Wrote ${path}`);
  }
}

main().catch((error) => {
  console.error("generate-metadata failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
