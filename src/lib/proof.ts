/** Decides which proposed tests are proven to catch a breaking change (REQ-PROVE). */
import { z } from "zod";

const VitestReportSchema = z.object({
  testResults: z.array(
    z.object({
      message: z.string().optional(),
      assertionResults: z.array(z.object({ title: z.string(), status: z.string(), failureMessages: z.array(z.string()).nullish() })),
    }),
  ),
});

export interface TestRun {
  /** Set when the file could not be loaded, so no test ran. */
  loadError: string | null;
  passed: Set<string>;
  failed: Map<string, string>;
}

/** Reads Vitest's JSON report for the one file that ran. */
export function readRun(data: unknown): TestRun {
  const { testResults } = VitestReportSchema.parse(data);
  const run: TestRun = { loadError: null, passed: new Set(), failed: new Map() };
  for (const file of testResults) {
    for (const test of file.assertionResults) {
      if (test.status === "passed") run.passed.add(test.title);
      else if (test.status === "failed") run.failed.set(test.title, (test.failureMessages?.[0] ?? "").split("\n")[0]?.slice(0, 300) ?? "");
    }
    if (file.assertionResults.length === 0) run.loadError = (file.message ?? "").split("\n")[0]?.slice(0, 300) || "the file did not load";
  }
  if (testResults.length === 0) run.loadError = "no test file ran";
  return run;
}

export const VERDICTS = ["kept", "refused", "type error", "fails on the real code", "catches nothing", "adds nothing new"] as const;
export type Verdict = (typeof VERDICTS)[number];

export interface Judged {
  title: string;
  verdict: Verdict;
  detail: string;
  /** Changes this test failed on, whatever Claude claimed. */
  caught: string[];
}

/**
 * The verdict on each test, from the runs on the real code and on each broken copy.
 *
 * A test counts for a change only when it passed every time on the real code and failed on the
 * broken copy (REQ-PROVE-003, REQ-PROVE-004). Of the tests that count, the smallest useful set is
 * kept: the one catching most first, then only tests that catch something new (REQ-PROVE-005).
 */
export function judge(titles: readonly string[], realRuns: readonly TestRun[], brokenRuns: ReadonlyMap<string, TestRun>): Judged[] {
  if (realRuns.length === 0) throw new Error("A test must run on the real code before it can be judged");
  const results = new Map<string, Judged>();
  const candidates: { title: string; caught: string[] }[] = [];

  for (const title of titles) {
    const bad = realRuns.find((run) => !run.passed.has(title));
    if (bad) {
      const detail = bad.loadError ?? bad.failed.get(title) ?? "did not run";
      results.set(title, { title, verdict: "fails on the real code", detail, caught: [] });
      continue;
    }
    const caught = [...brokenRuns].filter(([, run]) => run.loadError === null && run.failed.has(title)).map(([id]) => id);
    if (caught.length === 0) results.set(title, { title, verdict: "catches nothing", detail: "passed on every broken copy", caught });
    else candidates.push({ title, caught });
  }

  const covered = new Set<string>();
  const left = [...candidates];
  while (left.length > 0) {
    const gain = (c: { caught: string[] }) => c.caught.filter((id) => !covered.has(id)).length;
    const best = left.reduce((a, b) => (gain(b) > gain(a) ? b : a));
    left.splice(left.indexOf(best), 1);
    const useful = gain(best) > 0;
    results.set(best.title, {
      ...best,
      verdict: useful ? "kept" : "adds nothing new",
      detail: useful ? "" : "other kept tests already catch the same changes",
    });
    for (const id of best.caught) covered.add(id);
  }
  return titles.map((title) => results.get(title)).filter((r): r is Judged => r !== undefined);
}
