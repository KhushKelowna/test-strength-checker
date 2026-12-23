/** npm run site: builds the report page into site/ from the recorded results (REQ-SITE). */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { ProofSchema } from "../src/lib/record.ts";
import { pickExamples, type Example } from "../src/lib/site/examples.ts";
import { renderPage, type TargetResult } from "../src/lib/site/page.ts";
import type { Target } from "../src/lib/targets.ts";
import { ROOT, checkedOut, loadTargets, main, readMeasurement, resultsDir } from "./io.ts";

const EXAMPLES_PER_TARGET = 3;

/** A source file at the pinned commit: from the local clone if there is one, else from GitHub. */
async function sourceOf(target: Target, file: string): Promise<string> {
  const dir = await checkedOut(target).catch(() => null);
  if (dir) return readFile(join(dir, file), "utf8");
  const url = `${target.repo.replace("https://github.com/", "https://raw.githubusercontent.com/")}/${target.commit}/${file}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return response.text();
}

main(async () => {
  const results: TargetResult[] = [];
  const perTarget: Example[][] = [];
  for (const target of await loadTargets()) {
    const dir = resultsDir(target.name);
    const before = await readMeasurement(join(dir, "before.json"));
    const after = await readMeasurement(join(dir, "after.json"));
    const proof = ProofSchema.parse(JSON.parse(await readFile(join(dir, "proof.json"), "utf8")));
    results.push({ target, before, proof, after });
    const files = [...new Set(before.slipped.map((m) => m.file))];
    const sources = new Map(await Promise.all(files.map(async (f) => [f, await sourceOf(target, f)] as const)));
    perTarget.push(pickExamples(before, proof, sources, EXAMPLES_PER_TARGET));
  }
  // One from each repo in turn, so the first few examples show different code.
  const examples = Array.from({ length: EXAMPLES_PER_TARGET }, (_, i) => perTarget.flatMap((list) => list.slice(i, i + 1))).flat();
  await mkdir(join(ROOT, "site"), { recursive: true });
  await writeFile(join(ROOT, "site", "index.html"), renderPage(results, examples));
  console.log(`site/index.html: ${results.length} repos, ${examples.length} examples`);
});
