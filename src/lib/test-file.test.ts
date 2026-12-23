import { describe, expect, it } from "vitest";
import { buildTestFile, indent, mergeImports, pruneSetup, testPath, typeErrors } from "./test-file.ts";

const one = { title: "one", code: `it("one", () => {\n  expect(f(A)).toBe(1);\n});` };
const two = { title: "two", code: `it("two", () => {\n  expect(g(1)).toBe(2);\n});` };
const base = { sourceFile: "src/lib/a.ts", imports: [{ from: "./a", names: ["f", "g", "type T"] }], extension: "" };

describe("buildTestFile", () => {
  it("REQ-PROVE-001: puts the tests in one file and knows where each one is", () => {
    const { text, ranges } = buildTestFile({ ...base, groups: [{ setup: "const A = 1;", tests: [one, two] }] });
    const lines = text.split("\n");
    expect(text).toContain(`import { f, g } from "./a";`);
    expect(text).toContain("  const A = 1;\n\n  it(\"one\"");
    for (const r of ranges) {
      expect(lines[r.from - 1]).toContain(`it("${r.title}"`);
      expect(lines[r.to - 1]).toBe("  });");
    }
  });
  it("REQ-PROVE-006: leaves out helpers and imports no kept test uses", () => {
    const { text } = buildTestFile({ ...base, groups: [{ setup: "const A = 1;", tests: [two] }] });
    expect(text).not.toContain("const A");
    expect(text).toContain(`import { g } from "./a";`);
  });
  it("keeps each round's helpers apart", () => {
    const { text } = buildTestFile({ ...base, groups: [{ setup: "const A = 1;", tests: [one] }, { setup: "const A = 2;", tests: [{ ...one, title: "again" }] }] });
    expect(text.match(/describe\("a\.ts/g)).toHaveLength(2);
  });
});

describe("indent", () => {
  it("does not change text inside a template string", () => {
    expect(indent("const a = `x\ny`;\nconst b = 1;")).toBe("  const a = `x\ny`;\n  const b = 1;");
  });
});

describe("pruneSetup", () => {
  it("REQ-PROVE-006: keeps helpers used through another helper", () => {
    expect(pruneSetup("const a = 1;\nconst b = () => a;\nconst c = 2;", "b()")).toBe("const a = 1;\nconst b = () => a;");
  });
});

describe("mergeImports", () => {
  it("REQ-PROVE-006: joins repeated imports of the same file", () => {
    expect(mergeImports([{ from: "./a", names: ["f"] }, { from: "./a.ts", names: ["f", "g"] }, { from: "./b", names: ["h"] }], "f g")).toEqual([{ from: "./a", names: ["f", "g"] }]);
  });
});

describe("testPath", () => {
  it("sits next to the source file", () => expect(testPath("src/lib/a.ts")).toBe("src/lib/a.strength.test.ts"));
});

describe("typeErrors", () => {
  it("REQ-PROVE-002: matches errors to tests and ignores other files", () => {
    const output = "src/x.test.ts(5,3): error TS2322: Bad.\nsrc/x.test.ts(1,1): error TS2305: No export.\nsrc/other.ts(5,3): error TS1: Old.\n";
    expect(typeErrors(output, "src/x.test.ts", [{ title: "one", from: 4, to: 6 }])).toEqual([
      { title: "one", message: "TS2322: Bad." },
      { title: null, message: "TS2305: No export." },
    ]);
  });
});
