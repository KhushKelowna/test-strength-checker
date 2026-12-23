import { describe, expect, it } from "vitest";
import { findTarget, mutatePatterns, parseTargets, type Target } from "./targets.ts";

const target: Target = {
  name: "shop",
  repo: "https://github.com/acme/shop",
  commit: "a".repeat(40),
  about: "A shop",
  mutate: ["src/lib/**/*.ts"],
  importExtension: "",
  excluded: [
    { path: "src/lib/demo.ts", why: "Sample data only" },
    { path: "src/lib/report/", why: "Checked by eye" },
  ],
};

describe("parseTargets", () => {
  it("REQ-TGT-001: accepts a target pinned to a full SHA", () => {
    expect(parseTargets({ targets: [target] })).toEqual([target]);
  });
  it("REQ-TGT-001: rejects a branch name or short SHA", () => {
    for (const commit of ["main", "abc1234"]) expect(() => parseTargets({ targets: [{ ...target, commit }] })).toThrow(/full commit SHA/);
  });
  it("REQ-TGT-002: rejects an exclusion without a reason", () => {
    expect(() => parseTargets({ targets: [{ ...target, excluded: [{ path: "src/lib/a.ts", why: "" }] }] })).toThrow(/real reason/);
  });
  it("rejects two targets with the same name", () => {
    expect(() => parseTargets({ targets: [target, target] })).toThrow(/Two targets are named shop/);
  });
  it("rejects a path that leaves src", () => {
    expect(() => parseTargets({ targets: [{ ...target, mutate: ["../secrets.ts"] }] })).toThrow(/under src/);
  });
});

describe("findTarget", () => {
  it("lists the choices when the name is missing or unknown", () => {
    expect(findTarget([target], "shop")).toBe(target);
    expect(() => findTarget([target], undefined)).toThrow("Name a target: shop");
  });
});

describe("mutatePatterns", () => {
  it("REQ-TGT-002: leaves out tests and excluded files, not descriptive folder entries", () => {
    expect(mutatePatterns(target)).toEqual(["src/lib/**/*.ts", "!src/**/*.test.ts", "!src/lib/demo.ts"]);
  });
});
