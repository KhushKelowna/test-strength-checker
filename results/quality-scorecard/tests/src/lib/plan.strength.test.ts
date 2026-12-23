// Written by Claude for changes that no other test caught. Each test passed on this code and
// failed on a broken copy of it: https://github.com/KhushKelowna/test-strength-checker
import { describe, expect, it } from "vitest";
import { planWeeks } from "./plan.ts";

describe("plan.ts: changes that used to slip by", () => {
  const planBase = { firstWeek: "2026-W51", now: new Date("2027-01-06T12:00:00Z"), backfill: false, force: false };

  it("REQ-SNAP-004: does not collect a requested week before the first week or after the current one", () => {
    expect(planWeeks({ ...planBase, week: "2026-W50", existing: {} }).weeks).toEqual([]);
    expect(planWeeks({ ...planBase, week: "2027-W02", existing: {} }).weeks).toEqual([]);
  });

  it("REQ-SNAP-005: --force alone rewrites only the current week, not earlier ones", () => {
    const existing = { "2026-W52": { partial: false } };
    expect(planWeeks({ ...planBase, force: true, existing }).weeks).toEqual(["2027-W01"]);
  });

  it("REQ-SNAP-005: --backfill passes over final snapshots without reporting them as skipped", () => {
    const existing = { "2026-W52": { partial: false } };
    expect(planWeeks({ ...planBase, backfill: true, existing }).skipped).toEqual([]);
  });

  it("REQ-SNAP-004: collects a requested finished week that has no snapshot, without --backfill", () => {
    expect(planWeeks({ ...planBase, week: "2026-W52", existing: {} }).weeks).toEqual(["2026-W52"]);
  });
});
