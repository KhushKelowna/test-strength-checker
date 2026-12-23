// Written by Claude for changes that no other test caught. Each test passed on this code and
// failed on a broken copy of it: https://github.com/KhushKelowna/test-strength-checker
import { describe, expect, it } from "vitest";
import { sortByName } from "./ranking";

describe("ranking.ts: changes that used to slip by", () => {
  it("keeps items with exactly the same name in the order they were given", () => {
    const items = [{ name: "demo", id: 1 }, { name: "demo", id: 2 }];
    expect(sortByName(items).map((p) => p.id)).toEqual([1, 2]);
  });
});
