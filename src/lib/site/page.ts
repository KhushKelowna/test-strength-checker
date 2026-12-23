/** The report page (REQ-SITE). Plain HTML with inline styles and script, no libraries. */
import { formatScore, score, type Counts, type Measurement, type Mutant } from "../mutants.ts";
import { sameChanges, summarize, type Proof } from "../record.ts";
import type { Target } from "../targets.ts";
import type { Example } from "./examples.ts";
import { SCRIPT, STYLE } from "./style.ts";

export interface TargetResult {
  target: Target;
  before: Measurement;
  proof: Proof;
  after: Measurement;
}

const REPO = "https://github.com/KhushKelowna/test-strength-checker";

export const esc = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const num = (n: number) => n.toLocaleString("en-US");
const plural = (n: number, one: string, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;
const blob = (t: Target, file: string, line: number) => `${t.repo}/blob/${t.commit}/${file}#L${line}`;

export function addCounts(all: readonly Counts[]): Counts {
  return all.reduce((a, b) => ({ caught: a.caught + b.caught, slipped: a.slipped + b.slipped, invalid: a.invalid + b.invalid }), { caught: 0, slipped: 0, invalid: 0 });
}

function bar(name: string, before: Counts, after: Counts): string {
  const total = before.caught + before.slipped;
  const parts = [
    { key: "old", label: "Caught by the tests they had", n: before.caught },
    { key: "new", label: "Caught by Claude's new tests", n: after.caught - before.caught },
    { key: "slip", label: "Still slips by", n: after.slipped },
  ].filter((p) => p.n > 0);
  const segments = parts
    .map((p) => `<span class="seg ${p.key}" role="img" aria-label="${esc(`${p.label}: ${num(p.n)} of ${num(total)}`)}" style="flex-grow:${p.n}" tabindex="0" data-tip="${esc(`${p.label}: ${num(p.n)} of ${num(total)}`)}"></span>`)
    .join("");
  return `<div class="row"><div class="rowname">${esc(name)}</div><div class="bar" role="group" aria-label="${esc(parts.map((p) => `${p.label}: ${p.n}`).join(", "))}">${segments}</div><div class="rowscore">${formatScore(score(after))}</div></div>`;
}

function fileTable(r: TargetResult): string {
  const rows = Object.entries(r.before.files)
    .map(([file, before]) => {
      const after = sameChanges(before, r.after.files[file] ?? before);
      return `<tr><th scope="row"><code>${esc(file.replace("src/lib/", ""))}</code></th><td>${num(before.caught + before.slipped)}</td><td>${formatScore(score(before))}</td><td>${formatScore(score(after))}</td><td>${num(after.slipped)}</td></tr>`;
    })
    .join("");
  const left = r.target.excluded.map((e) => `<li><code>${esc(e.path)}</code> ${esc(e.why)}</li>`).join("");
  return `<details><summary>${esc(r.target.name)}, file by file</summary>
<div class="scroll"><table><thead><tr><th scope="col">File</th><th scope="col">Changes made</th><th scope="col">Caught before</th><th scope="col">Caught now</th><th scope="col">Still slip by</th></tr></thead><tbody>${rows}</tbody></table></div>
${left ? `<p>Not measured:</p><ul>${left}</ul>` : "<p>Nothing in this folder was left out.</p>"}</details>`;
}

function example(e: Example, target: Target, index: number, total: number): string {
  const context = (lines: string[]) => lines.map((l) => `<span class="ln">  ${esc(l)}</span>`).join("");
  return `<article class="example" id="example-${index}" data-testid="example">
<p class="where">Example ${index + 1} of ${total}: <a href="${esc(blob(target, e.file, e.line))}">${esc(e.file)}, line ${e.line}</a> in ${esc(target.name)}</p>
<h3>1. This change broke the code, and every test still passed</h3>
<pre tabindex="0">${context(e.before)}<span class="ln del">- ${esc(e.real)}</span><span class="ln add">+ ${esc(e.broken)}</span>${context(e.after)}</pre>
<h3>2. Claude wrote this test, which passes on the real code and fails on the broken one</h3>
<pre tabindex="0">${esc(e.testCode)}</pre>
</article>`;
}

const VERDICT_TEXT = [
  ["kept", "Kept", "Passed on the real code, failed on a broken copy, and caught something no other test did"],
  ["adds nothing new", "Dropped as a repeat", "Worked, but other kept tests already catch the same changes"],
  ["catches nothing", "Dropped, catches nothing", "Passed on the real code and on every broken copy, so it proves nothing"],
  ["fails on the real code", "Dropped, wrong", "Expected something the real code does not do"],
  ["type error", "Dropped, does not compile", "Has a type error"],
  ["refused", "Refused before running", "Broke a rule, such as using a mock or repeating a title"],
] as const;

function change(m: Mutant, target: Target): string {
  const short = (s: string) => esc(s.length > 90 ? `${s.slice(0, 90)}...` : s) || "(nothing)";
  return `<a href="${esc(blob(target, m.file, m.start.line))}">${esc(m.file.replace("src/lib/", ""))}:${m.start.line}</a> <code>${short(m.original)}</code> became <code>${short(m.replacement)}</code>`;
}

function claims(results: readonly TargetResult[]): string {
  const items = results.flatMap((r) => {
    const byId = new Map(r.before.slipped.map((m) => [m.id, m]));
    return r.proof.cannotCatch.map((c) => {
      const mutant = byId.get(c.id);
      return `<li${c.disproved ? ' class="wrong"' : ""}>${mutant ? change(mutant, r.target) : esc(c.id)}<br>${esc(c.reason)}${c.disproved ? " <strong>Wrong: one of its own tests caught this change.</strong>" : ""}</li>`;
    });
  });
  return items.length === 0 ? "" : `<details><summary>Read all ${items.length} claims</summary><ul class="claims">${items.join("")}</ul></details>`;
}

export function renderPage(results: readonly TargetResult[], examples: readonly Example[]): string {
  const before = addCounts(results.map((r) => r.before.totals));
  const after = addCounts(results.map((r) => sameChanges(r.before.totals, r.after.totals)));
  const sums = results.map((r) => summarize(r.proof));
  const sum = (pick: (s: (typeof sums)[number]) => number) => sums.reduce((n, s) => n + pick(s), 0);
  const proposed = sum((s) => s.proposed);
  const kept = sum((s) => s.verdicts.kept);
  const claimed = sum((s) => s.cannotCatch);
  const disproved = sum((s) => s.disproved);
  const total = before.caught + before.slipped;
  const byName = new Map(results.map((r) => [r.target.name, r.target]));
  const shown = examples.flatMap((e) => {
    const target = byName.get(e.target);
    return target ? [{ e, target }] : [];
  });

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Do our tests catch bugs?</title>
<meta name="description" content="${num(total)} small breaking changes to real code. The tests missed ${num(before.slipped)}. Claude wrote the missing tests, and each one had to prove it works.">
<style>${STYLE}</style>
</head>
<body>
<main>
<header>
<h1>Do our tests catch bugs?</h1>
<p class="lead">We broke real code in ${num(total)} small ways, one at a time, and ran its tests. They missed ${num(before.slipped)}. Then Claude wrote the missing tests, and each one had to prove it catches a bug.</p>
<div class="figures">
<div><span class="figure" data-testid="score-before">${formatScore(score(before))}</span><span>of changes caught before</span></div>
<div><span class="figure now" data-testid="score-after">${formatScore(score(after))}</span><span>caught with ${plural(kept, "new test")}</span></div>
</div>
</header>

<section aria-labelledby="see">
<h2 id="see">What a missed bug looks like</h2>
${shown.length > 1 ? `<div class="pager"><button type="button" id="previous" data-testid="previous-example">Previous</button><button type="button" id="next" data-testid="next-example">Next example</button></div>` : ""}
${shown.map(({ e, target }, i) => example(e, target, i, shown.length)).join("\n")}
</section>

<section aria-labelledby="repos">
<h2 id="repos">Results for each repo</h2>
<p>Each bar is every breaking change made to that repo. The percentage is the share caught now.</p>
<ul class="legend"><li><i class="old"></i>Caught by the tests they had</li><li><i class="new"></i>Caught by Claude's new tests</li><li><i class="slip"></i>Still slips by</li></ul>
<div class="chart">${results.map((r) => bar(r.target.name, r.before.totals, sameChanges(r.before.totals, r.after.totals))).join("\n")}</div>
${results.map(fileTable).join("\n")}
</section>

<section aria-labelledby="proof">
<h2 id="proof">Claude wrote ${plural(proposed, "test")}. ${num(kept)} made the cut.</h2>
<p>A program decides, not Claude. A test has to pass on the real code three times, then fail when the code is broken.</p>
<div class="scroll"><table><thead><tr><th scope="col">Outcome</th><th scope="col">Tests</th><th scope="col" class="text">Why</th></tr></thead><tbody>
${VERDICT_TEXT.map(([key, label, why]) => `<tr><th scope="row">${label}</th><td>${num(sum((s) => s.verdicts[key]))}</td><td class="text">${why}</td></tr>`).join("\n")}
</tbody></table></div>
</section>

<section aria-labelledby="left">
<h2 id="left">What still slips by</h2>
<p>${plural(after.slipped, "change")} still ${after.slipped === 1 ? "slips" : "slip"} by. ${
    claimed === 0
      ? "Claude did not claim that any of them is impossible to catch."
      : `Claude said ${num(claimed)} of the changes cannot be caught by any test, because the program behaves the same with them. ${disproved === 0 ? "No test has proven it wrong so far. These claims" : `Its own tests proved it wrong on ${num(disproved)}. The other ${num(claimed - disproved)}`} need a person to check them, and they still count against the score.`
  }</p>
${claims(results)}
</section>

<footer>
<p>Breaking changes are made by <a href="https://stryker-mutator.io/">StrykerJS</a>, and every number here is measured again on each pull request. <a href="${REPO}">Code and method</a></p>
</footer>
</main>
<div id="tip" role="status" hidden></div>
<script>${SCRIPT}</script>
</body>
</html>
`;
}
