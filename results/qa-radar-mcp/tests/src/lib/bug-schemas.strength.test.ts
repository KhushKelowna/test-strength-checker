// Written by Claude for changes that no other test caught. Each test passed on this code and
// failed on a broken copy of it: https://github.com/KhushKelowna/test-strength-checker
import { describe, expect, it } from "vitest";
import { repoSchema } from "./bug-schemas.js";

describe("bug-schemas.ts: changes that used to slip by", () => {
  it("a rejected repository argument explains the owner/name form with an example", () => {
    const result = repoSchema.safeParse("flaky-test-radar");
    expect(result.success ? "" : result.error.issues[0]?.message).toBe(
      "A repository is owner/name, for example KhushKelowna/flaky-test-radar.",
    );
  });
});
