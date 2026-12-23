/** What Claude is asked, one source file at a time (REQ-ASK). */
import { rankOf, type Mutant } from "./mutants.ts";

export const SYSTEM_PROMPT = `You are a senior test engineer. You are given one source file, its current unit tests, and a list of small breaking changes that were made to the source one at a time without any test failing. Write the missing tests.

A test is useful only if it passes on the source as given and fails when one of the listed changes is made. Every test you write will be checked exactly that way, so work through the values by hand first.

How to write them:
- Test behaviour a user of the module would care about, through its exported functions only. Never read the source text or restate the implementation.
- Prefer a boundary or an example that a real bug would break. One test may catch several changes.
- Keep each test short, with literal expected values. Assert the smallest thing that shows the behaviour.
- Name each test after the behaviour, in plain words. If a comment in the source names a requirement ID for that behaviour, start the title with it, for example "REQ-SCORE-003: ...". Never invent an ID.
- Do not repeat a test that already exists.

Rules, checked by a program that refuses the test if one is broken:
- Each test is one it("title", () => { ... }) call with at least one expect. No it.skip, it.only or it.each.
- No imports, mocks, snapshots, timers, network, files, process, random values or the current time. No "any" type; TypeScript is strict.
- Shared helpers go in "setup" as constants, functions or types.

If a change cannot be caught by any test because the program behaves the same with it, say so in "cannotCatch" and explain why in one or two plain sentences. Do not claim this for a change that is only hard to catch.

Reply with one JSON object and nothing else:
{
  "imports": [{ "from": "./file-without-extension", "names": ["functionName", "type TypeName"] }],
  "setup": "",
  "tests": [{ "title": "...", "code": "it(\\"...\\", () => {\\n  ...\\n});", "catches": ["change id"] }],
  "cannotCatch": [{ "id": "change id", "reason": "..." }]
}
"from" is relative to the source file's folder. describe, expect and it are already imported.`;

export interface Feedback {
  title: string;
  code: string;
  problem: string;
}

/** Shortens long code so one change does not fill the prompt. */
const clip = (code: string) => (code.length > 400 ? `${code.slice(0, 400)} ...` : code);

export function describeChange(m: Mutant): string {
  const where = m.start.line === m.end.line ? `line ${m.start.line}` : `lines ${m.start.line} to ${m.end.line}`;
  const note = m.covered ? "" : " (no test runs this code)";
  return `<change id="${m.id}" at="${where}, column ${m.start.column}"${rankOf(m.kind) === 1 ? ' importance="high"' : ""}>${note}\nreplace: ${clip(m.original)}\nwith: ${clip(m.replacement) || "(nothing)"}\n</change>`;
}

export function buildPrompt(input: { file: string; source: string; tests: string | null; changes: readonly Mutant[]; feedback: readonly Feedback[] }): string {
  const numbered = input.source
    .split("\n")
    .map((line, i) => `${String(i + 1).padStart(4)}  ${line}`)
    .join("\n");
  const parts = [
    `<source path="${input.file}">\n${numbered}\n</source>`,
    input.tests === null ? "There are no unit tests for this file yet." : `<current-tests>\n${input.tests.trim()}\n</current-tests>`,
    `These ${input.changes.length} changes slipped by:\n\n${input.changes.map(describeChange).join("\n\n")}`,
  ];
  if (input.feedback.length > 0) {
    const items = input.feedback.map((f) => `<attempt title=${JSON.stringify(f.title)}>\n${f.code.trim()}\nproblem: ${f.problem}\n</attempt>`);
    parts.push(`Your earlier attempts below did not count. Fix them or try another way:\n\n${items.join("\n\n")}`);
  }
  return `${parts.join("\n\n")}\n`;
}
