import { describe, expect, it } from "vitest";
import type { Measurement, Mutant } from "./mutants.ts";
import { checkAfter, summarize, type Proof, type Proposal } from "./record.ts";

const commit = "a".repeat(40);
const slip = (id: string): Mutant => ({ id, file: "src/a.ts", kind: "StringLiteral", start: { line: 1, column: 1 }, end: { line: 1, column: 2 }, original: "a", replacement: "b", covered: true });
const measured = (caught: number, ...ids: string[]): Measurement => ({ target: "shop", commit, totals: { caught, slipped: ids.length, invalid: 0 }, files: {}, slipped: ids.map(slip) });
const proposal = (over: Partial<Proposal>): Proposal => ({ file: "src/a.ts", round: 1, title: "t", code: "", claimed: [], caught: [], verdict: "kept", detail: "", ...over });
const proof = (...proposals: Proposal[]): Proof => ({ target: "shop", commit, model: "m", calls: 1, proposals, cannotCatch: [{ id: "4", file: "src/a.ts", reason: "same", disproved: true }, { id: "5", file: "src/a.ts", reason: "same", disproved: false }] });

describe("summarize", () => {
  it("REQ-PROVE-007: counts proven changes once and compares claims with proof", () => {
    const s = summarize(proof(proposal({ claimed: ["1", "2"], caught: ["1", "3"] }), proposal({ claimed: ["1"], caught: ["1"] }), proposal({ claimed: ["2"], verdict: "catches nothing" })));
    expect(s).toMatchObject({ proposed: 3, proven: 2, claimed: 2, claimedAndProven: 1, cannotCatch: 2, disproved: 1 });
    expect(s.verdicts).toMatchObject({ kept: 2, "catches nothing": 1, refused: 0 });
  });
});

describe("checkAfter", () => {
  it("REQ-AFTER-002: accepts a result where proven changes are caught", () => {
    expect(checkAfter(measured(8, "1", "2"), proof(proposal({ caught: ["1"] })), measured(9, "2"))).toEqual([]);
  });
  it("REQ-AFTER-002: reports a proven change that still slips by, a new slip and a changed total", () => {
    const problems = checkAfter(measured(8, "1"), proof(proposal({ caught: ["1"] })), measured(9, "1", "7"));
    expect(problems).toHaveLength(3);
  });
});
