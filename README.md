# test-strength-checker

**Do our tests catch bugs?** Coverage says which code the tests run. It does not say whether they
would notice if that code were wrong. This checker finds out: it makes hundreds of small breaking
changes to real code, one at a time, and counts how many the tests catch.

| Code measured | Breaking changes | Caught | Slipped by | Score |
| --- | --- | --- | --- | --- |
| [flaky-test-radar](https://github.com/KhushKelowna/flaky-test-radar), scoring rules and report parsers | 336 | 280 | 56 | 83% |
| [quality-scorecard](https://github.com/KhushKelowna/quality-scorecard), metric and OKR formulas | 744 | 622 | 122 | 83% |
| [qa-radar-mcp](https://github.com/KhushKelowna/qa-radar-mcp), answers and duplicate search | 551 | 505 | 46 | 91% |

Every test in those repos was green the whole time. CI measures all three again on every pull
request and fails if a number does not come out the same.

What is left out of each repo, and why, is in [`targets.yaml`](targets.yaml).

## Run it

```sh
npm ci
npm run target:setup -- flaky-test-radar   # clone it at the pinned commit
npm run measure -- flaky-test-radar        # about a minute
```

[StrykerJS](https://stryker-mutator.io/) makes the breaking changes. Built with Claude Code.
