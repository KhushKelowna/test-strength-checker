# test-strength-checker

Answers "do our tests catch bugs?" for real repos, written with Claude Code. StrykerJS makes small
breaking changes to pinned copies of the author's own public repos and runs their tests. Claude
then writes the missing tests, and each one counts only if it is proven to catch a change.

## Source of truth

- `docs/requirements.md` holds this repo's requirements (`REQ-TGT`, `REQ-MEAS`, `REQ-RANK`,
  `REQ-ASK`, `REQ-LLM`, `REQ-RULE`, `REQ-PROVE`, `REQ-AFTER`, `REQ-SITE`, `REQ-CI`). Update it first when behaviour changes, and reference the IDs in test names, e.g.
  `it("REQ-MEAS-007: rounds down")`.
- `targets.yaml` lists the measured repos, their pinned commits and what is left out and why.
- `results/` holds recorded measurements, proofs and the tests Claude wrote, and `cache/llm/` its
  answers. Never edit them by hand: run `npm run measure` or `npm run strengthen`.
- The targets' own rules live in their repos. Never re-define them here.

## Honesty rules

- Never leave out a file, a kind of change or a surviving change to raise a score. Every exclusion
  needs a reason in `targets.yaml`, and the report shows it.
- Never loosen what counts as proof (REQ-PROVE) or edit a written test to make it count.
- A slipped change stays in the score even when it seems impossible to catch.
- The checker works in `.cache/targets/` and never pushes to a target repo.

## Stack

- TypeScript (strict, ES modules, run with `tsx`), Vitest, ESLint, `yaml`, `zod`. StrykerJS is
  installed into the target's clone, because its Vitest plugin must load the target's Vitest. Node 22+.
- Pure logic goes in `src/lib/` with no file, network or model access, and every exported function
  there gets unit tests, written first. Scripts in `scripts/` do the I/O and stay thin.
- No `any`. Validate all external input (YAML, JSON, model output, CLI arguments) at the boundary.

## Models and cost

- Model calls go through the Claude Code CLI (`claude -p`) with `CLAUDE_CODE_OAUTH_TOKEN`. Never use
  `ANTHROPIC_API_KEY` or any paid per-use API, and never pass `--bare`.
- Code from a target or written by a model never runs with the token in its environment.

## Commands

- `npm run lint` / `npm run typecheck` / `npm test` / `npm run validate`
- `npm run target:setup -- <target>`, then `npm run measure -- <target> [--check]` (1 to 4 minutes)
- `npm run strengthen -- <target> --check` replays Claude's answers and proves every test again.
  Then `npm run measure -- <target> --after --check`. A changed prompt, source or pin misses the
  cache: label the PR `strengthen-live`. Cloud sessions can't run `claude -p` themselves.
- `npm run site` builds the report page into `site/`.
- Run the first four before every commit. CI runs them and measures every target again. Never merge
  with CI red or running.

## Git workflow

- One milestone per branch (`milestone-N/<topic>`) and PR. Small Conventional Commits
  (`feat:`, `fix:`, `test:`, `docs:`, `chore:`, `ci:`). Keep the `Co-Authored-By: Claude` trailer.
- PR descriptions list the requirement IDs covered and how the change was verified.

## Where Claude should ask instead of guessing

- New dependencies beyond the stack above.
- Changing how the score is computed or what counts as proof, or leaving more code out of a target.
- Anything that would put real company code or data in this repo. Everything here is public.
