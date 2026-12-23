# test-strength-checker

**Do our tests catch bugs?** Coverage says which code the tests run. It does not say whether they
would notice if that code were wrong. This checker finds out: it makes hundreds of small breaking
changes to real code, one at a time, and counts how many the tests catch.

**[See the report](https://khushkelowna.github.io/test-strength-checker/)**, with examples of bugs the tests
would have missed.

| Code measured | Breaking changes | Caught before | Caught with Claude's tests | Still slip by |
| --- | --- | --- | --- | --- |
| [flaky-test-radar](https://github.com/KhushKelowna/flaky-test-radar), scoring rules and report parsers | 336 | 83% | 96% | 13 |
| [quality-scorecard](https://github.com/KhushKelowna/quality-scorecard), metric and OKR formulas | 744 | 83% | 98% | 8 |
| [qa-radar-mcp](https://github.com/KhushKelowna/qa-radar-mcp), answers and duplicate search | 551 | 91% | 99% | 1 |

Every test in those repos was green the whole time. CI measures all three again on every pull
request and fails if a number does not come out the same.

## A program decides which tests count

Claude gets one source file, its current tests and the changes that slipped by, and writes the
missing tests. Then each test is checked without Claude:

1. It has to be a plain unit test: no mocks, snapshots, timers, network, random values or tricks
   to get around the types.
2. It has to pass on the real code three times in a row.
3. It has to fail when one of the breaking changes is made.
4. It has to catch something the other new tests do not.

Claude wrote 115 tests in 19 calls, and 100 were kept. They catch 202 of the 224 changes that used
to slip by. Of the 15 dropped, 13 only repeated what other new tests catch, 1 caught nothing and 1
broke the rules: it got its catch by tampering with a constant list the code never changes. That one
passed the first version of the checks and was found by reading the tests, so there is now a rule
against it.

Claude also said 21 changes cannot be caught by any test, because the program behaves the same with
them. They are listed for a person to check, and they still count against the score.

What is left out of each repo, and why, is in [`targets.yaml`](targets.yaml).

## Run it

```sh
npm ci
npm run target:setup -- flaky-test-radar   # clone it at the pinned commit
npm run measure -- flaky-test-radar        # about a minute
npm run strengthen -- flaky-test-radar     # replay Claude's recorded answers and prove each test
npm run measure -- flaky-test-radar --after
```

[StrykerJS](https://stryker-mutator.io/) makes the breaking changes. Claude runs through the
Claude Code CLI on the owner's plan when a pull request gets the `strengthen-live` label. Everything
else replays its recorded answers and costs nothing. Built with Claude Code.

Every Monday a check measures the newest code of each repo with its own tests. It fails if a score
falls more than 2 points below the recorded one, which usually means new code arrived without tests.
