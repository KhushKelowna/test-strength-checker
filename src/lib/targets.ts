/** The repos being measured (REQ-TGT). */
import { z } from "zod";

const TargetSchema = z.strictObject({
  name: z.string().regex(/^[a-z0-9-]+$/, "must be kebab-case"),
  repo: z.string().regex(/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+$/, "must be a https://github.com/owner/repo address"),
  commit: z.string().regex(/^[0-9a-f]{40}$/, "must be a full commit SHA"),
  about: z.string().min(1),
  mutate: z.array(z.string().regex(/^src\/[\w./*-]+\.ts$/, "must be a .ts path under src/")).min(1),
  importExtension: z.enum(["", ".js", ".ts"]),
  excluded: z.array(z.strictObject({ path: z.string().min(1), why: z.string().min(10, "needs a real reason") })),
});

const TargetsSchema = z.strictObject({ targets: z.array(TargetSchema).min(1) }).superRefine(({ targets }, ctx) => {
  const names = targets.map((t) => t.name);
  for (const name of new Set(names.filter((n, i) => names.indexOf(n) !== i))) {
    ctx.addIssue({ code: "custom", message: `Two targets are named ${name}` });
  }
});

export type Target = z.infer<typeof TargetSchema>;

/** Checks the parsed targets.yaml (REQ-TGT-001, REQ-TGT-002). */
export function parseTargets(data: unknown): Target[] {
  const parsed = TargetsSchema.safeParse(data);
  if (!parsed.success) throw new Error(`targets.yaml is not valid:\n${z.prettifyError(parsed.error)}`);
  return parsed.data.targets;
}

export function findTarget(targets: readonly Target[], name: string | undefined): Target {
  const target = targets.find((t) => t.name === name);
  if (!target) throw new Error(`Name a target: ${targets.map((t) => t.name).join(", ")}`);
  return target;
}

/** Stryker's file patterns: what to change, then what to leave alone. */
export function mutatePatterns(target: Target): string[] {
  const excluded = target.excluded.filter((e) => /\.ts$/.test(e.path)).map((e) => `!${e.path}`);
  return [...target.mutate, "!src/**/*.test.ts", ...excluded];
}
