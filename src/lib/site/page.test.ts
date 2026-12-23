import { describe, expect, it } from "vitest";
import type { Measurement, Mutant } from "../mutants.ts";
import type { Target } from "../targets.ts";
import { addCounts, esc, renderPage, type TargetResult } from "./page.ts";

const commit = "a".repeat(40);
const target: Target = { name: "shop", repo: "https://github.com/acme/shop", commit, about: "", mutate: ["src/a.ts"], importExtension: "", excluded: [{ path: "src/demo.ts", why: "Sample data <only>" }] };
const slip = (id: string): Mutant => ({ id, file: "src/lib/a.ts", kind: "EqualityOperator", start: { line: 3, column: 1 }, end: { line: 3, column: 2 }, original: "a < b", replacement: "a <= b", covered: true });
const measured = (caught: number, ...ids: string[]): Measurement => {
  const totals = { caught, slipped: ids.length, invalid: 0 };
  return { target: "shop", commit, totals, files: { "src/lib/a.ts": totals }, slipped: ids.map(slip) };
};
const result: TargetResult = {
  target,
  before: measured(6, "1", "2", "3", "4"),
  after: measured(8, "3", "4"),
  proof: {
    target: "shop", commit, model: "m", calls: 1,
    proposals: [{ file: "src/lib/a.ts", round: 1, title: "t", code: "it()", claimed: ["1"], caught: ["1", "2"], verdict: "kept", detail: "" }],
    cannotCatch: [{ id: "3", file: "src/lib/a.ts", reason: "Same & equal", disproved: false }],
  },
};
const html = renderPage([result], [{ target: "shop", file: "src/lib/a.ts", line: 3, before: [], real: "a < b", broken: "a <= b", after: [], testTitle: "t", testCode: "it('<b>')" }]);

describe("renderPage", () => {
  it("REQ-SITE-001: leads with the score before and after", () => {
    expect(html).toMatch(/data-testid="score-before">60%</);
    expect(html).toMatch(/data-testid="score-after">80%</);
  });
  it("REQ-SITE-002: shows what was left out and why", () => {
    expect(html).toContain("Sample data &lt;only&gt;");
  });
  it("REQ-SITE-003: shows the real line, the broken line and the test, escaped", () => {
    expect(html).toContain("- a &lt; b</span>");
    expect(html).toContain("+ a &lt;= b</span>");
    expect(html).toContain("it('&lt;b&gt;')");
    expect(html).toContain(`https://github.com/acme/shop/blob/${commit}/src/lib/a.ts#L3`);
  });
  it("REQ-SITE-004: lists the claims and says they still count", () => {
    expect(html).toContain("Same &amp; equal");
    expect(html).toContain("still count against the score");
  });
});

describe("helpers", () => {
  it("escapes HTML", () => expect(esc(`<a b="c">&`)).toBe("&lt;a b=&quot;c&quot;&gt;&amp;"));
  it("adds counts", () => expect(addCounts([{ caught: 1, slipped: 2, invalid: 3 }, { caught: 1, slipped: 1, invalid: 1 }])).toEqual({ caught: 2, slipped: 3, invalid: 4 }));
});
