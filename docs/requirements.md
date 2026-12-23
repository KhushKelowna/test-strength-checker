# Requirements

A **breaking change** (mutant) is one small edit to working code, such as `>=` becoming `>`. If at
least one test fails, the change was **caught**. If every test still passes, it **slipped by**, and
a real bug of that shape would too.

## Targets (`REQ-TGT`)

- **REQ-TGT-001** `targets.yaml` lists every repo measured, pinned to a full commit SHA.
- **REQ-TGT-002** Every file left out of a measurement is listed with a reason, and the report shows it.
- **REQ-TGT-003** A target is cloned into `.cache/targets/`. The checker never writes to the target's GitHub repo.
- **REQ-TGT-004** Before measuring, the target's checkout must be at the pinned commit.

## Measuring (`REQ-MEAS`)

- **REQ-MEAS-001** StrykerJS makes the breaking changes and runs the target's own unit tests.
- **REQ-MEAS-002** Score = caught / (caught + slipped by). Changes that stop the code from compiling
  or running are not counted. A change no test runs counts as slipped by. A change that makes the
  tests hang counts as caught.
- **REQ-MEAS-003** A change's ID depends only on its file, position, kind and replacement, so the
  same change has the same ID in every run.
- **REQ-MEAS-004** The score is a fraction. A target with nothing to measure has no score, never 0% or 100%.
- **REQ-MEAS-005** `results/<target>/before.json` records the totals per file and every change that slipped by.
- **REQ-MEAS-006** `npm run measure -- <target> --check` measures again and fails if the totals or
  the list of changes that slipped by differ from the recorded ones. CI runs it, so every published number is reproduced.
- **REQ-MEAS-007** Displayed percentages are rounded down, so 99.9% never shows as 100%.

## Ranking (`REQ-RANK`)

- **REQ-RANK-001** Changes that slipped by are ranked by how likely that kind of bug is to hurt:
  decisions, comparisons and arithmetic first, then removed code, then text.
- **REQ-RANK-002** Within a rank, order is by file and position, so the list is stable.

## Asking Claude (`REQ-ASK`, `REQ-LLM`)

- **REQ-ASK-001** Claude is asked about one source file at a time, with the source, its current tests
  and up to 60 changes that slipped by, most harmful first.
- **REQ-ASK-002** Claude gets at most two rounds per file. The second covers changes still slipping by,
  and says what was wrong with each test that did not count.
- **REQ-ASK-003** The answer is one JSON object. An unreadable answer counts as a round with no tests.
- **REQ-ASK-004** Claude may say a change cannot be caught, with a reason. That never changes the
  score. The report lists it as a claim for a person to check, and marks it wrong if any test caught the change.
- **REQ-LLM-001** Model calls use the Claude Code CLI on the owner's plan (`CLAUDE_CODE_OAUTH_TOKEN`),
  with no tools and an empty folder. An API key in the environment stops the run.
- **REQ-LLM-002** Every answer is recorded in `cache/llm/`. Runs replay recorded answers unless `CHECKER_MODE=live`.

## Rules for a written test (`REQ-RULE`)

- **REQ-RULE-001** It is exactly one `it("title", () => { ... })` call.
- **REQ-RULE-002** It checks something (`expect`).
- **REQ-RULE-003** It uses no mocks, snapshots, timers, network, files, process, random values, current
  time, `any`, casts through `unknown` or `never`, or skipped tests.
- **REQ-RULE-004** Shared helpers are only constants, functions and types.
- **REQ-RULE-005** Imports come only from the target's own `src/`.
- **REQ-RULE-006** Target code and written tests run without any token or secret in their environment.

## Proving a test (`REQ-PROVE`)

- **REQ-PROVE-001** New tests go in `<file>.strength.test.ts`, next to the source file.
- **REQ-PROVE-002** A test with a type error does not count.
- **REQ-PROVE-003** A test must pass on the real code three times in a row.
- **REQ-PROVE-004** A test counts for a change only if that test fails when the change is made. A
  broken copy that does not load, or times out, proves nothing.
- **REQ-PROVE-005** Only the smallest useful set is kept: a test that catches nothing new is dropped.
- **REQ-PROVE-006** Helpers and imports that no kept test uses are dropped.
- **REQ-PROVE-007** `proof.json` records every test Claude wrote, kept or not, and why.
- **REQ-PROVE-008** `npm run strengthen -- <target> --check` replays the answers, proves every test
  again and fails on any difference.

## After (`REQ-AFTER`)

- **REQ-AFTER-001** `npm run measure -- <target> --after` runs StrykerJS again with the kept tests
  added and records `after.json`.
- **REQ-AFTER-002** StrykerJS must agree with the proof: every proven change is caught, nothing
  caught before slips by, the number of changes made is the same, and no more of them stop the code
  from running.
- **REQ-AFTER-003** The score after covers the changes counted before. A new test file can make a
  change countable that used to stop a test file from loading; that never raises the score.

## Report page (`REQ-SITE`)

- **REQ-SITE-001** The page leads with the score before and after, over all targets together.
- **REQ-SITE-002** It shows every file's score, and everything left out with the reason.
- **REQ-SITE-003** It shows up to three examples per repo: the real line, the broken line and the
  test that catches it. Examples are picked by rule, not by hand.
- **REQ-SITE-004** It lists the changes Claude says cannot be caught, and says they still count.
- **REQ-SITE-005** Every push to main publishes it to GitHub Pages.

## CI (`REQ-CI`)

- **REQ-CI-001** Every pull request runs lint, type check, unit tests, validation and, for each target, a fresh
  measurement before and after and a replay of the proof.
- **REQ-CI-002** Nothing in pull request CI calls a model.
- **REQ-CI-003** The "strengthen-live" label asks Claude for what is not recorded yet and commits the
  result to the pull request branch. The job that runs written tests cannot write to the repo.
- **REQ-CI-004** Every Monday the newest code of each target is measured with its own tests, without a
  model. The check fails when a score is more than 2 points below the recorded one.
