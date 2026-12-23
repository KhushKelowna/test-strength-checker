// Written by Claude for changes that no other test caught. Each test passed on this code and
// failed on a broken copy of it: https://github.com/KhushKelowna/test-strength-checker
import { describe, expect, it } from "vitest";
import { computeMetrics, isFixTitle, type MetricValue, redPeriods } from "./metrics.ts";
import { type CiRunFact, type PullRequestFact, type RepoFacts, type Snapshot } from "./snapshot.ts";
import { snapshotFixture } from "../test/fixtures.ts";
import { METRICS } from "./catalog.ts";

describe("metrics.ts: changes that used to slip by", () => {
  function mkPr(number: number, mergedAt: string, title = "feat: x"): PullRequestFact {
    return { number, title, createdAt: mergedAt, mergedAt, firstCommitAt: mergedAt, mergeCommitSha: String(number).padStart(40, "0"), mergeCi: "success" };
  }
  function mkRun(id: number, conclusion: CiRunFact["conclusion"], startedAt: string, updatedAt = startedAt): CiRunFact {
    return { id, headSha: String(id).padStart(40, "0"), conclusion, startedAt, updatedAt };
  }
  function mkRepo(name: string, prs: PullRequestFact[] = [], runs: CiRunFact[] = []): RepoFacts {
    return {
      owner: "acme",
      name,
      role: "tooling",
      pullRequests: { collected: true, items: prs },
      ciRuns: { collected: true, workflow: "ci.yml", items: runs },
      escapedDefects: { tracked: false },
    };
  }
  function mkSnap(repos: RepoFacts[], extra: Partial<Snapshot> = {}): Snapshot {
    return { ...snapshotFixture(), week: "2026-W51", collectedAt: "2027-01-10T00:00:00Z", partial: false, repos, ...extra };
  }
  function calc(...snapshots: Snapshot[]): Record<string, MetricValue> {
    return computeMetrics({ week: "2026-W51", snapshots, assumptions: { manualMinutesPerCase: 6, upkeepMinutesPerChange: 60 }, appRepo: "app", automationRepo: "e2e" });
  }
  function defects(createdAt: string, closedAt: string | null): MetricValue | undefined {
    const app: RepoFacts = { ...mkRepo("app"), escapedDefects: { tracked: true, issues: [{ number: 1, createdAt, closedAt }] } };
    return calc(mkSnap([app]))["escaped-defects"];
  }
  function restore(runs: CiRunFact[]): MetricValue | undefined {
    return calc(mkSnap([mkRepo("app", [], runs)]))["time-to-restore-hours"];
  }

  it("REQ-QM-002: a defect opened as the week starts and closed as it ends counts as opened and still open", () => {
    const m = defects("2026-12-14T00:00:00Z", "2026-12-21T00:00:00Z");
    expect(m?.value).toBe(1);
    expect(m?.detail).toEqual({ stillOpen: 1 });
  });

  it("REQ-QM-002: an unclosed defect is still open, with no note when every repo tracks defects", () => {
    const m = defects("2026-12-16T00:00:00Z", null);
    expect(m?.detail).toEqual({ stillOpen: 1 });
    expect(m?.note).toBeUndefined();
  });

  it("REQ-QM-002: a defect opened as the next week begins is not counted", () => {
    const m = defects("2026-12-21T00:00:00Z", null);
    expect(m?.value).toBe(0);
    expect(m?.detail).toEqual({ stillOpen: 0 });
  });

  it("REQ-RPT-003: a lead time median over exactly three deployments is not a low sample", () => {
    const prs = [mkPr(1, "2026-12-15T01:00:00Z"), mkPr(2, "2026-12-15T02:00:00Z"), mkPr(3, "2026-12-15T03:00:00Z")];
    expect(calc(mkSnap([mkRepo("app", prs)]))["lead-time-hours"]?.lowSample).toBe(false);
  });

  it("REQ-RPT-003: a lead time median over two deployments is a low sample", () => {
    const prs = [mkPr(1, "2026-12-15T01:00:00Z"), mkPr(2, "2026-12-15T02:00:00Z")];
    expect(calc(mkSnap([mkRepo("app", prs)]))["lead-time-hours"]?.lowSample).toBe(true);
  });

  it("shows the radar's reason when the radar was not collected", () => {
    const m = calc(mkSnap([mkRepo("app")], { radar: { collected: false, reason: "radar down" } }));
    expect(m["flaky-rate"]?.note).toBe("radar down");
    expect(m["unscored-share"]?.note).toBe("radar down");
  });

  it("REQ-RPT-003: a flaky rate over exactly five scored tests is not a low sample", () => {
    const tests = ["1", "2", "3", "4", "5"].map((testId) => ({ project: "p", testId, score: 0, label: "Stable" as const }));
    const m = calc(mkSnap([mkRepo("app")], { radar: { collected: true, readAt: "2026-12-20T00:00:00Z", tests } }));
    expect(m["flaky-rate"]?.lowSample).toBe(false);
  });

  it("REQ-QM-006: an empty radar has no unscored share", () => {
    const m = calc(mkSnap([mkRepo("app")], { radar: { collected: true, readAt: "2026-12-20T00:00:00Z", tests: [] } }));
    expect(m["unscored-share"]?.value).toBeNull();
    expect(m["unscored-share"]?.note).toBe("the radar has no tests");
  });

  it("REQ-RPT-003: an unscored share over one test is a low sample", () => {
    const tests = [{ project: "p", testId: "1", score: null, label: null }];
    const m = calc(mkSnap([mkRepo("app")], { radar: { collected: true, readAt: "2026-12-20T00:00:00Z", tests } }));
    expect(m["unscored-share"]?.lowSample).toBe(true);
  });

  it("shows the automation reason when automation facts were not collected", () => {
    const m = calc(mkSnap([mkRepo("app"), mkRepo("e2e")], { automation: { collected: false, reason: "no checkout" } }));
    expect(m["automation-coverage"]?.note).toBe("no checkout");
  });

  it("REQ-QM-006: with no designed cases there is no automation coverage", () => {
    const m = calc(mkSnap([mkRepo("app")], { automation: { collected: true, commit: "abc", designed: [], automated: [] } }));
    expect(m["automation-coverage"]?.value).toBeNull();
    expect(m["automation-coverage"]?.note).toBe("no designed cases");
  });

  it("REQ-QM-003: P1 coverage looks only at P1 cases, and five cases are not a low sample", () => {
    const designed = [
      { id: "A", priority: "P1" as const },
      { id: "B", priority: "P1" as const },
      { id: "C", priority: "P2" as const },
      { id: "D", priority: "P2" as const },
      { id: "E", priority: "P3" as const },
    ];
    const m = calc(mkSnap([mkRepo("app")], { automation: { collected: true, commit: "abc", designed, automated: ["A", "B"] } }));
    expect(m["automation-coverage"]?.lowSample).toBe(false);
    expect(m["p1-automation-coverage"]?.value).toBe(1);
    expect(m["p1-automation-coverage"]?.n).toBe(2);
  });

  it("REQ-QM-006: a week with no deployments has no change failure rate", () => {
    const m = calc(mkSnap([mkRepo("app")]))["change-failure-rate"];
    expect(m?.value).toBeNull();
    expect(m?.note).toBe("no deployments this week");
  });

  it("REQ-DORA-003: the rate is reported once exactly 7 days have passed", () => {
    const s = mkSnap([mkRepo("app", [mkPr(1, "2026-12-15T10:00:00Z")])], { collectedAt: "2026-12-22T10:00:00Z" });
    expect(calc(s)["change-failure-rate"]?.value).toBe(0);
  });

  it("REQ-DORA-003: a later snapshot with uncollected pull requests does not stop the rate", () => {
    const first = mkSnap([mkRepo("app", [mkPr(1, "2026-12-15T10:00:00Z")])]);
    const later = mkSnap([{ ...mkRepo("app"), pullRequests: { collected: false, reason: "502" } }], { week: "2026-W52" });
    expect(calc(first, later)["change-failure-rate"]?.value).toBe(0);
  });

  it("REQ-DORA-003: the next deployment is the next by merge time, whatever order they are listed in", () => {
    const prs = [mkPr(1, "2026-12-15T10:00:00Z"), mkPr(3, "2026-12-17T10:00:00Z"), mkPr(2, "2026-12-16T10:00:00Z", "fix: y")];
    expect(calc(mkSnap([mkRepo("app", prs)]))["change-failure-rate"]?.detail).toEqual({ failed: 1 });
  });

  it("REQ-DORA-003: a fix exactly 7 days later counts as a failure, one an hour after that does not", () => {
    const first = mkSnap([mkRepo("app", [mkPr(1, "2026-12-15T10:00:00Z")]), mkRepo("e2e", [mkPr(2, "2026-12-15T10:00:00Z")])]);
    const later = mkSnap(
      [mkRepo("app", [mkPr(3, "2026-12-22T10:00:00Z", "fix: a")]), mkRepo("e2e", [mkPr(4, "2026-12-22T11:00:00Z", "fix: b")])],
      { week: "2026-W52" },
    );
    expect(calc(first, later)["change-failure-rate"]?.detail).toEqual({ failed: 1 });
  });

  it("REQ-RPT-003: a change failure rate over exactly five deployments is not a low sample", () => {
    const prs = [1, 2, 3, 4, 5].map((n) => mkPr(n, `2026-12-15T0${n}:00:00Z`));
    expect(calc(mkSnap([mkRepo("app", prs)]))["change-failure-rate"]?.lowSample).toBe(false);
  });

  it("REQ-DORA-004: a branch still red shows since when, even with no period ended", () => {
    expect(restore([mkRun(1, "failure", "2026-12-15T09:00:00Z")])).toEqual({
      id: "time-to-restore-hours",
      value: null,
      n: 0,
      lowSample: false,
      note: "no red period ended this week",
      detail: { "red since (app)": "2026-12-15T09:00:00Z" },
    });
  });

  it("REQ-DORA-004: a branch that turns green only as the week ends was still red for that week", () => {
    const m = restore([mkRun(1, "failure", "2026-12-20T20:00:00Z"), mkRun(2, "success", "2026-12-20T23:00:00Z", "2026-12-21T00:00:00Z")]);
    expect(m?.detail).toEqual({ "red since (app)": "2026-12-20T20:00:00Z" });
  });

  it("REQ-DORA-004: a red period that ended within the week is not shown as still red", () => {
    const m = restore([mkRun(1, "failure", "2026-12-15T09:00:00Z"), mkRun(2, "success", "2026-12-15T11:00:00Z")]);
    expect(m?.value).toBe(2);
    expect(m?.detail).toBeUndefined();
  });

  it("REQ-DORA-004: a branch that turns red as the next week begins is not shown for this week", () => {
    const m = restore([mkRun(1, "failure", "2026-12-21T00:00:00Z")]);
    expect(m?.value).toBeNull();
    expect(m?.detail).toBeUndefined();
  });

  it("REQ-RPT-003: a restore time median over exactly three red periods is not a low sample", () => {
    const m = restore([
      mkRun(1, "failure", "2026-12-15T01:00:00Z"),
      mkRun(2, "success", "2026-12-15T02:00:00Z"),
      mkRun(3, "failure", "2026-12-16T01:00:00Z"),
      mkRun(4, "success", "2026-12-16T03:00:00Z"),
      mkRun(5, "failure", "2026-12-17T01:00:00Z"),
      mkRun(6, "success", "2026-12-17T04:00:00Z"),
    ]);
    expect(m?.value).toBe(2);
    expect(m?.lowSample).toBe(false);
  });

  it("REQ-QM-005: no ROI is worked out when the app's pull requests were not collected", () => {
    const app: RepoFacts = { ...mkRepo("app"), pullRequests: { collected: false, reason: "502" } };
    const s = mkSnap([app, mkRepo("e2e", [mkPr(1, "2026-12-15T10:00:00Z")])], {
      automation: { collected: true, commit: "abc", designed: [], automated: ["A"] },
    });
    const m = calc(s);
    expect(m["hours-saved"]?.value).toBeNull();
    expect(m["hours-saved"]?.note).toBe("pull requests not collected for app");
  });

  it("REQ-QM-005: hours saved grow with each automated case and ROI is relative to hours spent", () => {
    const s = mkSnap(
      [
        mkRepo("app", [mkPr(1, "2026-12-15T01:00:00Z"), mkPr(2, "2026-12-15T02:00:00Z")]),
        mkRepo("e2e", [mkPr(3, "2026-12-15T03:00:00Z"), mkPr(4, "2026-12-15T04:00:00Z")]),
      ],
      { automation: { collected: true, commit: "abc", designed: [], automated: ["A", "B", "C"] } },
    );
    const m = calc(s);
    expect(m["hours-saved"]?.value).toBeCloseTo(0.6);
    expect(m["hours-saved"]?.lowSample).toBe(false);
    expect(m["test-roi"]?.value).toBeCloseTo(-0.7);
    expect(m["test-roi"]?.lowSample).toBe(false);
  });

  it("REQ-DORA-003: 'fix:' in the middle of a title does not make it a fix", () => {
    expect(isFixTitle("chore: rename prefix: option")).toBe(false);
  });
});

describe("metrics.ts: changes that used to slip by (second look)", () => {
  const gapRepo = (name: string, over: Partial<RepoFacts> = {}): RepoFacts => ({
    owner: "acme",
    name,
    role: "tooling",
    pullRequests: { collected: true, items: [] },
    ciRuns: { collected: true, workflow: "ci.yml", items: [] },
    escapedDefects: { tracked: false },
    ...over,
  });
  const gapSnap = (weekName: string, repos: RepoFacts[]): Snapshot => ({
    ...snapshotFixture(),
    week: weekName,
    collectedAt: "2026-12-21T00:00:00Z",
    partial: false,
    repos,
  });
  const gapCalc = (...snapshots: Snapshot[]) =>
    computeMetrics({ week: "2026-W51", snapshots, assumptions: { manualMinutesPerCase: 6, upkeepMinutesPerChange: 60 }, appRepo: "app", automationRepo: "e2e" });
  const gapRun = (id: number, conclusion: CiRunFact["conclusion"], at: string): CiRunFact => ({ id, headSha: "abc", conclusion, startedAt: at, updatedAt: at });

  it("REQ-DORA-004: a timed out run or a startup failure turns the branch red", () => {
    const at = "2026-12-15T09:00:00Z";
    expect(redPeriods([gapRun(1, "timed_out", at)])).toEqual([{ start: at, end: null }]);
    expect(redPeriods([gapRun(2, "startup_failure", at)])).toEqual([{ start: at, end: null }]);
  });

  it("REQ-DORA-004: a snapshot without CI runs does not disturb red periods from the other snapshots", () => {
    const current = gapSnap("2026-W51", [gapRepo("app", { ciRuns: { collected: true, workflow: "ci.yml", items: [gapRun(2, "success", "2026-12-15T12:00:00Z")] } })]);
    const gap = gapSnap("2026-W49", [gapRepo("app", { ciRuns: { collected: false, reason: "502" } })]);
    const earlier = gapSnap("2026-W50", [gapRepo("app", { ciRuns: { collected: true, workflow: "ci.yml", items: [gapRun(1, "failure", "2026-12-10T12:00:00Z")] } })]);
    expect(gapCalc(current, gap, earlier)["time-to-restore-hours"]?.value).toBe(120);
  });

  it("REQ-DORA-006: every repo with uncollected facts is named in the notes, separated by commas", () => {
    const lost: Partial<RepoFacts> = { pullRequests: { collected: false, reason: "502" }, ciRuns: { collected: false, reason: "502" } };
    const m = gapCalc(gapSnap("2026-W51", [gapRepo("app", lost), gapRepo("e2e", lost)]));
    expect(m.deployments?.note).toBe("pull requests not collected for app, e2e");
    expect(m["time-to-restore-hours"]?.note).toBe("CI runs not collected for app, e2e");
    expect(m["hours-saved"]?.note).toBe("pull requests not collected for app, e2e");
  });

  it("REQ-QM-002: every repo that does not track escaped defects is named in the note", () => {
    const s = gapSnap("2026-W51", [gapRepo("app", { escapedDefects: { tracked: true, issues: [] } }), gapRepo("e2e"), gapRepo("docs")]);
    expect(gapCalc(s)["escaped-defects"]?.note).toBe("not tracked in e2e, docs");
  });

  it("REQ-QM-005: says the automation repo was not collected when the snapshot lacks it", () => {
    const s: Snapshot = { ...gapSnap("2026-W51", [gapRepo("app")]), automation: { collected: true, commit: "abc", designed: [], automated: ["A"] } };
    const m = gapCalc(s);
    expect(m["hours-saved"]?.note).toBe("automation repo not collected");
    expect(m["test-roi"]?.note).toBe("automation repo not collected");
  });

  it("a catalogued metric that is not computed is reported by name", () => {
    const catalogue = METRICS as unknown as { id: string }[];
    catalogue.push({ id: "made-up-metric" });
    try {
      expect(() => gapCalc(gapSnap("2026-W51", [gapRepo("app")]))).toThrow("metric made-up-metric was not computed");
    } finally {
      catalogue.pop();
    }
  });
});
