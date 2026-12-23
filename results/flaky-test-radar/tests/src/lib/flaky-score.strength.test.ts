// Written by Claude for changes that no other test caught. Each test passed on this code and
// failed on a broken copy of it: https://github.com/KhushKelowna/test-strength-checker
import { describe, expect, it } from "vitest";
import { computeFlakyScore, type ScoreResult } from "./flaky-score";

describe("flaky-score.ts: changes that used to slip by", () => {
  const BOUNDARY_NOW = new Date("2026-12-17T12:00:00Z");
  const runAgedDays = (commitSha: string, status: ScoreResult["status"], days: number): ScoreResult => ({
    commitSha,
    status,
    startedAt: new Date(BOUNDARY_NOW.getTime() - days * 24 * 60 * 60 * 1000),
  });

  it("REQ-SCORE-011: counts a run that started exactly now", () => {
    const results = [runAgedDays("a", "passed", 0), runAgedDays("a", "failed", 0)];
    expect(computeFlakyScore(results, BOUNDARY_NOW)).toMatchObject({ countedResults: 2, flippedCommits: 1 });
  });

  it("REQ-SCORE-006: weighs a commit last run exactly 7 days ago twice", () => {
    const results = [
      runAgedDays("a", "passed", 7), runAgedDays("a", "failed", 7),
      runAgedDays("b", "passed", 20), runAgedDays("b", "passed", 20),
      runAgedDays("c", "passed", 20), runAgedDays("c", "passed", 20),
    ];
    expect(computeFlakyScore(results, BOUNDARY_NOW).score).toBe(0.5);
  });
});
