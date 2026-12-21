import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import solc from "solc";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
export const artifactsDir = join(repoRoot, "artifacts");

export interface CompiledContract {
  abi: unknown[];
  bytecode: string;
}

function resolveImport(file: string): { contents: string } {
  const candidates = [
    join(repoRoot, "node_modules", file),
    join(repoRoot, "contracts", file),
    join(repoRoot, "contracts", file.replace(/^\.\//, "")),
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) return { contents: readFileSync(candidate, "utf8") };
  }
  throw new Error(`Solidity import not found: ${file}`);
}

export function compileAll(): Record<string, CompiledContract> {
  const sources: Record<string, { content: string }> = {
    "EmberveilShards.sol": { content: readFileSync(join(repoRoot, "contracts/EmberveilShards.sol"), "utf8") },
    "EmberveilItems.sol": { content: readFileSync(join(repoRoot, "contracts/EmberveilItems.sol"), "utf8") },
  };

  const input = {
    language: "Solidity",
    sources,
    settings: {
      optimizer: { enabled: true, runs: 200 },
      outputSelection: {
        "*": { "*": ["abi", "evm.bytecode.object"] },
      },
    },
  };

  const output = JSON.parse(solc.compile(JSON.stringify(input), { import: resolveImport })) as {
    errors?: { severity: string; formattedMessage: string }[];
    contracts: Record<string, Record<string, { abi: unknown[]; evm: { bytecode: { object: string } } }>>;
  };

  const errors = (output.errors ?? []).filter((e) => e.severity === "error");
  if (errors.length) {
    throw new Error(`Solidity compilation failed:\n${errors.map((e) => e.formattedMessage).join("\n")}`);
  }

  const compiled: Record<string, CompiledContract> = {};
  for (const [file, contracts] of Object.entries(output.contracts)) {
    for (const [name, artifact] of Object.entries(contracts)) {
      compiled[name] = {
        abi: artifact.abi,
        bytecode: `0x${artifact.evm.bytecode.object}`,
      };
    }
  }

  mkdirSync(artifactsDir, { recursive: true });
  for (const [name, artifact] of Object.entries(compiled)) {
    writeFileSync(join(artifactsDir, `${name}.json`), JSON.stringify(artifact, null, 2) + "\n");
  }
  return compiled;
}

export function loadArtifact(name: string): CompiledContract {
  const file = join(artifactsDir, `${name}.json`);
  if (!existsSync(file)) {
    throw new Error(`Artifact ${name} not found — run "npm run compile" first.`);
  }
  return JSON.parse(readFileSync(file, "utf8")) as CompiledContract;
}
