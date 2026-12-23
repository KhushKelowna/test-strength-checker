/**
 * npm run strengthen -- <target> [--check]
 * Asks Claude for the missing tests, proves each one, and records the result (REQ-ASK, REQ-PROVE).
 */
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { checkSetup, checkTest, importLine, parseAnswer, type Answer } from "../src/lib/answer.ts";
import type { Mutant } from "../src/lib/mutants.ts";
import { buildPrompt, SYSTEM_PROMPT, type Feedback } from "../src/lib/prompt.ts";
import { judge, type Judged } from "../src/lib/proof.ts";
import { ProofSchema, summarize, type Claim, type Proof, type Proposal } from "../src/lib/record.ts";
import { findTarget, type Target } from "../src/lib/targets.ts";
import { buildTestFile, testPath, type ProposedTest, type TestGroup } from "../src/lib/test-file.ts";
import { ask } from "./claude.ts";
import { loadTargets, main, readMeasurement, resultsDir, writeJson } from "./io.ts";
import { prover, type Prover } from "./prover.ts";

const MODEL = "claude-sonnet-5-6";
const ROUNDS = 2;
const MAX_CHANGES = 60;
const REAL_RUNS = 3;

/** Refuses, type checks and runs one answer's tests. */
async function proveAnswer(p: Prover, target: Target, file: string, answer: Answer, taken: Set<string>, open: Mutant[]): Promise<Judged[]> {
  const out = new Map<string, Judged>();
  const refuse = (title: string, verdict: Judged["verdict"], detail: string) => out.set(title, { title, verdict, detail, caught: [] });

  let shared = checkSetup(answer.setup);
  if (shared) shared = `The shared setup ${shared}`;
  try {
    for (const entry of answer.imports) importLine(entry, file, target.importExtension);
  } catch (error) {
    shared ??= `The file ${error instanceof Error ? error.message : String(error)}`;
  }
  const seen = new Set(taken);
  let tests: ProposedTest[] = [];
  for (const test of answer.tests) {
    const problem = shared ?? checkTest(test) ?? (seen.has(test.title) ? "repeats the title of another test" : null);
    if (problem) refuse(test.title, "refused", problem);
    else tests.push(test);
    seen.add(test.title);
  }

  const path = testPath(file);
  const build = () => buildTestFile({ sourceFile: file, imports: answer.imports, extension: target.importExtension, groups: [{ setup: answer.setup, tests }] });
  if (tests.length > 0) {
    const errors = await p.typeCheck(path, build());
    for (const test of tests) {
      const error = errors.find((e) => e.title === test.title || e.title === null);
      if (error) refuse(test.title, "type error", error.message);
    }
    tests = tests.filter((t) => !out.has(t.title));
  }
  if (tests.length > 0) {
    const { text } = build();
    const real = await p.onRealCode(path, text, REAL_RUNS);
    const broken = await p.onBrokenCopies(path, text, open);
    for (const judged of judge(tests.map((t) => t.title), real, broken)) out.set(judged.title, judged);
  }
  return answer.tests.map((t) => out.get(t.title)).filter((j): j is Judged => j !== undefined);
}

interface FileResult {
  proposals: Proposal[];
  claims: Claim[];
  calls: number;
  testFile: string | null;
}

async function strengthenFile(p: Prover, target: Target, file: string, slipped: Mutant[]): Promise<FileResult> {
  const source = await p.source(file);
  const existing = await p.existingTests(file);
  const proposals: Proposal[] = [];
  const claims = new Map<string, string>();
  const caught = new Set<string>();
  const imports: Answer["imports"] = [];
  const groups: TestGroup[] = [];
  let feedback: Feedback[] = [];
  let calls = 0;

  for (let round = 1; round <= ROUNDS; round++) {
    const open = slipped.filter((m) => !caught.has(m.id));
    const changes = open.filter((m) => !claims.has(m.id)).slice(0, MAX_CHANGES);
    if (changes.length === 0) break;
    const keptSoFar = groups.flatMap((g) => g.tests.map((t) => t.code)).join("\n\n");
    const tests = keptSoFar ? `${existing ?? ""}\n\n// Kept from your earlier answer:\n${keptSoFar}` : existing;
    const text = await ask({ model: MODEL, systemPrompt: SYSTEM_PROMPT, prompt: buildPrompt({ file, source, tests, changes, feedback }) });
    calls++;
    let answer: Answer;
    try {
      answer = parseAnswer(text);
    } catch (error) {
      feedback = [{ title: "(whole answer)", code: "", problem: error instanceof Error ? error.message : String(error) }];
      console.log(`  ${file} round ${round}: unreadable answer`);
      continue;
    }

    const asked = new Set(changes.map((m) => m.id));
    for (const { id, reason } of answer.cannotCatch) if (asked.has(id)) claims.set(id, reason);
    const judged = await proveAnswer(p, target, file, answer, new Set(proposals.filter((x) => x.verdict === "kept").map((x) => x.title)), open);
    feedback = [];
    const kept: ProposedTest[] = [];
    judged.forEach((j) => {
      const test = answer.tests.find((t) => t.title === j.title);
      if (!test) return;
      proposals.push({ file, round, title: j.title, code: test.code, claimed: test.catches.filter((id) => asked.has(id)), caught: j.caught, verdict: j.verdict, detail: j.detail });
      if (j.verdict === "kept") {
        kept.push(test);
        for (const id of j.caught) caught.add(id);
      } else if (j.verdict !== "adds nothing new") feedback.push({ title: j.title, code: test.code, problem: `${j.verdict}: ${j.detail}` });
    });
    groups.push({ setup: answer.setup, tests: kept });
    imports.push(...answer.imports);
    console.log(`  ${file} round ${round}: ${kept.length} of ${judged.length} tests kept, ${slipped.length - open.length + open.filter((m) => caught.has(m.id)).length} of ${slipped.length} changes now caught`);
  }

  const any = groups.some((g) => g.tests.length > 0);
  return {
    proposals,
    calls,
    claims: [...claims].map(([id, reason]) => ({ id, file, reason, disproved: caught.has(id) })),
    testFile: any ? buildTestFile({ sourceFile: file, imports, extension: target.importExtension, groups }).text : null,
  };
}

main(async () => {
  const target = findTarget(await loadTargets(), process.argv[2]);
  const check = process.argv.includes("--check");
  const results = resultsDir(target.name);
  const before = await readMeasurement(join(results, "before.json"));
  if (before.commit !== target.commit) throw new Error("Measure the target at its pinned commit first");
  const p = await prover(target);

  const proof: Proof = { target: target.name, commit: target.commit, model: MODEL, calls: 0, proposals: [], cannotCatch: [] };
  const files = new Map<string, string>();
  for (const file of [...new Set(before.slipped.map((m) => m.file))].sort()) {
    const result = await strengthenFile(p, target, file, before.slipped.filter((m) => m.file === file));
    proof.calls += result.calls;
    proof.proposals.push(...result.proposals);
    proof.cannotCatch.push(...result.claims);
    if (result.testFile) files.set(testPath(file), result.testFile);
  }

  // The kept tests, all together in their final files, must still pass on the real code.
  for (const [path, text] of files) {
    const [run] = await p.onRealCode(path, text, 1);
    if (!run || run.loadError || run.failed.size > 0) throw new Error(`${path} fails once its kept tests are put together: ${run?.loadError ?? [...(run?.failed ?? [])].join("; ")}`);
  }

  const s = summarize(proof);
  console.log(`${target.name}: Claude wrote ${s.proposed} tests, ${s.verdicts.kept} were kept. They catch ${s.proven} of the ${before.totals.slipped} changes that slipped by.`);

  const testsDir = join(results, "tests");
  if (check) {
    const recorded = ProofSchema.parse(JSON.parse(await readFile(join(results, "proof.json"), "utf8")));
    if (JSON.stringify(recorded) !== JSON.stringify(ProofSchema.parse(proof))) throw new Error("The recorded proof was not reproduced. Compare it with a fresh run of npm run strengthen.");
    const names = (await readdir(testsDir, { recursive: true, withFileTypes: true })).filter((e) => e.isFile()).length;
    if (names !== files.size) throw new Error(`${names} test files are recorded, ${files.size} were built`);
    for (const [path, text] of files) if ((await readFile(join(testsDir, path), "utf8")) !== text) throw new Error(`${path} differs from the recorded test file`);
    console.log("Matches the recorded proof.");
    return;
  }
  await writeJson(join(results, "proof.json"), proof);
  await rm(testsDir, { recursive: true, force: true });
  for (const [path, text] of files) {
    await mkdir(dirname(join(testsDir, path)), { recursive: true });
    await writeFile(join(testsDir, path), text);
  }
});
