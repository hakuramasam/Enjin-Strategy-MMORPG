import { compileAll } from "./lib/compile.js";

const compiled = compileAll();
for (const [name, artifact] of Object.entries(compiled)) {
  console.log(`Compiled ${name} — ${artifact.bytecode.length / 2 - 1} bytes of bytecode`);
}
