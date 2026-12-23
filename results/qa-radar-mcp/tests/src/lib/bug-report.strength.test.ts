// Written by Claude for changes that no other test caught. Each test passed on this code and
// failed on a broken copy of it: https://github.com/KhushKelowna/test-strength-checker
import { describe, expect, it } from "vitest";
import { historyEntry, testDetail } from "../test/fixtures.js";
import { codeBlock, draftBugReport, formatMatches, formatDuplicateSection } from "./bug-report.js";
import { type Match } from "./similarity.js";

describe("bug-report.ts: changes that used to slip by", () => {
  const sampleMatch: Match = {
    bug: { id: "#12", title: "Discount total never appears", body: null, state: "open", url: "https://github.com/o/r/issues/12", source: "o/r" },
    score: 0.4567,
    verdict: "likely duplicate",
    sharedTerms: ["discount total", "timeout"],
  };
  const sampleFailure = testDetail().latestFailure;

  it("REQ-BUG-003: keeps text of exactly 1000 characters whole", () => {
    expect(codeBlock("x".repeat(1000))).toBe(`\`\`\`text\n${"x".repeat(1000)}\n\`\`\``);
  });

  it("REQ-BUG-001: lists exactly 5 flipped commits without saying there are more", () => {
    const history = Array.from({ length: 5 }, (_, i) => [
      historyEntry({ commitSha: `sha${i}`, status: "passed", startedAt: `2026-12-1${i}T10:00:00.000Z` }),
      historyEntry({ commitSha: `sha${i}`, status: "failed", startedAt: `2026-12-1${i}T11:00:00.000Z` }),
    ]).flat();
    const body = draftBugReport(testDetail({ history })).body;
    expect(body.match(/^- `sha/gm)).toHaveLength(5);
    expect(body).not.toContain("- and ");
  });

  it("REQ-BUG-001: suggests only the flaky-test label when the test has no suite", () => {
    expect(draftBugReport(testDetail({ suite: "" })).labels).toEqual(["flaky-test"]);
  });

  it("REQ-DUP-004: ends the line after the shared terms when the bug has no link", () => {
    const noLink: Match = { ...sampleMatch, bug: { ...sampleMatch.bug, url: null } };
    expect(formatMatches([noLink], 1, ["o/r"]).endsWith("Shared terms: discount total, timeout.")).toBe(true);
  });

  it("REQ-BUG-001: adds nothing after the commit when the failure has no CI run link", () => {
    const latestFailure = sampleFailure && { ...sampleFailure, runUrl: null };
    expect(draftBugReport(testDetail({ latestFailure })).body).toContain("2026-12-12 on `ccccccc`.\n\n```text");
  });

  it("REQ-BUG-001: says when the latest failure has no message", () => {
    const latestFailure = sampleFailure && { ...sampleFailure, message: null };
    expect(draftBugReport(testDetail({ latestFailure })).body).toContain("```text\n(no message)\n```");
  });

  it("REQ-BUG-002: separates the searched sources with commas in the duplicate section", () => {
    expect(formatDuplicateSection({ matches: [], searched: 3, sources: ["demo bugs", "o/r"] })).toContain(
      "Searched 3 bugs in demo bugs, o/r.",
    );
  });

  it("REQ-BUG-002: puts each possible duplicate on its own line", () => {
    const second: Match = { ...sampleMatch, bug: { ...sampleMatch.bug, id: "#13", title: "Checkout times out", url: null } };
    expect(formatDuplicateSection({ matches: [sampleMatch, second], searched: 16, sources: ["o/r"] })).toContain(
      "(open): 46% likely duplicate\n- #13 Checkout times out (open): 46% likely duplicate",
    );
  });
});
