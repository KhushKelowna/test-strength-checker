// Written by Claude for changes that no other test caught. Each test passed on this code and
// failed on a broken copy of it: https://github.com/KhushKelowna/test-strength-checker
import { describe, expect, it } from "vitest";
import { flippedCommits, formatTestDetail, selectTests } from "./format.js";
import { historyEntry, projectTest, testDetail } from "../test/fixtures.js";

describe("format.ts: changes that used to slip by", () => {
  it("reports no tests as left out when unscored tests are included", () => {
    const result = selectTests([projectTest({ score: null, label: null })], { limit: 10, includeUnscored: true });
    expect(result.unscoredLeftOut).toBe(0);
  });

  it("REQ-TOOL-005: does not treat a pass and a skip on one commit as a flip", () => {
    const history = [
      historyEntry({ commitSha: "x1", status: "passed" }),
      historyEntry({ commitSha: "x1", status: "skipped" }),
    ];
    expect(flippedCommits(history)).toEqual([]);
  });

  it("REQ-TOOL-005: counts passes and failures separately for a commit", () => {
    const history = [
      historyEntry({ commitSha: "x1", status: "passed" }),
      historyEntry({ commitSha: "x1", status: "passed" }),
      historyEntry({ commitSha: "x1", status: "failed" }),
    ];
    expect(flippedCommits(history)).toMatchObject([{ passed: 2, failed: 1 }]);
  });

  it("REQ-TOOL-005: keeps the first listed branch when two runs of a commit started at the same time", () => {
    const history = [
      historyEntry({ commitSha: "x1", status: "passed", branch: "main", startedAt: "2026-12-10T10:00:00.000Z" }),
      historyEntry({ commitSha: "x1", status: "failed", branch: "release", startedAt: "2026-12-10T10:00:00.000Z" }),
    ];
    expect(flippedCommits(history)).toMatchObject([{ branch: "main" }]);
  });

  it("leaves out the run link when the latest failure has none", () => {
    const detail = testDetail({ latestFailure: { ...testDetail().latestFailure!, runUrl: null } });
    expect(formatTestDetail(detail)).not.toContain("Run:");
  });

  it("says there is no message when the latest failure has none", () => {
    const detail = testDetail({ latestFailure: { ...testDetail().latestFailure!, message: null } });
    expect(formatTestDetail(detail)).toContain("Latest failure 2026-12-12 on ccccccc: (no message)");
  });
});
