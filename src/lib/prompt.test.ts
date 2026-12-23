import { describe, expect, it } from "vitest";
import type { Mutant } from "./mutants.ts";
import { buildPrompt, describeChange } from "./prompt.ts";

const mutant: Mutant = { id: "abc", file: "src/a.ts", kind: "EqualityOperator", start: { line: 2, column: 8 }, end: { line: 2, column: 14 }, original: "a >= 2", replacement: "a > 2", covered: true };

describe("describeChange", () => {
  it("REQ-ASK-001: gives the ID, place, and both versions", () => {
    const text = describeChange(mutant);
    for (const part of ['id="abc"', "line 2, column 8", "replace: a >= 2", "with: a > 2", 'importance="high"']) expect(text).toContain(part);
  });
  it("says when code was removed or never ran", () => {
    const text = describeChange({ ...mutant, replacement: "", covered: false });
    expect(text).toContain("(nothing)");
    expect(text).toContain("no test runs this code");
  });
});

describe("buildPrompt", () => {
  const input = { file: "src/a.ts", source: "one\ntwo", tests: null, changes: [mutant], feedback: [] };
  it("REQ-ASK-001: numbers the source lines and says when there are no tests", () => {
    const text = buildPrompt(input);
    expect(text).toContain("   2  two");
    expect(text).toContain("no unit tests");
    expect(text).not.toContain("earlier attempts");
  });
  it("REQ-ASK-002: tells Claude what was wrong with earlier attempts", () => {
    const text = buildPrompt({ ...input, tests: "it()", feedback: [{ title: "t", code: "it('t')", problem: "catches nothing: passed" }] });
    expect(text).toContain("<current-tests>\nit()");
    expect(text).toContain("problem: catches nothing: passed");
  });
});
