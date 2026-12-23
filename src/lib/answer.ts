/** Reads Claude's proposed tests and refuses anything that is not a plain unit test (REQ-ASK, REQ-RULE). */
import { posix } from "node:path";
import ts from "typescript";
import { z } from "zod";

const AnswerSchema = z.object({
  imports: z.array(z.object({ from: z.string(), names: z.array(z.string()).min(1) })),
  setup: z.string().default(""),
  tests: z.array(z.object({ title: z.string().min(1), code: z.string().min(1), catches: z.array(z.string()) })),
  cannotCatch: z.array(z.object({ id: z.string(), reason: z.string().min(1) })).default([]),
});
export type Answer = z.infer<typeof AnswerSchema>;

/** The JSON object in the model's reply, with or without a code fence or a sentence around it (REQ-ASK-003). */
export function parseAnswer(text: string): Answer {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end < start) throw new Error("The answer has no JSON object");
  let data: unknown;
  try {
    data = JSON.parse(text.slice(start, end + 1));
  } catch (error) {
    throw new Error(`The answer is not valid JSON: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
  }
  const parsed = AnswerSchema.safeParse(data);
  if (!parsed.success) throw new Error(`The answer has the wrong shape:\n${z.prettifyError(parsed.error)}`);
  return parsed.data;
}

const FORBIDDEN_NAMES = new Map([
  ...["process", "require", "eval", "Function", "globalThis", "global", "module", "fetch", "WebSocket"].map((n) => [n, `uses ${n}`] as const),
  ...["constructor", "__proto__"].map((n) => [n, `uses ${n}`] as const),
  ...["setTimeout", "setInterval", "setImmediate", "performance"].map((n) => [n, `depends on timing (${n})`] as const),
  ["vi", "mocks or fakes something (vi)"] as const,
  ...["toMatchSnapshot", "toMatchInlineSnapshot", "toThrowErrorMatchingSnapshot", "toThrowErrorMatchingInlineSnapshot", "toMatchFileSnapshot"].map(
    (n) => [n, "uses a snapshot instead of stating the expected value"] as const,
  ),
]);

function parse(code: string): { file: ts.SourceFile; error: string | null } {
  const file = ts.createSourceFile("proposal.ts", code, ts.ScriptTarget.ES2023, true);
  const { diagnostics } = ts.transpileModule(code, { reportDiagnostics: true, compilerOptions: { target: ts.ScriptTarget.ES2023 } });
  const first = diagnostics?.[0];
  return { file, error: first ? `does not parse: ${ts.flattenDiagnosticMessageText(first.messageText, " ")}` : null };
}

/** The first rule a piece of proposed code breaks, or null (REQ-RULE-002, REQ-RULE-003). */
function brokenRule(root: ts.Node): string | null {
  let found: string | null = null;
  const visit = (node: ts.Node): void => {
    if (found) return;
    if (ts.isIdentifier(node) || ts.isStringLiteralLike(node)) {
      const why = FORBIDDEN_NAMES.get(node.text);
      // A plain string may say "process"; only names used to reach the constructor matter there.
      if (why && (ts.isIdentifier(node) || node.text === "constructor" || node.text === "__proto__")) found = why;
    }
    if (node.kind === ts.SyntaxKind.ImportKeyword || node.kind === ts.SyntaxKind.MetaProperty) found = "imports something itself";
    // "as unknown as X" is how a test would tamper with something the module does not let it change.
    if (ts.isAsExpression(node) && [ts.SyntaxKind.UnknownKeyword, ts.SyntaxKind.NeverKeyword].includes(node.type.kind)) found = "casts its way around the types";
    if (node.kind === ts.SyntaxKind.AnyKeyword) found = "uses the any type";
    if (ts.isNewExpression(node) && node.expression.getText() === "Date" && !node.arguments?.length) found = "reads the current time";
    if (ts.isPropertyAccessExpression(node)) {
      const text = node.getText();
      if (text === "Date.now") found = "reads the current time";
      if (text === "Math.random") found = "uses random values";
      if (/^(it|test|describe)\./.test(text)) found = `uses ${text}`;
    }
    ts.forEachChild(node, visit);
  };
  visit(root);
  return found;
}

function hasCall(root: ts.Node, name: string): boolean {
  let found = false;
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === name) found = true;
    if (!found) ts.forEachChild(node, visit);
  };
  visit(root);
  return found;
}

/** Why a proposed test is refused before it runs, or null if it may run (REQ-RULE-001 to 003). */
export function checkTest(test: { title: string; code: string }): string | null {
  const { file, error } = parse(test.code);
  if (error) return error;
  const [statement, ...rest] = file.statements;
  if (!statement || rest.length > 0 || !ts.isExpressionStatement(statement) || !ts.isCallExpression(statement.expression)) return "is not a single it(...) call";
  const call = statement.expression;
  const [title, body] = call.arguments;
  if (!ts.isIdentifier(call.expression) || call.expression.text !== "it" || call.arguments.length !== 2) return "is not a single it(...) call";
  if (!title || !ts.isStringLiteralLike(title) || title.text !== test.title) return "has a title that differs from the one it was listed under";
  if (!body || !ts.isArrowFunction(body)) return "is not a single it(...) call";
  if (!hasCall(body, "expect")) return "checks nothing (no expect)";
  return brokenRule(file);
}

/** Why the shared helpers are refused, or null (REQ-RULE-004). */
export function checkSetup(setup: string): string | null {
  const { file, error } = parse(setup);
  if (error) return error;
  const allowed = (s: ts.Statement) => ts.isVariableStatement(s) || ts.isFunctionDeclaration(s) || ts.isTypeAliasDeclaration(s) || ts.isInterfaceDeclaration(s);
  if (!file.statements.every(allowed)) return "may only declare constants, functions and types";
  return brokenRule(file);
}

/** One import line, or an error when it reaches outside the target's src/ (REQ-RULE-005). */
export function importLine(entry: Answer["imports"][number], sourceFile: string, extension: string): string {
  const from = entry.from.replace(/\.(ts|js)$/, "");
  if (!/^\.\.?\/[\w./-]+$/.test(from)) throw new Error(`imports "${entry.from}", but only the repo's own files are allowed`);
  const resolved = posix.normalize(posix.join(posix.dirname(sourceFile), from));
  if (!resolved.startsWith("src/")) throw new Error(`imports "${entry.from}", which is outside src/`);
  for (const name of entry.names) if (!/^(type )?[A-Za-z_$][\w$]*$/.test(name)) throw new Error(`imports "${name}", which is not a plain name`);
  return `import { ${entry.names.join(", ")} } from "${from}${extension}";`;
}
