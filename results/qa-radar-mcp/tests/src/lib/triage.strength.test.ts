// Written by Claude for changes that no other test caught. Each test passed on this code and
// failed on a broken copy of it: https://github.com/KhushKelowna/test-strength-checker
import { describe, expect, it } from "vitest";
import { triagePrompt } from "./triage.js";

describe("triage.ts: changes that used to slip by", () => {
  it("REQ-CC-004: asks for the flaky test list with no branch argument when no branch is given", () => {
    expect(triagePrompt("demo-shop")).toContain('list_flaky_tests with project "demo-shop" and limit 5.');
  });

  it("REQ-CC-004: separates the introduction, the steps and the closing instruction with blank lines", () => {
    const parts = triagePrompt("demo-shop").split("\n\n");
    expect(parts).toHaveLength(3);
    expect(parts[0]).toBe("Triage the flakiest test in project demo-shop (all branches) on Flaky Test Radar.");
    expect(parts[2]).toMatch(/^Do not file anything\./);
  });
});
