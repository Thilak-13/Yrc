import { build } from "esbuild";
import { fileURLToPath } from "node:url";

await build({
  absWorkingDir: fileURLToPath(new URL("../", import.meta.url)),
  entryPoints: { worker: "./src/worker/index.ts", migrate: "./src/db/migrate-cli.ts", seed: "./src/db/seed-cli.ts" },
  bundle: true, platform: "node", target: "node22", format: "cjs", packages: "external", outdir: "dist",
});
