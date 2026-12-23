import { describe, expect, it } from "vitest";
import type { Measurement, Mutant } from "../mutants.ts";
import type { Proof, Proposal } from "../record.ts";
import { pickExamples, snippet } from "./examples.ts";

const SOURCE = "a\nb\nif (x >= 2) {\nc\nd\ne\n";
const mutant = (over: Partial<Mutant> = {}): Mutant => ({ id: "1", file: "src/a.ts", kind: "EqualityOperator", start: { line: 3, column: 5 }, end: { line: 3, column: 11 }, original: "x >= 2", replacement: "x > 2", covered: true, ...over });
const kept = (caught: string[], over: Partial<Proposal> = {}): Proposal => ({ file: "src/a.ts", round: 1, title: `t${caught.join("")}`, code: "it()", claimed: [], caught, verdict: "kept", detail: "", ...over });
const measured = (...slipped: Mutant[]): Measurement => ({ target: "shop", commit: "c", totals: { caught: 1, slipped: slipped.length, invalid: 0 }, files: {}, slipped });
const proof = (...proposals: Proposal[]): Proof => ({ target: "shop", commit: "c", model: "m", calls: 1, proposals, cannotCatch: [] });

describe("snippet", () => {
  it("shows both versions of the line with two lines around it", () => {
    expect(snippet(SOURCE, mutant())).toEqual({ before: ["a", "b"], real: "if (x >= 2) {", broken: "if (x > 2) {", after: ["c", "d"] });
  });
  it("skips changes over several lines", () => {
    expect(snippet(SOURCE, mutant({ end: { line: 4, column: 1 } }))).toBeNull();
    expect(snippet(SOURCE, mutant({ replacement: "x\n" }))).toBeNull();
  });
});

describe("pickExamples", () => {
  const sources = new Map([["src/a.ts", SOURCE], ["src/b.ts", SOURCE]]);
  it("REQ-SITE-003: prefers a wrong decision over text, one per file", () => {
    const text = mutant({ id: "2", kind: "StringLiteral" });
    const other = mutant({ id: "3", file: "src/b.ts" });
    const picked = pickExamples(measured(text, mutant(), other), proof(kept(["2"]), kept(["1"]), kept(["3"], { code: "it('longer')" })), sources, 3);
    expect(picked.map((e) => e.testTitle)).toEqual(["t1", "t3"]);
  });
  it("REQ-SITE-003: shows only kept tests, up to the limit", () => {
    const m = measured(mutant(), mutant({ id: "3", file: "src/b.ts" }));
    expect(pickExamples(m, proof(kept(["1"], { verdict: "refused" })), sources, 3)).toEqual([]);
    expect(pickExamples(m, proof(kept(["1"]), kept(["3"])), sources, 1)).toHaveLength(1);
  });
});
