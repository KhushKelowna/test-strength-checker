/** npm run validate: every target is valid and has recorded results at its pinned commit. */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { score } from "../src/lib/mutants.ts";
import { checkAfter, ProofSchema } from "../src/lib/record.ts";
import { loadTargets, main, readMeasurement, resultsDir } from "./io.ts";

main(async () => {
  for (const target of await loadTargets()) {
    const before = await readMeasurement(join(resultsDir(target.name), "before.json"));
    if (before.commit !== target.commit) throw new Error(`${target.name} was measured at another commit. Run npm run measure -- ${target.name}`);
    if (score(before.totals) === null) throw new Error(`${target.name} has nothing to measure`);
    if (before.slipped.length !== before.totals.slipped) throw new Error(`${target.name}: the slipped list and total disagree`);
    const proof = ProofSchema.parse(JSON.parse(await readFile(join(resultsDir(target.name), "proof.json"), "utf8")));
    const problems = checkAfter(before, proof, await readMeasurement(join(resultsDir(target.name), "after.json")));
    if (problems.length > 0) throw new Error(`${target.name}:\n${problems.join("\n")}`);
  }
  console.log("Targets and results are valid.");
});
