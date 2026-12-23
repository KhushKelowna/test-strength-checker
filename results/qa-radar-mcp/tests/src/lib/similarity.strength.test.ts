// Written by Claude for changes that no other test caught. Each test passed on this code and
// failed on a broken copy of it: https://github.com/KhushKelowna/test-strength-checker
import { describe, expect, it } from "vitest";
import { buildIndex, rankSimilar, scoreAll, stem, words, type Bug } from "./similarity.js";

describe("similarity.ts: changes that used to slip by", () => {
  function makeBug(id: string, title: string, body: string | null = null): Bug {
    return { id, title, body, state: "open", url: null, source: "test" };
  }

  it("REQ-DUP-004: a shared word written two ways is shown as it first appears", () => {
    const index = buildIndex([makeBug("1", "upload")]);
    const [match] = rankSimilar(index, "uploading uploaded", 5);
    expect(match?.sharedTerms).toEqual(["uploading"]);
  });

  it("REQ-DUP-002: a rare shared word counts for more than a common one", () => {
    const index = buildIndex([
      makeBug("common1", "checkout"),
      makeBug("common2", "checkout"),
      makeBug("common3", "checkout"),
      makeBug("rare", "zebra"),
    ]);
    const [first] = rankSimilar(index, "checkout zebra", 5);
    expect(first?.bug.id).toBe("rare");
  });

  it("REQ-DUP-002: text made only of common words scores no bugs", () => {
    const index = buildIndex([makeBug("1", "checkout")]);
    expect(scoreAll(index, "the and of")).toEqual([]);
  });

  it("REQ-DUP-002: a bug with no meaningful words and no body is not scored", () => {
    const index = buildIndex([makeBug("empty", "the and of"), makeBug("real", "checkout")]);
    expect(scoreAll(index, "checkout").map((s) => s.bug.id)).toEqual(["real"]);
  });

  it("REQ-DUP-002: stems words that have ss or is in the middle", () => {
    expect(["listed", "discussing"].map(stem)).toEqual(["list", "discuss"]);
  });

  it("REQ-DUP-002: drops common words such as they, were, there and when", () => {
    expect(words("They were there when this was broken")).toEqual(["broken"]);
  });

  it("REQ-DUP-002: drops common words such as will, with, your and usually", () => {
    expect(words("It will usually crash with your file")).toEqual(["crash", "file"]);
  });
});
