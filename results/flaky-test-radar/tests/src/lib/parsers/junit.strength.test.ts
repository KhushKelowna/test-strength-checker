// Written by Claude for changes that no other test caught. Each test passed on this code and
// failed on a broken copy of it: https://github.com/KhushKelowna/test-strength-checker
import { describe, expect, it } from "vitest";
import { parseJUnit } from "./junit";

describe("junit.ts: changes that used to slip by", () => {
  it("falls back to the testsuite name when classname is empty", () => {
    const xml = `<testsuite name="cart"><testcase classname="" name="adds item"/></testsuite>`;
    expect(parseJUnit(xml)[0].suite).toBe("cart");
  });

  it("keeps a numeric failure body as message text", () => {
    const xml = `<testsuite name="s"><testcase name="t"><failure>404</failure></testcase></testsuite>`;
    expect(parseJUnit(xml)[0].failureMessage).toBe("404");
  });

  it("reads the failure body when the element has other attributes but no message", () => {
    const xml = `<testsuite name="s"><testcase name="t"><failure type="AssertionError">expected 1 to be 2</failure></testcase></testsuite>`;
    expect(parseJUnit(xml)[0].failureMessage).toBe("expected 1 to be 2");
  });

  it("reports no duration for a negative time", () => {
    const xml = `<testsuite name="s"><testcase name="t" time="-1"/></testsuite>`;
    expect(parseJUnit(xml)[0].durationMs).toBeNull();
  });

  it("keeps a time of zero as a zero duration", () => {
    const xml = `<testsuite name="s"><testcase name="t" time="0"/></testsuite>`;
    expect(parseJUnit(xml)[0].durationMs).toBe(0);
  });

  it("uses empty strings when neither the suite nor the testcase is named", () => {
    const xml = `<testsuite><testcase time="1"/></testsuite>`;
    expect(parseJUnit(xml)[0]).toMatchObject({ suite: "", name: "" });
  });

  it("rejects a testsuites root that holds only text as not a JUnit report", () => {
    expect(() => parseJUnit("<testsuites>build failed</testsuites>")).toThrow(/testsuites or testsuite/);
  });
});
