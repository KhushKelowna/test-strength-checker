/** Styles and the small script for the report page. */
export const STYLE = `
:root{color-scheme:light;--page:#f7f8fa;--card:#fff;--ink:#17202b;--soft:#55606e;--line:#dde2e8;--link:#1a5fb4;--old:#257de0;--new:#00b894;--slip:#f47230;--del:#fdecea;--delink:#8c1d18;--add:#fff3df;--addink:#6b4300}
@media (prefers-color-scheme:dark){:root{color-scheme:dark;--page:#12161c;--card:#1a1f27;--ink:#e9edf2;--soft:#a3adba;--line:#2e3641;--link:#82b6f5;--old:#338ced;--new:#00a888;--slip:#e76624;--del:#3b1f1f;--delink:#f3b5b0;--add:#3a2d14;--addink:#f2d29b}}
*{box-sizing:border-box}
body{margin:0;background:var(--page);color:var(--ink);font:17px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{max-width:920px;margin:0 auto;padding:56px 20px 40px}
h1{font-size:clamp(2.1rem,6vw,3.4rem);line-height:1.08;letter-spacing:-.025em;margin:0 0 16px}
h2{font-size:1.55rem;line-height:1.25;letter-spacing:-.01em;margin:0 0 10px}
h3{font-size:1rem;margin:20px 0 8px}
p{max-width:68ch;margin:0 0 14px}
a{color:var(--link)}
.lead{font-size:1.2rem;color:var(--soft)}
.figures{display:flex;flex-wrap:wrap;gap:16px 56px;margin-top:28px}
.figures div{display:flex;flex-direction:column;color:var(--soft)}
.figure{font-size:clamp(3.2rem,11vw,5.4rem);font-weight:700;line-height:1;letter-spacing:-.04em;color:var(--soft)}
.figure.now{color:var(--ink)}
section{margin-top:64px}
pre{margin:0;padding:14px 0;background:var(--card);border:1px solid var(--line);border-radius:8px;overflow-x:auto;font:14px/1.6 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;tab-size:2}
pre:not(:has(.ln)){padding:14px 16px}
.ln{display:block;width:max-content;min-width:100%;padding:0 16px;white-space:pre}
.del{background:var(--del);color:var(--delink)}
.add{background:var(--add);color:var(--addink)}
code{font:.88em ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;overflow-wrap:anywhere}
.where{color:var(--soft);margin:0}
.example+.example{margin-top:48px}
.js .example{margin-top:0}
.example[hidden]{display:none}
.pager{display:none;gap:8px;margin:14px 0}
.js .pager{display:flex}
button{font:inherit;font-weight:600;min-height:44px;padding:8px 18px;border-radius:8px;border:1px solid var(--line);background:var(--card);color:var(--ink);cursor:pointer}
#next{background:var(--ink);color:var(--page);border-color:var(--ink)}
button:focus-visible,a:focus-visible,summary:focus-visible,pre:focus-visible,.seg:focus-visible{outline:3px solid var(--link);outline-offset:2px}
.legend{list-style:none;display:flex;flex-wrap:wrap;gap:6px 22px;padding:0;margin:0 0 14px;font-size:.92rem;color:var(--soft)}
.legend i{display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:8px}
.old{background:var(--old)}.new{background:var(--new)}.slip{background:var(--slip)}
.chart{margin-bottom:22px}
.row{display:grid;grid-template-columns:160px 1fr 56px;gap:14px;align-items:center;padding:9px 0}
.rowscore{font-weight:700;font-variant-numeric:tabular-nums;text-align:right}
.bar{display:flex;gap:2px;height:22px}
.seg{flex-basis:0;min-width:3px}
.seg:last-child{border-radius:0 4px 4px 0}
.seg:hover{filter:brightness(1.08)}
#tip{position:fixed;z-index:2;pointer-events:none;background:var(--ink);color:var(--page);padding:6px 10px;border-radius:6px;font-size:.88rem;max-width:280px}
details{border-top:1px solid var(--line);padding:12px 0}
details p{margin-top:14px}
summary{cursor:pointer;font-weight:600;min-height:28px}
.scroll{overflow-x:auto;margin-top:10px}
table{border-collapse:collapse;width:100%;font-size:.95rem}
th,td{padding:9px 14px 9px 0;border-bottom:1px solid var(--line);text-align:right;vertical-align:top;font-variant-numeric:tabular-nums}
th:first-child,.text{text-align:left}
tbody th{font-weight:500}
thead th{color:var(--soft);font-weight:600}
.text{color:var(--soft);padding-left:14px}
.claims li{margin-bottom:14px}
footer{margin-top:64px;padding-top:18px;border-top:1px solid var(--line);color:var(--soft);font-size:.95rem}
@media (max-width:560px){main{padding-top:36px}.row{grid-template-columns:1fr auto}.rowname{grid-row:1}.rowscore{grid-row:1;grid-column:2}.bar{grid-column:1/-1}}
`;

export const SCRIPT = `
(() => {
  document.documentElement.classList.add("js");
  const examples = [...document.querySelectorAll(".example")];
  let current = 0;
  const show = (i) => {
    current = (i + examples.length) % examples.length;
    examples.forEach((e, n) => { e.hidden = n !== current; });
  };
  if (examples.length > 1) {
    show(0);
    document.getElementById("previous").addEventListener("click", () => show(current - 1));
    document.getElementById("next").addEventListener("click", () => show(current + 1));
  }
  const tip = document.getElementById("tip");
  const place = (x, y) => {
    tip.style.left = Math.max(8, Math.min(x + 12, innerWidth - tip.offsetWidth - 8)) + "px";
    tip.style.top = Math.max(8, y - tip.offsetHeight - 12) + "px";
  };
  for (const seg of document.querySelectorAll(".seg")) {
    const open = (x, y) => { tip.textContent = seg.dataset.tip; tip.hidden = false; place(x, y); };
    const close = () => { tip.hidden = true; };
    seg.addEventListener("pointermove", (e) => open(e.clientX, e.clientY));
    seg.addEventListener("focus", () => { const r = seg.getBoundingClientRect(); open(r.left, r.top); });
    seg.addEventListener("pointerleave", close);
    seg.addEventListener("blur", close);
  }
})();
`;
