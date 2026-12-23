// Written by Claude for changes that no other test caught. Each test passed on this code and
// failed on a broken copy of it: https://github.com/KhushKelowna/test-strength-checker
import { describe, expect, it } from "vitest";
import { trimMessage, requireResults } from "./types";

describe("types.ts: changes that used to slip by", () => {
  it("gives no failure message when the message is null", () => {
    expect(trimMessage(null)).toBeNull();
  });

  it("gives no failure message when the message is undefined", () => {
    expect(trimMessage(undefined)).toBeNull();
  });

  it("gives no failure message when the message is only whitespace", () => {
    expect(trimMessage("  \n\t ")).toBeNull();
  });

  it("rejects an empty report with an error named ReportParseError", () => {
    expect(() => requireResults([])).toThrow(
      expect.objectContaining({ name: "ReportParseError" }),
    );
  });
});
