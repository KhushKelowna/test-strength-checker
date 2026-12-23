import { describe, expect, it } from "vitest";
import { applyMutant, differences, formatScore, hasDropped, mutantId, rank, rankOf, readReport, score, textAt, type Measurement, type Mutant } from "./mutants.ts";

const SOURCE = "const a = 1;\nreturn a >= 2 ? 'x' : 'y';\n";
const at = (line: number, from: number, to: number) => ({ start: { line, column: from }, end: { line, column: to } });
const raw = (status: string, over = {}) => ({ id: "9", mutatorName: "EqualityOperator", replacement: "a > 2", status, location: at(2, 8, 14), ...over });
const target = { name: "shop", commit: "a".repeat(40) };
const report = (...mutants: object[]) => readReport({ files: { "src/a.ts": { source: SOURCE, mutants } } }, target);

function mutant(over: Partial<Mutant> = {}): Mutant {
  const base = { file: "src/a.ts", kind: "EqualityOperator", ...at(2, 8, 14), original: "a >= 2", replacement: "a > 2", covered: true, ...over };
  return { id: mutantId(base), ...base };
}

describe("readReport", () => {
  it("REQ-MEAS-002: counts hangs as caught, untested code as slipped, and leaves broken code out", () => {
    const m = report(raw("Killed"), raw("Timeout"), raw("Survived"), raw("NoCoverage"), raw("CompileError"), raw("RuntimeError"));
    expect(m.totals).toEqual({ caught: 2, slipped: 2, invalid: 2 });
    expect(m.files["src/a.ts"]).toEqual(m.totals);
  });
  it("REQ-MEAS-005: records each slipped change with the code it replaced", () => {
    expect(report(raw("Survived")).slipped).toEqual([mutant()]);
    expect(report(raw("NoCoverage")).slipped[0]?.covered).toBe(false);
  });
  it("refuses an unfinished report", () => {
    expect(() => report(raw("Pending"))).toThrow(/did not finish/);
  });
});

describe("mutantId", () => {
  it("REQ-MEAS-003: is stable and changes with the change", () => {
    expect(mutant().id).toBe(mutant().id);
    expect(mutant({ replacement: "a < 2" }).id).not.toBe(mutant().id);
    expect(mutant({ file: "src/b.ts" }).id).not.toBe(mutant().id);
  });
});

describe("applyMutant", () => {
  it("makes exactly the one change", () => {
    expect(applyMutant(SOURCE, mutant())).toBe("const a = 1;\nreturn a > 2 ? 'x' : 'y';\n");
  });
  it("handles a change across lines", () => {
    const span = { start: { line: 1, column: 11 }, end: { line: 2, column: 7 } };
    expect(textAt(SOURCE, span.start, span.end)).toBe("1;\nreturn");
  });
  it("refuses when the source has moved", () => {
    expect(() => applyMutant(`\n${SOURCE}`, mutant())).toThrow(/does not match the source/);
  });
});

describe("score", () => {
  it("REQ-MEAS-002: is caught over caught plus slipped", () => {
    expect(score({ caught: 3, slipped: 1 })).toBe(0.75);
  });
  it("REQ-MEAS-004: is null with nothing to measure", () => {
    expect(score({ caught: 0, slipped: 0 })).toBeNull();
    expect(formatScore(null)).toBe("nothing to measure");
  });
  it("REQ-MEAS-007: rounds down but not because of floating point", () => {
    expect(formatScore(0.999)).toBe("99%");
    expect(formatScore(1)).toBe("100%");
    expect(formatScore(0.29)).toBe("29%");
  });
});

describe("rank", () => {
  it("REQ-RANK-001: puts decisions before removed code before text", () => {
    expect([rankOf("EqualityOperator"), rankOf("BlockStatement"), rankOf("StringLiteral")]).toEqual([1, 2, 3]);
    const kinds = rank([mutant({ kind: "StringLiteral" }), mutant({ kind: "BlockStatement" }), mutant()]).map((m) => m.kind);
    expect(kinds).toEqual(["EqualityOperator", "BlockStatement", "StringLiteral"]);
  });
  it("REQ-RANK-002: orders by file, line and column within a rank, without changing the input", () => {
    const input = [mutant({ file: "src/b.ts" }), mutant({ ...at(2, 9, 14) }), mutant(), mutant({ ...at(1, 1, 2) })];
    const copy = [...input];
    expect(rank(input).map((m) => `${m.file}:${m.start.line}:${m.start.column}`)).toEqual(["src/a.ts:1:1", "src/a.ts:2:8", "src/a.ts:2:9", "src/b.ts:2:8"]);
    expect(input).toEqual(copy);
  });
});

describe("differences", () => {
  it("REQ-MEAS-006: is empty for the same result", () => {
    expect(differences(report(raw("Survived")), report(raw("Survived")))).toEqual([]);
  });
  it("REQ-MEAS-006: names what changed in both directions", () => {
    const slipped = report(raw("Survived"));
    const caught = report(raw("Killed"));
    expect(differences(slipped, caught)).toEqual(["caught: recorded 0, measured 1", "slipped: recorded 1, measured 0", expect.stringContaining("Now caught:")]);
    expect(differences(caught, slipped)).toContainEqual(expect.stringContaining("Now slips by:"));
  });
});

describe("hasDropped", () => {
  const at = (caught: number, slipped: number): Measurement => ({ target: "shop", commit: "c", totals: { caught, slipped, invalid: 0 }, files: {}, slipped: [] });
  it("REQ-CI-004: allows a fall of exactly 2 points, not more", () => {
    expect(hasDropped(at(90, 10), at(88, 12))).toBe(false);
    expect(hasDropped(at(900, 100), at(879, 121))).toBe(true);
    expect(hasDropped(at(90, 10), at(95, 5))).toBe(false);
  });
  it("REQ-CI-004: treats nothing left to measure as a fall", () => {
    expect(hasDropped(at(90, 10), at(0, 0))).toBe(true);
    expect(hasDropped(at(0, 0), at(0, 0))).toBe(false);
  });
});
