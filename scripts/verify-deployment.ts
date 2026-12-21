import { getAddress } from "viem";
import { createPublicClient, http } from "viem";
import { base } from "viem/chains";
import { chainClients } from "../src/chain/client.js";
import { BaseOperations } from "../src/chain/operations.js";
import { TransactionTracker } from "../src/chain/tracker.js";
import { appConfig, CATALOGUE } from "../src/config.js";
import { validateMetadata, buildTokenMetadata, currencyMetadata } from "../src/metadata/generator.js";
import { loadArtifact } from "./lib/compile.js";

/**
 * Milestone verification against Base: checks the deployed contracts, the
 * initial supplies, the treasury holdings and the item configuration.
 * Read-only — safe to run at any time.
 */
async function main() {
  const config = appConfig();
  const checks: { name: string; pass: boolean; detail: string }[] = [];

  const check = (name: string, pass: boolean, detail: string) => {
    checks.push({ name, pass, detail });
    console.log(`${pass ? "PASS" : "FAIL"}  ${name} — ${detail}`);
  };

  // 0. Build-time checks (no chain required)
  try {
    const shards = loadArtifact("EmberveilShards");
    const items = loadArtifact("EmberveilItems");
    check("artifacts", true, `Shards + Items bytecode present (${shards.bytecode.length}, ${items.bytecode.length} hex chars)`);
  } catch (e) {
    check("artifacts", false, e instanceof Error ? e.message : String(e));
  }

  let metaFailures = 0;
  try {
    validateMetadata(currencyMetadata(CATALOGUE, config.siteBaseUrl), CATALOGUE.currency.tokenId);
    for (const n of CATALOGUE.nfts) validateMetadata(buildTokenMetadata(n, config), n.tokenId);
  } catch {
    metaFailures = 1;
  }
  check("metadata", metaFailures === 0, "all catalogue metadata validates");

  if (!config.embrAddress || !config.itemsAddress) {
    console.log("\nContract addresses not configured yet — chain checks skipped. Run `npm run deploy`.");
    report(checks);
    return;
  }

  // 1. On-chain checks
  const readers = chainClients({
    rpcUrl: config.rpcUrl,
    chainId: config.chainId,
    privateKey: process.env.DEPLOYER_PRIVATE_KEY ?? ("0x" + "11".repeat(32) as `0x${string}`),
  });
  const ops = new BaseOperations(readers.publicClient, readers.walletClient, config.embrAddress, config.itemsAddress, new TransactionTracker());
  const treasury = getAddress(config.treasuryAddress);
  const networkId = (await createPublicClient({ chain: base, transport: http(config.rpcUrl) }).getChainId()) ?? config.chainId;
  check("chain", networkId === config.chainId, `connected to chain ${networkId}`);

  const supply = await ops.embrTotalSupply();
  check("embr:supply", supply === 1_000_000n, `totalSupply=${supply}`);
  const treasuryEmbr = await ops.embrBalance(treasury);
  check("embr:treasury", treasuryEmbr === supply, `treasury holds ${treasuryEmbr} EMBR`);

  for (const fixture of CATALOGUE.nfts) {
    const cap = await ops.itemCap(fixture.tokenId);
    const minted = await ops.itemTotalMinted(fixture.tokenId);
    const held = await ops.itemBalance(treasury, fixture.tokenId);
    const expectedCap = BigInt(fixture.metadata.cap ?? 1);
    check(
      `item:${fixture.tokenId}`,
      cap === expectedCap && minted === expectedCap && held === expectedCap,
      `${fixture.name}: cap=${cap} minted=${minted} treasuryHolds=${held}`,
    );
    const uri = await ops.itemUri(fixture.tokenId);
    check(`item:${fixture.tokenId}:uri`, uri.endsWith(`/${fixture.tokenId}.json`), uri);
  }

  const minterOk = await ops.hasMinterRole(config.backendMinterAddress);
  check("items:minterRole", minterOk, `backend minter ${config.backendMinterAddress} holds MINTER_ROLE`);

  report(checks);
}

function report(checks: { pass: boolean }[]) {
  const failed = checks.filter((c) => !c.pass).length;
  console.log(`\n${checks.length - failed}/${checks.length} checks passed.`);
  if (failed > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error("verify failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
