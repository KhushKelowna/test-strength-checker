// Written by Claude for changes that no other test caught. Each test passed on this code and
// failed on a broken copy of it: https://github.com/KhushKelowna/test-strength-checker
import { describe, expect, it } from "vitest";
import { parsePlaywright } from "./playwright";
import { ReportParseError } from "./types";

describe("playwright.ts: changes that used to slip by", () => {
  const reportWith = (result: object): string =>
    JSON.stringify({
      suites: [{ title: "a.spec.ts", specs: [{ title: "works", tests: [{ results: [result] }] }] }],
    });

  it("rejects an unknown result status and names it", () => {
    expect(() => parsePlaywright(reportWith({ status: "exploded" }))).toThrow('Unknown Playwright result status "exploded".');
  });

  it("reports a null duration when the result has none", () => {
    expect(parsePlaywright(reportWith({ status: "passed" }))[0].durationMs).toBeNull();
  });

  it("gives no failure message to a passed result that carries an error", () => {
    const json = reportWith({ status: "passed", error: { message: "leftover warning" } });
    expect(parsePlaywright(json)[0].failureMessage).toBeNull();
  });

  it("rejects an error message that is not text", () => {
    const json = reportWith({ status: "passed", error: { message: 42 } });
    expect(() => parsePlaywright(json)).toThrow(ReportParseError);
  });

  it("reads tests from a suite that only contains nested suites", () => {
    const spec = { title: "works", tests: [{ results: [{ status: "passed" }] }] };
    const json = JSON.stringify({ suites: [{ title: "a.spec.ts", suites: [{ title: "group", specs: [spec] }] }] });
    expect(parsePlaywright(json).map((r) => r.suite)).toEqual(["a.spec.ts › group"]);
  });

  it("gives no failure message when a failed result has an empty errors list", () => {
    const json = reportWith({ status: "failed", errors: [] });
    expect(parsePlaywright(json)[0].failureMessage).toBeNull();
  });

  it("says the input is invalid JSON when it cannot be parsed", () => {
    expect(() => parsePlaywright("{not json")).toThrow("Invalid JSON.");
  });

  it("counts an interrupted result as failed", () => {
    expect(parsePlaywright(reportWith({ status: "interrupted" }))[0].status).toBe("failed");
  });
});
