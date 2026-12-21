// Helper for the Privy zero-key deployment (scripts/deploy-privy.ts generates
// privy/deploy-emberveil.sh, which pipes JSON through this extractor).
// Modes:
//   hash            — find the tx hash in privy CLI output (stdin)
//   receipt-check   — echo result JSON only if the receipt exists (stdin = RPC response)
//   status          — print receipt status field (stdin = receipt JSON)
//   contract        — print receipt contractAddress field (stdin = receipt JSON)
const mode = process.argv[2];
let d = "";
process.stdin.on("data", (c) => (d += c));
process.stdin.on("end", () => {
  if (mode === "hash") {
    const m = d.match(/0x[0-9a-fA-F]{64}/);
    if (!m) {
      console.error("No transaction hash found in CLI output:\n" + d);
      process.exit(1);
    }
    console.log(m[0]);
    return;
  }
  let j;
  try {
    j = JSON.parse(d);
  } catch (e) {
    console.error("JSON parse error: " + (e instanceof Error ? e.message : e));
    process.exit(1);
  }
  if (mode === "receipt-check") {
    if (j.result) console.log(JSON.stringify(j.result));
  } else if (mode === "status") {
    console.log(j.status ?? "");
  } else if (mode === "contract") {
    console.log(j.contractAddress ?? "");
  } else {
    console.error("Unknown mode: " + mode);
    process.exit(1);
  }
});
