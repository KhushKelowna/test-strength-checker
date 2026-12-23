/**
 * npm run measure -- <target> [--after] [--check]
 * Makes every breaking change in the target and records which ones its tests catch (REQ-MEAS).
 * --latest measures whatever is checked out (target:setup --latest) and only compares the score.
 * --after adds the tests Claude wrote and proved first (REQ-AFTER).
 */
import { existsSync } from "node:fs";
import { cp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { ALLOWED_DROP, differences, formatScore, hasDropped, readReport, score, type Measurement } from "../src/lib/mutants.ts";
import { checkAfter, ProofSchema, sameChanges } from "../src/lib/record.ts";
import { findTarget, mutatePatterns, type Target } from "../src/lib/targets.ts";
import { checkedOut, loadTargets, main, must, readMeasurement, resultsDir, targetDir, writeJson } from "./io.ts";

async function measure(target: Target, dir: string): Promise<Measurement> {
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

/** Adds the kept tests to the target's checkout while `work` runs, then takes them out again (REQ-AFTER-001). */
async function withNewTests<T>(target: Target, dir: string, work: () => Promise<T>): Promise<T> {
  const tests = join(resultsDir(target.name), "tests");
  const added = existsSync(tests)
    ? (await readdir(tests, { recursive: true, withFileTypes: true })).filter((e) => e.isFile()).map((e) => relative(tests, join(e.parentPath, e.name)))
    : [];
  try {
    for (const path of added) await cp(join(tests, path), join(dir, path));
    return await work();
  } finally {
    for (const path of added) await rm(join(dir, path), { force: true });
  }
}

main(async () => {
  const target = findTarget(await loadTargets(), process.argv[2]);
  if (process.argv.includes("--latest")) {
    const recorded = await readMeasurement(join(resultsDir(target.name), "before.json"));
    const newest = await measure(target, targetDir(target.name));
    console.log(`${target.name}: ${formatScore(score(newest.totals))} caught now, ${formatScore(score(recorded.totals))} recorded`);
    if (hasDropped(recorded, newest)) throw new Error(`The score fell by more than ${ALLOWED_DROP} points. New code may be missing tests.`);
    return;
  }
  const dir = await checkedOut(target);
  const after = process.argv.includes("--after");
  const results = resultsDir(target.name);
  const path = join(results, after ? "after.json" : "before.json");
  const fresh = after ? await withNewTests(target, dir, () => measure(target, dir)) : await measure(target, dir);
  const totals = after ? sameChanges((await readMeasurement(join(results, "before.json"))).totals, fresh.totals) : fresh.totals;
  const { caught, slipped } = totals;
  console.log(`${target.name}${after ? " with the new tests" : ""}: ${formatScore(score(totals))} caught (${caught} of ${caught + slipped}, ${slipped} slipped by)`);
  if (after) {
    const proof = ProofSchema.parse(JSON.parse(await readFile(join(results, "proof.json"), "utf8")));
    const problems = checkAfter(await readMeasurement(join(results, "before.json")), proof, fresh);
    if (problems.length > 0) throw new Error(`StrykerJS and the proof disagree:\n${problems.join("\n")}`);
  }
  if (!process.argv.includes("--check")) return writeJson(path, fresh);
  const problems = differences(await readMeasurement(path), fresh);
  if (problems.length > 0) throw new Error(`The recorded numbers were not reproduced:\n${problems.join("\n")}`);
  console.log("Matches the recorded numbers.");
});
