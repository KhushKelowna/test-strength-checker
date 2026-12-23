/** npm run validate: every target is valid and has a recorded measurement at its pinned commit. */
import { join } from "node:path";
import { score } from "../src/lib/mutants.ts";
import { loadTargets, main, readMeasurement, resultsDir } from "./io.ts";

main(async () => {
  for (const target of await loadTargets()) {
    const before = await readMeasurement(join(resultsDir(target.name), "before.json"));
    if (before.commit !== target.commit) throw new Error(`${target.name} was measured at another commit. Run npm run measure -- ${target.name}`);
    if (score(before.totals) === null) throw new Error(`${target.name} has nothing to measure`);
    if (before.slipped.length !== before.totals.slipped) throw new Error(`${target.name}: the slipped list and total disagree`);
  }
  console.log("Targets and results are valid.");
});
