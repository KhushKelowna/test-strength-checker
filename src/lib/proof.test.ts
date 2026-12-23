import { describe, expect, it } from "vitest";
import { judge, readRun, type TestRun } from "./proof.ts";

const run = (passed: string[], failed: string[] = [], loadError: string | null = null): TestRun => ({ passed: new Set(passed), failed: new Map(failed.map((t) => [t, "expected 1 to be 2"])), loadError });
const verdicts = (judged: ReturnType<typeof judge>) => Object.fromEntries(judged.map((j) => [j.title, j.verdict]));

describe("readRun", () => {
  it("splits passed and failed tests and keeps the first line of a failure", () => {
    const data = { testResults: [{ assertionResults: [{ title: "a", status: "passed" }, { title: "b", status: "failed", failureMessages: ["Error: no\n at x"] }] }] };
    const result = readRun(data);
    expect([...result.passed]).toEqual(["a"]);
    expect([...result.failed]).toEqual([["b", "Error: no"]]);
    expect(result.loadError).toBeNull();
  });
  it("REQ-PROVE-004: reports a file that could not load", () => {
    expect(readRun({ testResults: [{ message: "Cannot find x\nstack", assertionResults: [] }] }).loadError).toBe("Cannot find x");
    expect(readRun({ testResults: [] }).loadError).toBe("no test file ran");
  });
});

describe("judge", () => {
  it("REQ-PROVE-003, 004: keeps a test that passes on the real code and fails on a broken copy", () => {
    expect(judge(["a"], [run(["a"])], new Map([["m1", run([], ["a"])]]))).toEqual([{ title: "a", verdict: "kept", detail: "", caught: ["m1"] }]);
  });
  it("REQ-PROVE-003: refuses a test that fails even once on the real code", () => {
    const [j] = judge(["a"], [run(["a"]), run([], ["a"]), run(["a"])], new Map([["m1", run([], ["a"])]]));
    expect(j).toMatchObject({ verdict: "fails on the real code", detail: "expected 1 to be 2", caught: [] });
  });
  it("REQ-PROVE-004: gives no credit for a broken copy that would not load or timed out", () => {
    expect(verdicts(judge(["a"], [run(["a"])], new Map([["m1", run([], [], "timed out")]])))).toEqual({ a: "catches nothing" });
  });
  it("REQ-PROVE-004: refuses a test that passes on every broken copy", () => {
    expect(verdicts(judge(["a"], [run(["a"])], new Map([["m1", run(["a"])]])))).toEqual({ a: "catches nothing" });
  });
  it("REQ-PROVE-005: keeps the smallest useful set, best test first", () => {
    const broken = new Map([
      ["m1", run([], ["small", "big"])],
      ["m2", run(["small"], ["big"])],
      ["m3", run(["small", "big"], ["other"])],
    ]);
    const judged = judge(["small", "big", "other"], [run(["small", "big", "other"])], broken);
    expect(verdicts(judged)).toEqual({ small: "adds nothing new", big: "kept", other: "kept" });
  });
  it("needs a run on the real code", () => {
    expect(() => judge(["a"], [], new Map())).toThrow(/real code/);
  });
});
