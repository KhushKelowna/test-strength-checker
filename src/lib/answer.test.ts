import { describe, expect, it } from "vitest";
import { checkSetup, checkTest, importLine, parseAnswer } from "./answer.ts";

const answer = { imports: [{ from: "./a", names: ["f"] }], setup: "", tests: [{ title: "t", code: "it('t', () => {})", catches: ["1"] }], cannotCatch: [] };
const test = (body: string, title = "adds") => ({ title, code: `it("adds", () => {\n${body}\n});` });

describe("parseAnswer", () => {
  it("REQ-ASK-003: reads JSON with or without a fence and text around it", () => {
    const json = JSON.stringify(answer);
    for (const text of [json, `\`\`\`json\n${json}\n\`\`\``, `Here you go:\n${json}\nDone.`]) expect(parseAnswer(text)).toEqual(answer);
  });
  it("REQ-ASK-003: explains an unreadable answer", () => {
    expect(() => parseAnswer("I can't")).toThrow(/no JSON object/);
    expect(() => parseAnswer("{oops}")).toThrow(/not valid JSON/);
    expect(() => parseAnswer("{}")).toThrow(/wrong shape/);
  });
});

describe("checkTest", () => {
  it("REQ-RULE-001: accepts one plain test", () => {
    expect(checkTest(test("expect(add(1, 2)).toBe(3);"))).toBeNull();
  });
  it("REQ-RULE-001: refuses anything else at the top level", () => {
    const ok = test("expect(1).toBe(1);");
    for (const code of [`${ok.code}\n${ok.code}`, `describe("x", () => { ${ok.code} });`, "const a = 1;", `it("adds", async function () { expect(1).toBe(1); });`]) {
      expect(checkTest({ title: "adds", code })).toBe("is not a single it(...) call");
    }
    expect(checkTest({ title: "adds", code: "it(\"adds\", () => {" })).toMatch(/does not parse/);
  });
  it("REQ-RULE-001: refuses a title that differs from the listed one", () => {
    expect(checkTest(test("expect(1).toBe(1);", "other"))).toMatch(/title/);
  });
  it("REQ-RULE-002: refuses a test with no expect", () => {
    expect(checkTest(test("add(1, 2);"))).toMatch(/checks nothing/);
  });
  it.each([
    ["it.skip", `it.skip("x", () => {}); expect(1).toBe(1);`],
    ["vi", `vi.fn(); expect(1).toBe(1);`],
    ["snapshot", `expect(1).toMatchInlineSnapshot();`],
    ["current time", `expect(new Date()).toBeTruthy();`],
    ["current time", `expect(Date.now()).toBeGreaterThan(0);`],
    ["random", `expect(Math.random()).toBeLessThan(1);`],
    ["timing", `setTimeout(() => {}, 1); expect(1).toBe(1);`],
    ["process", `expect(process.env).toEqual({});`],
    ["imports something", `expect(import("node:fs")).toBeTruthy();`],
    ["imports something", `expect(import.meta.url).toBe("");`],
    ["constructor", `expect([]["constructor"]).toBe(1);`],
    ["casts its way", `(LIST as unknown as string[]).push("x"); expect(LIST).toHaveLength(1);`],
    ["any type", `const a: any = 1; expect(a).toBe(1);`],
  ])("REQ-RULE-003: refuses %s", (why, body) => {
    expect(checkTest(test(body))).toContain(why);
  });
  it("REQ-RULE-003: allows a fixed date and the word process in text", () => {
    expect(checkTest(test(`expect(f(new Date("2026-01-01"))).toBe("process");`))).toBeNull();
  });
});

describe("checkSetup", () => {
  it("REQ-RULE-004: allows declarations and nothing that runs on its own", () => {
    expect(checkSetup("")).toBeNull();
    expect(checkSetup("type A = { b: number };\nconst a: A = { b: 1 };\nfunction g() { return a; }")).toBeNull();
    expect(checkSetup("console.log(1);")).toMatch(/may only declare/);
    expect(checkSetup("const p = process;")).toMatch(/process/);
  });
});

describe("importLine", () => {
  it("REQ-RULE-005: writes imports the way the target does", () => {
    const entry = { from: "./a.ts", names: ["f", "type T"] };
    expect(importLine(entry, "src/lib/a.ts", "")).toBe(`import { f, type T } from "./a";`);
    expect(importLine(entry, "src/lib/a.ts", ".js")).toBe(`import { f, type T } from "./a.js";`);
    expect(importLine({ from: "../test/fixtures", names: ["x"] }, "src/lib/a.ts", "")).toContain("../test/fixtures");
  });
  it("REQ-RULE-005: refuses packages, files outside src and odd names", () => {
    expect(() => importLine({ from: "node:fs", names: ["x"] }, "src/a.ts", "")).toThrow(/own files/);
    expect(() => importLine({ from: "../../x", names: ["x"] }, "src/a.ts", "")).toThrow(/outside src/);
    expect(() => importLine({ from: "./a", names: ["x } from 'fs'; //"] }, "src/a.ts", "")).toThrow(/plain name/);
  });
});
