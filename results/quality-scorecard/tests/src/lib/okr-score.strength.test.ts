// Written by Claude for changes that no other test caught. Each test passed on this code and
// failed on a broken copy of it: https://github.com/KhushKelowna/test-strength-checker
import { describe, expect, it } from "vitest";
import { scoreOkrs, statusOf } from "./okr-score.ts";
import { type Okrs } from "./okrs.ts";
import { type MetricValue } from "./metrics.ts";

describe("okr-score.ts: changes that used to slip by", () => {
  const gapOkrs = (quarter: string): Okrs => ({
    quarter,
    objectives: [
      {
        id: "O1",
        title: "Trust our test signal",
        keyResults: [
          { id: "KR1.1", title: "Flaky rate under 5%", metric: "flaky-rate", kind: "hold", direction: "atMost", target: 0.05 },
          { id: "KR1.2", title: "Automate 80 of 130", metric: "automation-coverage", kind: "move", baseline: 0.3, target: 0.6 },
        ],
      },
    ],
  });
  const reading = (id: string, value: number | null, note?: string): MetricValue => ({ id, value, n: 1, lowSample: false, ...(note ? { note } : {}) });

  it("REQ-OKR-005: a move exactly 0.25 behind the share of the quarter passed is still at risk", () => {
    expect(statusOf("move", 0.25, 0.5)).toBe("at risk");
  });

  it("rejects OKRs whose quarter is not a quarter, naming the bad value", () => {
    expect(() => scoreOkrs({ okrs: gapOkrs("2027-Q5"), metricsByWeek: {}, week: "2027-W04", now: new Date("2027-02-15T00:00:00Z") })).toThrow('"2027-Q5" is not a quarter');
  });

  it("REQ-OKR-003: a week starting on the first day of the quarter counts towards a hold", () => {
    const report = scoreOkrs({
      okrs: gapOkrs("2024-Q1"),
      metricsByWeek: {
        "2024-W01": { "flaky-rate": reading("flaky-rate", 0.01) },
        "2024-W02": { "flaky-rate": reading("flaky-rate", 0.5) },
      },
      week: "2024-W02",
      now: new Date("2024-02-15T00:00:00Z"),
    });
    expect(report.objectives[0]?.keyResults[0]?.held).toEqual({ weeks: 1, of: 2 });
  });

  it("REQ-OKR-003: a week starting on the first day of the next quarter does not count towards a hold", () => {
    const report = scoreOkrs({
      okrs: gapOkrs("2024-Q1"),
      metricsByWeek: {
        "2024-W13": { "flaky-rate": reading("flaky-rate", 0.01) },
        "2024-W14": { "flaky-rate": reading("flaky-rate", 0.5) },
      },
      week: "2024-W14",
      now: new Date("2024-04-02T00:00:00Z"),
    });
    expect(report.objectives[0]?.keyResults[0]?.held).toEqual({ weeks: 1, of: 1 });
  });

  it("REQ-OKR-004: metrics missing from the week's snapshot are explained on each key result", () => {
    const report = scoreOkrs({
      okrs: gapOkrs("2027-Q1"),
      metricsByWeek: { "2027-W04": {} },
      week: "2027-W04",
      now: new Date("2027-02-15T00:00:00Z"),
    });
    const [hold, move] = report.objectives[0]?.keyResults ?? [];
    expect(hold).toMatchObject({ current: null, score: null, note: "no week in the quarter has a value yet" });
    expect(move).toMatchObject({ current: null, score: null, note: "no value this week" });
  });

  it("REQ-OKR-004: a week with no snapshot gives an objective no score", () => {
    const report = scoreOkrs({
      okrs: gapOkrs("2027-Q1"),
      metricsByWeek: {},
      week: "2027-W04",
      now: new Date("2027-02-15T00:00:00Z"),
    });
    expect(report.objectives[0]?.score).toBeNull();
  });

  it("REQ-OKR-004: an objective with two scored key results takes their mean", () => {
    const report = scoreOkrs({
      okrs: gapOkrs("2027-Q1"),
      metricsByWeek: { "2027-W04": { "flaky-rate": reading("flaky-rate", 0.01), "automation-coverage": reading("automation-coverage", 0.3) } },
      week: "2027-W04",
      now: new Date("2027-02-15T00:00:00Z"),
    });
    expect(report.objectives[0]?.score).toBe(0.5);
  });

  it("key results that have values carry no explanatory note", () => {
    const report = scoreOkrs({
      okrs: gapOkrs("2027-Q1"),
      metricsByWeek: { "2027-W04": { "flaky-rate": reading("flaky-rate", 0.01), "automation-coverage": reading("automation-coverage", 0.45) } },
      week: "2027-W04",
      now: new Date("2027-02-15T00:00:00Z"),
    });
    const [hold, move] = report.objectives[0]?.keyResults ?? [];
    expect(hold?.note).toBeUndefined();
    expect(move?.note).toBeUndefined();
  });
});
