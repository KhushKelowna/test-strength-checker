/** npm run target:setup -- <target> [--latest]: clones a target at its pinned commit (or newest) and installs it with StrykerJS (REQ-TGT-003). */
import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { findTarget } from "../src/lib/targets.ts";
import { loadTargets, main, must, targetDir } from "./io.ts";

const STRYKER = "10.2.0";

main(async () => {
  const target = findTarget(await loadTargets(), process.argv[2]);
  const dir = targetDir(target.name);
  if (!existsSync(join(dir, ".git"))) {
    await mkdir(dir, { recursive: true });
    await must("git", ["init", "-q"], dir);
    await must("git", ["remote", "add", "origin", target.repo], dir);
  }
  const commit = process.argv.includes("--latest") ? "HEAD" : target.commit;
  await must("git", ["fetch", "-q", "--depth", "1", "origin", commit], dir);
  await must("git", ["checkout", "-q", "--force", "--detach", "FETCH_HEAD"], dir);
  await must("npm", ["ci", "--ignore-scripts", "--no-audit", "--no-fund"], dir);
  // Installed into the clone only, because the Vitest plugin must load the target's own Vitest.
  await must("npm", ["install", "--no-save", "--ignore-scripts", "--no-audit", "--no-fund", `@stryker-mutator/core@${STRYKER}`, `@stryker-mutator/vitest-runner@${STRYKER}`], dir);
  console.log(`${target.name} is ready at ${commit.slice(0, 7)}`);
});
