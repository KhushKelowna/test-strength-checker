/** Puts proposed tests into one Vitest file (REQ-PROVE-001). */
import ts from "typescript";
import type { Answer } from "./answer.ts";
import { importLine } from "./answer.ts";

export interface ProposedTest {
  title: string;
  code: string;
}

export interface BuiltFile {
  text: string;
  /** First and last line (1-based) of each test, to match compiler errors to tests. */
  ranges: { title: string; from: number; to: number }[];
}

/** Indents by two spaces, leaving lines inside a template string alone: indenting them would change its value. */
export function indent(code: string): string {
  const text = code.trim();
  const file = ts.createSourceFile("code.ts", text, ts.ScriptTarget.ES2023, true);
  const inside: [number, number][] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateExpression(node)) inside.push([node.getStart(), node.getEnd()]);
    ts.forEachChild(node, visit);
  };
  visit(file);
  let position = 0;
  return text
    .split("\n")
    .map((line) => {
      const start = position;
      position += line.length + 1;
      return line.trim() === "" || inside.some(([from, to]) => start > from && start < to) ? line : `  ${line}`;
    })
    .join("\n");
}

/** Where the new tests for a source file go: next to it, in a file of their own. */
export const testPath = (sourceFile: string) => sourceFile.replace(/\.ts$/, ".strength.test.ts");

/** Tests from one round, with the helpers they share. */
export interface TestGroup {
  setup: string;
  tests: readonly ProposedTest[];
}

const mentions = (text: string, name: string) => new RegExp(`(?<![\\w$])${name.replaceAll("$", "\\$")}(?![\\w$])`).test(text);

/** The helpers that the tests still use, directly or through another helper. */
export function pruneSetup(setup: string, code: string): string {
  const file = ts.createSourceFile("setup.ts", setup, ts.ScriptTarget.ES2023, true);
  let statements = file.statements.map((s) => ({
    text: s.getText(),
    names: ts.isVariableStatement(s)
      ? s.declarationList.declarations.map((d) => d.name.getText())
      : ts.isFunctionDeclaration(s) || ts.isTypeAliasDeclaration(s) || ts.isInterfaceDeclaration(s)
        ? [s.name?.text ?? ""]
        : [],
  }));
  for (;;) {
    const used = statements.filter((s) => s.names.some((n) => !/^\w+$/.test(n) || mentions([code, ...statements.filter((o) => o !== s).map((o) => o.text)].join("\n"), n)));
    if (used.length === statements.length) return used.map((s) => s.text).join("\n");
    statements = used;
  }
}

/** One import per file, with only the names the code uses (REQ-PROVE-006). */
export function mergeImports(imports: Answer["imports"], code: string): Answer["imports"] {
  const byFile = new Map<string, string[]>();
  for (const { from, names } of imports) {
    const key = from.replace(/\.(ts|js)$/, "");
    const list = byFile.get(key) ?? [];
    for (const name of names) {
      const bare = name.replace(/^type /, "");
      if (mentions(code, bare) && !list.some((n) => n.replace(/^type /, "") === bare)) list.push(name);
    }
    byFile.set(key, list);
  }
  return [...byFile].filter(([, names]) => names.length > 0).map(([from, names]) => ({ from, names }));
}

export function buildTestFile(input: { sourceFile: string; imports: Answer["imports"]; extension: string; groups: readonly TestGroup[] }): BuiltFile {
  const name = input.sourceFile.split("/").at(-1) ?? input.sourceFile;
  const groups = input.groups
    .filter((g) => g.tests.length > 0)
    .map((g) => ({ tests: g.tests, setup: pruneSetup(g.setup, g.tests.map((t) => t.code).join("\n")) }));
  const code = groups.flatMap((g) => [g.setup, ...g.tests.map((t) => t.code)]).join("\n");
  const lines = [
    "// Written by Claude for changes that no other test caught. Each test passed on this code and",
    "// failed on a broken copy of it: https://github.com/KhushKelowna/test-strength-checker",
    `import { describe, expect, it } from "vitest";`,
    ...mergeImports(input.imports, code).map((entry) => importLine(entry, input.sourceFile, input.extension)),
  ];
  const ranges: BuiltFile["ranges"] = [];
  groups.forEach((group, g) => {
    lines.push("", `describe("${name}: changes that used to slip by${g > 0 ? " (second look)" : ""}", () => {`);
    if (group.setup) lines.push(...indent(group.setup).split("\n"), "");
    group.tests.forEach((test, i) => {
      if (i > 0) lines.push("");
      const block = indent(test.code).split("\n");
      ranges.push({ title: test.title, from: lines.length + 1, to: lines.length + block.length });
      lines.push(...block);
    });
    lines.push("});");
  });
  return { text: `${lines.join("\n")}\n`, ranges };
}

/** Compiler errors in one file from `tsc --pretty false` output, by test title; null = shared code (REQ-PROVE-002). */
export function typeErrors(output: string, file: string, ranges: BuiltFile["ranges"]): { title: string | null; message: string }[] {
  const errors: { title: string | null; message: string }[] = [];
  for (const line of output.split("\n")) {
    const match = /^(.+?)\((\d+),\d+\): error (TS\d+: .*)$/.exec(line);
    if (!match || match[1] !== file) continue;
    const at = Number(match[2]);
    errors.push({ title: ranges.find((r) => at >= r.from && at <= r.to)?.title ?? null, message: match[3] ?? "" });
  }
  return errors;
}
