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

## CI (`REQ-CI`)

- **REQ-CI-001** Every pull request runs lint, type check, unit tests, validation and a fresh measurement of each target.
- **REQ-CI-002** Nothing in pull request CI calls a model.
