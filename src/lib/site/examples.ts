/** Picks the breaking changes shown as examples on the report page (REQ-SITE-003). */
import { applyMutant, rankOf, type Measurement, type Mutant } from "../mutants.ts";
import type { Proof } from "../record.ts";

export interface Example {
  target: string;
  file: string;
  line: number;
  /** Lines around the change, with the changed line in both versions. */
  before: string[];
  real: string;
  broken: string;
  after: string[];
  testTitle: string;
  testCode: string;
}

const CONTEXT = 2;

/** The changed line with a little context. Null when the change spans or creates several lines. */
export function snippet(source: string, mutant: Mutant): Pick<Example, "before" | "real" | "broken" | "after"> | null {
  if (mutant.start.line !== mutant.end.line || mutant.replacement.includes("\n")) return null;
  const lines = source.split("\n");
  const i = mutant.start.line - 1;
  const broken = applyMutant(source, mutant).split("\n")[i];
  const real = lines[i];
  if (real === undefined || broken === undefined) return null;
  const context = (part: string[]) => part.filter((line) => line.trim() !== "");
  return { before: context(lines.slice(Math.max(0, i - CONTEXT), i)), real, broken, after: context(lines.slice(i + 1, i + 1 + CONTEXT)) };
}

/** Which change shows best what a test is for: a wrong decision in tested code, with a short new test. */
function candidates(before: Measurement, proof: Proof): { mutant: Mutant; test: { title: string; code: string } }[] {
  const byId = new Map(before.slipped.map((m) => [m.id, m]));
  return proof.proposals
    .filter((p) => p.verdict === "kept")
    .flatMap((p) => p.caught.map((id) => ({ mutant: byId.get(id), test: { title: p.title, code: p.code } })))
    .filter((c): c is { mutant: Mutant; test: { title: string; code: string } } => c.mutant !== undefined && c.mutant.covered)
    .sort(
      (a, b) =>
        rankOf(a.mutant.kind) - rankOf(b.mutant.kind) ||
        // "true" and "false" replacements are real, but an altered comparison is easier to read.
        Number(/^(true|false)$/.test(a.mutant.replacement)) - Number(/^(true|false)$/.test(b.mutant.replacement)) ||
        a.test.code.length - b.test.code.length ||
        (a.mutant.id < b.mutant.id ? -1 : 1),
    );
}

/** At most one example per source file and `perTarget` per repo. */
export function pickExamples(before: Measurement, proof: Proof, sources: ReadonlyMap<string, string>, perTarget: number): Example[] {
  const out: Example[] = [];
  const usedFiles = new Set<string>();
  for (const { mutant, test } of candidates(before, proof)) {
    if (out.length === perTarget) break;
    if (usedFiles.has(mutant.file)) continue;
    const source = sources.get(mutant.file);
    const code = source === undefined ? null : snippet(source, mutant);
    if (!code) continue;
    usedFiles.add(mutant.file);
    out.push({ target: before.target, file: mutant.file, line: mutant.start.line, ...code, testTitle: test.title, testCode: test.code });
  }
  return out;
}
