// Written by Claude for changes that no other test caught. Each test passed on this code and
// failed on a broken copy of it: https://github.com/KhushKelowna/test-strength-checker
import { describe, expect, it } from "vitest";
import { projectSlugSchema, testIdSchema } from "./inputs.js";

describe("inputs.ts: changes that used to slip by", () => {
  it("REQ-TOOL-008: explains what a valid project slug looks like when rejecting one", () => {
    const result = projectSlugSchema.safeParse("Demo Shop");
    expect(result.error?.issues[0]?.message).toBe("A project slug is lowercase letters, digits and hyphens.");
  });

  it("REQ-TOOL-008: tells the caller to find project slugs with list_projects", () => {
    expect(projectSlugSchema.description).toContain("list_projects");
  });

  it("REQ-TOOL-008: tells the caller to get test IDs from list_flaky_tests", () => {
    expect(testIdSchema.description).toContain("list_flaky_tests");
  });
});
