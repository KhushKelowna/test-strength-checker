/** What a run of Claude's proposals recorded, and the totals the report shows (REQ-PROVE-007). */
import { z } from "zod";
import type { Measurement } from "./mutants.ts";
import { VERDICTS, type Verdict } from "./proof.ts";

const ProposalSchema = z.strictObject({
  file: z.string(),
  round: z.number().int().positive(),
  title: z.string(),
  code: z.string(),
  claimed: z.array(z.string()),
  caught: z.array(z.string()),
  verdict: z.enum(VERDICTS),
  detail: z.string(),
});
export type Proposal = z.infer<typeof ProposalSchema>;

const ClaimSchema = z.strictObject({ id: z.string(), file: z.string(), reason: z.string(), disproved: z.boolean() });
export type Claim = z.infer<typeof ClaimSchema>;

export const ProofSchema = z.strictObject({
  target: z.string(),
  commit: z.string(),
  model: z.string(),
  calls: z.number().int(),
  proposals: z.array(ProposalSchema),
  cannotCatch: z.array(ClaimSchema),
});
export type Proof = z.infer<typeof ProofSchema>;

export interface ProofSummary {
  proposed: number;
  verdicts: Record<Verdict, number>;
  /** Changes proven caught by a kept test. */
  proven: number;
  /** Changes Claude said its tests would catch, and how many of those they did. */
  claimed: number;
  claimedAndProven: number;
  cannotCatch: number;
  disproved: number;
}

export function summarize(proof: Proof): ProofSummary {
  const verdicts = Object.fromEntries(VERDICTS.map((v) => [v, 0])) as Record<Verdict, number>;
  const proven = new Set<string>();
  const caught = new Set<string>();
  const claimed = new Set<string>();
  for (const p of proof.proposals) {
    verdicts[p.verdict]++;
    for (const id of p.claimed) claimed.add(id);
    for (const id of p.caught) caught.add(id);
    if (p.verdict === "kept") for (const id of p.caught) proven.add(id);
  }
  return {
    proposed: proof.proposals.length,
    verdicts,
    proven: proven.size,
    claimed: claimed.size,
    claimedAndProven: [...claimed].filter((id) => caught.has(id)).length,
    cannotCatch: proof.cannotCatch.length,
    disproved: proof.cannotCatch.filter((c) => c.disproved).length,
  };
}

/** Problems between the proof and the measurements before and after it (REQ-AFTER-002). */
export function checkAfter(before: Measurement, proof: Proof, after: Measurement): string[] {
  const problems: string[] = [];
  if (new Set([before.commit, proof.commit, after.commit]).size > 1) problems.push("before, proof and after are not at the same commit");
  const total = (m: Measurement) => m.totals.caught + m.totals.slipped;
  if (total(before) !== total(after)) problems.push(`${total(before)} changes were counted before and ${total(after)} after`);
  const slippedBefore = new Set(before.slipped.map((m) => m.id));
  for (const m of after.slipped) if (!slippedBefore.has(m.id)) problems.push(`${m.id} in ${m.file} was caught before and slips by after`);
  const slippedAfter = new Set(after.slipped.map((m) => m.id));
  for (const p of proof.proposals) {
    if (p.verdict !== "kept") continue;
    for (const id of p.caught) if (slippedAfter.has(id)) problems.push(`${id} was proven caught by "${p.title}", but StrykerJS says it still slips by`);
  }
  return problems;
}
