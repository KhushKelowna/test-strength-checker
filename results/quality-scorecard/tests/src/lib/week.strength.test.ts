// Written by Claude for changes that no other test caught. Each test passed on this code and
// failed on a broken copy of it: https://github.com/KhushKelowna/test-strength-checker
import { describe, expect, it } from "vitest";
import { parseQuarter, parseWeek, quarterElapsed } from "./week.ts";

describe("week.ts: changes that used to slip by", () => {
  it("refuses to measure elapsed time for a quarter that does not exist, and says why", () => {
    expect(() => quarterElapsed("2027-Q5", new Date("2027-02-15T00:00:00Z"))).toThrow('"2027-Q5" is not a quarter (YYYY-Qn)');
  });

  it("rejects week text with extra characters after it", () => {
    expect(parseWeek("2026-W511")).toBeNull();
  });

  it("rejects week text with extra characters before it", () => {
    expect(parseWeek("12026-W51")).toBeNull();
  });

  it("rejects quarter text with extra characters before it", () => {
    expect(parseQuarter("12027-Q1")).toBeNull();
  });

  it("rejects quarter text with extra characters after it", () => {
    expect(parseQuarter("2027-Q12")).toBeNull();
  });
});
