/**
 * npm run measure -- <target> [--check]
 * Makes every breaking change in the target and records which ones its tests catch (REQ-MEAS).
 */
import { readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { differences, formatScore, readReport, score, type Measurement } from "../src/lib/mutants.ts";
import { findTarget, mutatePatterns, type Target } from "../src/lib/targets.ts";
import { checkedOut, loadTargets, main, must, readMeasurement, resultsDir, writeJson } from "./io.ts";

export async function measure(target: Target): Promise<Measurement> {
  const dir = await checkedOut(target);
  const config = join(dir, "stryker.checker.json");
  const report = join(dir, "reports", "checker-mutation.json");
  await writeFile(
    config,
    JSON.stringify({
      testRunner: "vitest",
      plugins: ["@stryker-mutator/vitest-runner"],
      mutate: mutatePatterns(target),
      coverageAnalysis: "perTest",
      reporters: ["json"],
      jsonReporter: { fileName: "reports/checker-mutation.json" },
      // Generous, so a busy machine does not turn a slow test into a caught change.
      timeoutMS: 15_000,
      allowConsoleColors: false,
      warnings: { slow: false },
    }),
  );
  await rm(report, { force: true });
  try {
    await must("npx", ["stryker", "run", "stryker.checker.json"], dir);
    return readReport(JSON.parse(await readFile(report, "utf8")), target);
  } finally {
    await rm(config, { force: true });
  }
}

main(async () => {
  const target = findTarget(await loadTargets(), process.argv[2]);
  const path = join(resultsDir(target.name), "before.json");
  const fresh = await measure(target);
  const { caught, slipped } = fresh.totals;
  console.log(`${target.name}: ${formatScore(score(fresh.totals))} caught (${caught} of ${caught + slipped}, ${slipped} slipped by)`);

  if (!process.argv.includes("--check")) return writeJson(path, fresh);
  const problems = differences(await readMeasurement(path), fresh);
  if (problems.length > 0) throw new Error(`The recorded numbers were not reproduced:\n${problems.join("\n")}`);
  console.log("Matches the recorded numbers.");
});
