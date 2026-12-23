/** Reads a StrykerJS report into the few facts this project needs (REQ-MEAS). */
import { createHash } from "node:crypto";
import { z } from "zod";

const PositionSchema = z.object({ line: z.number().int().positive(), column: z.number().int().positive() });

const ReportSchema = z.object({
  files: z.record(
    z.string(),
    z.object({
      source: z.string(),
      mutants: z.array(
        z.object({
          mutatorName: z.string(),
          replacement: z.string().optional(),
          status: z.enum(["Killed", "Timeout", "Survived", "NoCoverage", "CompileError", "RuntimeError", "Ignored", "Pending"]),
          location: z.object({ start: PositionSchema, end: PositionSchema }),
        }),
      ),
    }),
  ),
});

export const MutantSchema = z.strictObject({
  id: z.string(),
  file: z.string(),
  kind: z.string(),
  start: PositionSchema,
  end: PositionSchema,
  original: z.string(),
  replacement: z.string(),
  /** False when no test even runs this code. */
  covered: z.boolean(),
});
export type Mutant = z.infer<typeof MutantSchema>;

const CountsSchema = z.strictObject({ caught: z.number().int(), slipped: z.number().int(), invalid: z.number().int() });
export type Counts = z.infer<typeof CountsSchema>;

export const MeasurementSchema = z.strictObject({
  target: z.string(),
  commit: z.string(),
  totals: CountsSchema,
  files: z.record(z.string(), CountsSchema),
  slipped: z.array(MutantSchema),
});
export type Measurement = z.infer<typeof MeasurementSchema>;

type Position = z.infer<typeof PositionSchema>;

function offset(source: string, position: Position): number {
  let index = 0;
  for (let line = 1; line < position.line; line++) {
    const next = source.indexOf("\n", index);
    if (next === -1) throw new Error(`Line ${position.line} is past the end of the file`);
    index = next + 1;
  }
  return index + position.column - 1;
}

/** The code between two positions (1-based, end exclusive). */
export function textAt(source: string, start: Position, end: Position): string {
  return source.slice(offset(source, start), offset(source, end));
}

/** The source with one breaking change made, after checking it lands on the expected code. */
export function applyMutant(source: string, mutant: Pick<Mutant, "id" | "start" | "end" | "original" | "replacement">): string {
  if (textAt(source, mutant.start, mutant.end) !== mutant.original) {
    throw new Error(`Change ${mutant.id} does not match the source. Was the target moved without measuring again?`);
  }
  return source.slice(0, offset(source, mutant.start)) + mutant.replacement + source.slice(offset(source, mutant.end));
}

/** The same change has the same ID in every run (REQ-MEAS-003). */
export function mutantId(m: { file: string; kind: string; start: Position; end: Position; replacement: string }): string {
  const parts = [m.file, m.kind, m.start.line, m.start.column, m.end.line, m.end.column, m.replacement];
  return createHash("sha256").update(JSON.stringify(parts)).digest("hex").slice(0, 10);
}

/** Totals and slipped changes from a Stryker JSON report (REQ-MEAS-002, REQ-MEAS-005). */
export function readReport(data: unknown, target: { name: string; commit: string }): Measurement {
  const report = ReportSchema.parse(data);
  const totals: Counts = { caught: 0, slipped: 0, invalid: 0 };
  const files: Record<string, Counts> = {};
  const slipped: Mutant[] = [];

  for (const [file, { source, mutants }] of Object.entries(report.files).sort(([a], [b]) => (a < b ? -1 : 1))) {
    const counts: Counts = { caught: 0, slipped: 0, invalid: 0 };
    for (const m of mutants) {
      if (m.status === "Ignored" || m.status === "Pending") throw new Error(`Stryker did not finish ${file}: a change is ${m.status}`);
      if (m.status === "CompileError" || m.status === "RuntimeError") counts.invalid++;
      else if (m.status === "Killed" || m.status === "Timeout") counts.caught++;
      else {
        counts.slipped++;
        const change = { file, kind: m.mutatorName, ...m.location, replacement: m.replacement ?? "" };
        slipped.push({
          id: mutantId(change),
          ...change,
          original: textAt(source, m.location.start, m.location.end),
          covered: m.status === "Survived",
        });
      }
    }
    files[file] = counts;
    totals.caught += counts.caught;
    totals.slipped += counts.slipped;
    totals.invalid += counts.invalid;
  }
  return { target: target.name, commit: target.commit, totals, files, slipped: rank(slipped) };
}

/** Caught / (caught + slipped by), or null when there was nothing to measure (REQ-MEAS-004). */
export function score(counts: Pick<Counts, "caught" | "slipped">): number | null {
  const total = counts.caught + counts.slipped;
  return total === 0 ? null : counts.caught / total;
}

/** Rounds down, so only a perfect score shows as 100% (REQ-MEAS-007). */
export function formatScore(value: number | null): string {
  // The tiny nudge stops 0.29 * 100 = 28.999999999999996 from showing as 28%.
  return value === null ? "nothing to measure" : `${Math.floor(value * 100 + 1e-9)}%`;
}

const RANKS: Record<string, number> = {
  ConditionalExpression: 1,
  EqualityOperator: 1,
  LogicalOperator: 1,
  ArithmeticOperator: 1,
  AssignmentOperator: 1,
  UpdateOperator: 1,
  UnaryOperator: 1,
  BooleanLiteral: 1,
  StringLiteral: 3,
};

/** 1 = a wrong decision or sum, 2 = removed or changed code, 3 = text (REQ-RANK-001). */
export function rankOf(kind: string): number {
  return RANKS[kind] ?? 2;
}

/** Most harmful first, then by file and position (REQ-RANK-001, REQ-RANK-002). */
export function rank(mutants: readonly Mutant[]): Mutant[] {
  return [...mutants].sort(
    (a, b) =>
      rankOf(a.kind) - rankOf(b.kind) ||
      (a.file < b.file ? -1 : a.file > b.file ? 1 : 0) ||
      a.start.line - b.start.line ||
      a.start.column - b.start.column ||
      a.end.line - b.end.line ||
      a.end.column - b.end.column ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
}

/** What differs between a recorded measurement and a fresh one (REQ-MEAS-006). */
export function differences(recorded: Measurement, fresh: Measurement): string[] {
  const out: string[] = [];
  if (recorded.commit !== fresh.commit) out.push(`Recorded at ${recorded.commit}, measured at ${fresh.commit}`);
  for (const key of ["caught", "slipped", "invalid"] as const) {
    if (recorded.totals[key] !== fresh.totals[key]) out.push(`${key}: recorded ${recorded.totals[key]}, measured ${fresh.totals[key]}`);
  }
  const describe = (m: Mutant) => `${m.id} ${m.file}:${m.start.line} ${m.kind}`;
  const before = new Set(recorded.slipped.map((m) => m.id));
  const after = new Set(fresh.slipped.map((m) => m.id));
  for (const m of fresh.slipped) if (!before.has(m.id)) out.push(`Now slips by: ${describe(m)}`);
  for (const m of recorded.slipped) if (!after.has(m.id)) out.push(`Now caught: ${describe(m)}`);
  return out;
}

/** Points (0 to 100) the newest score is allowed to fall before the weekly check fails (REQ-CI-004). */
export const ALLOWED_DROP = 2;

/** Whether a score fell by more than the allowed drop. Losing the score altogether counts as a fall. */
export function hasDropped(recorded: Measurement, newest: Measurement): boolean {
  const was = score(recorded.totals);
  const is = score(newest.totals);
  if (was === null) return false;
  return is === null || (was - is) * 100 > ALLOWED_DROP + 1e-9;
}
