import { analyze, check, stave, words } from "./havamal.js";
import data from "./data.js";
import { HELP } from "./help.js";
const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

// --- painting
function paint(target, src, badLines = new Set()) {
  const out = document.createDocumentFragment(), ws = words(src);
  let at = 0, k = 0;
  src.split("\n").forEach((line, n) => {
    const row = el("span", { className: badLines.has(n + 1) ? "bad" : "" }), end = at + line.length;
    let p = at;
    for (; k < ws.length && ws[k].start < end; k++) {
      row.append(src.slice(p, ws[k].start), el("span", { className: "k-" + ws[k].kind, start: ws[k].start }, src.slice(ws[k].start, ws[k].end)));
      p = ws[k].end;
    }
    row.append(src.slice(p, end));
    out.append(row, "\n");
    at = end + 1;
  });
  target.replaceChildren(out);
}
for (const p of document.querySelectorAll("[data-paint]")) paint(p, p.textContent);

// --- editor
const src = $("src"), shade = $("paint");
let checked, info = new Map(), trace = {};
function refresh() {
  paint(shade, src.value);
  endDebug(); breaks.clear(); hideCard(); info = new Map(); trace = {};
  clearTimeout(checked);
  checked = setTimeout(() => {
    const errs = src.value.trim() ? check(src.value) : [];
    paint(shade, src.value, new Set(errs.map((e) => e.line)));
    info = new Map(analyze(src.value).map((w) => [w.start, w])); mark();
    $("problems").replaceChildren(...(errs.length ? errs.map((e) => el("button", { textContent: e.message, onclick: () => goto(e.line) }))
      : [el("span", { className: "ok", textContent: src.value.trim() ? "The metre holds." : "Write a poem, or choose an example." })]));
    sync();
  }, 150);
  save("src", src.value); sync();
}
function sync() { shade.scrollTop = src.scrollTop; shade.scrollLeft = src.scrollLeft; }
function goto(line) {
  if (!line) return;
  const ls = src.value.split("\n"), at = ls.slice(0, line - 1).join("\n").length + (line > 1 ? 1 : 0);
  src.focus(); src.setSelectionRange(at, at + ls[line - 1].length);
}
src.addEventListener("input", () => { $("poems").value = ""; refresh(); }); src.addEventListener("scroll", sync);
const save = (k, v) => { try { localStorage.setItem("havamal." + k, v); } catch { /* storage may be blocked or full; the page still works */ } };
const load = (k) => { try { return localStorage.getItem("havamal." + k); } catch { return null; } };
$("input").addEventListener("input", () => save("input", $("input").value));
$("file").addEventListener("change", async (e) => { const f = e.target.files[0]; if (f) { $("input").value = await f.text(); save("input", $("input").value); } e.target.value = ""; });

// --- what a word does, on hover or F1
const card = $("card");
const SMALL_HELP = {
  map: "maps the next program word over a list", filter: "keeps the elements the next program word answers 1 for", fold: "folds a list with the next program word", scan: "folds a list with the next program word, keeping every step", not: "turns the next program word's answer around",
};
const OPENERS = { ef: "if: the long line is the condition, the full line runs when it is 1", en: "else, when the half before opened with Ef", meðan: "while the long line is 1, run the full line", unz: "until the long line is 1, run the full line", uns: "until the long line is 1, run the full line" };
const show = (start) => { const w = info.get(start); return w ? src.value.slice(w.start, w.end) : "?"; };
function explain(w) {
  const word = show(w.start).toLowerCase(), named = `“${w.gloss}”`;
  if (w.part && w.kind !== "heading") return `calls the part ${named}`;
  switch (w.kind) {
    case "op": return `${w.gloss}: ${HELP[w.gloss]}`;
    case "god": return "no-op: lends its stave and does nothing";
    case "sym": return `pushes the character ${JSON.stringify(w.gloss)}`;
    case "num": return `pushes ${w.gloss}`;
    case "ord": return `takes element ${w.gloss} of a list or text`;
    case "text": return "pushes this text; stands outside the metre";
    case "bind": return `takes the top value and names it ${named}`;
    case "get": return `gives back the value named ${named}`;
    case "mod": return w.gloss ? SMALL_HELP[w.gloss] : OPENERS[word] ?? "small word: never counts";
    case "heading": return "heads a part; the noun's forms call it";
    case "small": return "small word: never counts, does nothing";
    default: return "ornament: outside the staves, does nothing";
  }
}
/** Every word that would do the same: heiti for operations, names for characters, gods and numerals likewise. */
function heitiFor(w) {
  const here = show(w.start).toLowerCase();
  const all = w.part ? [] : w.kind === "op" ? data.ops.find(([n]) => n === w.gloss)?.[1] ?? [] : w.kind === "sym" ? data.symbols.find(([s]) => s === (w.gloss === " " ? "space" : w.gloss === "\n" ? "newline" : w.gloss))?.[1].map((x) => x[0].toUpperCase() + x.slice(1)) ?? [] : w.kind === "num" ? data.numeralWords[w.gloss] ?? [] : w.kind === "ord" ? data.ordinalWords[w.gloss] ?? [] : w.kind === "god" ? data.godsByStave[stave(here)] ?? [] : w.kind === "mod" && w.gloss ? data.modWords[w.gloss] ?? [] : [];
  return [...new Set(all)].filter((x) => x.toLowerCase() !== here);
}
let shown;
function showCard(start, rect) {
  if (shown === start) return;
  hideCard();
  const w = info.get(start);
  if (!w) return;
  shown = start;
  const list = (starts) => starts.map((s) => info.get(s)?.kind === "heading" ? "the caller" : show(s)).join(", ");
  const rows = [];
  const row = (cls, label, starts) => { if (starts.length) rows.push(el("div", { className: cls }, el("span", { textContent: label }), list(starts))); };
  row("c-in", "uses", w.takes); row("c-out", "used by", w.gives);
  row("c-act", w.kind === "mod" ? "acts on" : "under", w.acts);
  if (w.same.length) rows.push(el("div", { className: "c-same" }, el("span", { textContent: "same noun" }), w.same.map(show).join(", ")));
  row("c-stave", "alliterates with", w.staves);
  const others = heitiFor(w);
  if (others.length) rows.push(el("div", { className: "c-heiti" }, el("span", { textContent: "could also be" }), ...others.flatMap((x, i) => [i ? ", " : "", w.staves.length && stave(x.toLowerCase()) === stave(show(w.start).toLowerCase()) ? el("em", { textContent: x }) : x])));
  const t = trace[start];
  if (t) rows.push(el("div", { className: "c-run" }, el("span", { textContent: "first time run" }), [t.took.join("  "), ...(t.gave ? [t.gave.join("  ")] : [])].join(" → ").trim()));
  if (w.dead) rows.push(el("div", { className: "c-run" }, el("span", { textContent: "never runs" }), "the poem has halted"));
  card.replaceChildren(el("b", { textContent: show(start) }), el("p", { textContent: explain(w) }), ...rows);
  card.hidden = false;
  const r = card.getBoundingClientRect();
  // beside the verse if there is room, so that it hides none of the words it marks; otherwise below or above the word
  const verse = Math.max(...[...shade.children].map((x) => x.getBoundingClientRect().right)) + 28;
  if (verse + r.width + 8 <= innerWidth) {
    card.style.left = verse + "px";
    card.style.top = Math.max(8, Math.min(rect.top - 8, innerHeight - r.height - 8)) + "px";
  } else {
    card.style.left = Math.max(8, Math.min(rect.left, innerWidth - r.width - 8)) + "px";
    card.style.top = (rect.bottom + r.height + 10 > innerHeight ? Math.max(8, rect.top - r.height - 8) : rect.bottom + 6) + "px";
  }
  const mark = new Map([[start, "h-self"], ...w.staves.map((s) => [s, "h-stave"]), ...w.same.map((s) => [s, "h-same"]), ...w.acts.map((s) => [s, "h-act"]), ...w.gives.map((s) => [s, "h-out"]), ...w.takes.map((s) => [s, "h-in"])]);
  for (const s of shade.querySelectorAll("span span")) if (mark.has(s.start)) s.classList.add(mark.get(s.start));
}
function hideCard() {
  if (shown === undefined) return;
  shown = undefined; card.hidden = true;
  for (const s of shade.querySelectorAll("[class*=h-]")) s.classList.remove("h-self", "h-in", "h-out", "h-act", "h-same", "h-stave");
}
const spanAt = (x, y) => spanWhere((s) => { const r = s.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; });
const spanWhere = (f) => [...shade.querySelectorAll("span span")].find(f);
let waiting = false;
src.addEventListener("mousemove", (e) => {
  if (waiting) return;
  waiting = true;
  requestAnimationFrame(() => {
    waiting = false;
    const hit = e.buttons ? undefined : spanAt(e.clientX, e.clientY);
    if (hit) showCard(hit.start, hit.getBoundingClientRect()); else hideCard();
  });
});
src.addEventListener("mouseleave", hideCard); src.addEventListener("scroll", hideCard);
src.addEventListener("keydown", (e) => {
  if (e.key === "Escape") hideCard();
  if (e.key !== "F1") return;
  e.preventDefault();
  const c = src.selectionStart, hit = spanWhere((s) => s.start <= c && c <= s.start + s.textContent.length);
  if (hit) showCard(hit.start, hit.getBoundingClientRect());
});

// --- examples
$("poems").append(el("option", { value: "", textContent: "Choose…" }), ...data.poems.map(([n]) => el("option", { value: n, textContent: n })));
$("poems").addEventListener("change", (e) => {
  const p = data.poems.find(([n]) => n === e.target.value);
  if (!p) return;
  const mine = (v, i) => v.trim() && !data.poems.some((x) => x[i] === v);
  if ((mine(src.value, 1) || mine($("input").value, 2)) && !confirm("Replace your poem and input with this example?")) { e.target.value = ""; return; }
  src.value = p[1]; $("input").value = p[2]; save("input", p[2]); src.scrollTop = 0; refresh();
});

// --- running, in a worker so that an endless poem can be stopped
let worker;
function finish(status) { worker?.terminate(); worker = undefined; $("run").disabled = false; $("stop").disabled = true; $("status").textContent = status; }
function run() {
  if (worker) return;
  endDebug();
  const out = $("output"); out.replaceChildren(); $("irtext").textContent = "";
  $("run").disabled = true; $("stop").disabled = false; $("status").textContent = "Running…";
  worker = new Worker("worker.js", { type: "module" });
  worker.onerror = (e) => { out.append(el("span", { className: "err", textContent: e.message || "The worker could not start." })); finish("Failed"); };
  worker.onmessage = ({ data: m }) => {
    if (m.trace !== undefined && src.value === ran) trace = m.trace;
    if (m.ir !== undefined) $("irtext").textContent = m.ir;
    if (m.out !== undefined) out.append(m.out);
    if (m.error !== undefined) { out.append(el("span", { className: "err", textContent: m.error })); finish("Failed"); }
    if (m.done !== undefined) finish(`Done in ${m.done} ms`);
  };
  const ran = src.value;
  worker.postMessage({ src: src.value, input: $("input").value });
}
$("run").onclick = run; $("stop").onclick = () => finish("Stopped");
addEventListener("keydown", (e) => { if ((e.metaKey || e.ctrlKey) && e.key === "Enter") { e.preventDefault(); run(); } });

// --- debugger: lives in its own worker; `dbg` is the worker, `at` the word it waits on
let dbg, at, busy = false;
const breaks = new Set();
function mark() {
  for (const s of shade.querySelectorAll("span span")) { s.classList.toggle("d-now", s.start === at && at !== undefined); s.classList.toggle("d-break", breaks.has(s.start)); }
  const now = shade.querySelector(".d-now");
  if (now) { // keep the word in sight
    const r = now.getBoundingClientRect(), box = src.getBoundingClientRect();
    if (r.top < box.top + 20 || r.bottom > box.bottom - 20) { src.scrollTop += r.top - box.top - box.height / 2; sync(); }
  }
}
function drawDebug(v) {
  at = v.word; busy = false;
  $("d-help").hidden = true; $("d-view").hidden = false;
  $("d-where").textContent = v.ended ? `After ${v.steps} words: ${v.ended}` : `After ${v.steps} words; next: ${show(v.word)}`;
  $("d-where").classList.toggle("err", !!v.ended && !["Done", "Halted"].includes(v.ended));
  $("d-stack").replaceChildren(...(v.stacks.length ? v.stacks : [[]]).map((s, n) => el("ol", { className: n ? "outer" : "" }, ...(s.length ? s.map((x) => el("li", { textContent: x })) : [el("li", { className: "none", textContent: "empty" })]))));
  $("d-nouns").replaceChildren(...(v.nouns.length ? v.nouns.map((x) => el("tr", {}, el("td", {}, el("i", { textContent: x.name })), el("td", {}, el("code", { textContent: x.value })), el("td", { textContent: x.shared ? "shared" : "" }))) : [el("tr", {}, el("td", { className: "none", textContent: "none yet" }))]));
  $("d-chain").textContent = v.chain.length ? v.chain.join(" › ") : "the main program";
  $("output").textContent = v.output; $("status").textContent = v.ended ? "" : "Debugging";
  for (const [id, off] of [["d-step", v.ended], ["d-over", v.ended], ["d-go", v.ended], ["d-back", !v.steps]]) $(id).disabled = !!off;
  mark();
}
function startDebug() {
  if (worker) return;
  endDebug();
  const errs = check(src.value);
  selectTab("debugger");
  if (errs.length) { $("d-help").textContent = `The poem does not compile yet. ${errs[0].message}`; $("d-help").hidden = false; return; }
  hideCard();
  dbg = new Worker("debug-worker.js", { type: "module" });
  dbg.onmessage = ({ data }) => drawDebug(data);
  dbg.onerror = (e) => { endDebug(); $("d-help").textContent = e.message || "The debugger could not start."; };
  busy = true;
  dbg.postMessage({ src: src.value, input: $("input").value });
  src.readOnly = true; src.focus();
}
function endDebug() {
  if (!dbg) return;
  dbg.terminate(); dbg = at = undefined; busy = false; src.readOnly = false;
  $("d-view").hidden = true; $("d-help").hidden = false; $("status").textContent = ""; $("d-help").textContent = HELP_TEXT;
  mark();
}
const HELP_TEXT = $("d-help").textContent;
function move(what) {
  if (!dbg || busy) return;
  busy = true;
  const mine = dbg;
  setTimeout(() => { if (dbg === mine && busy) $("d-where").textContent = "Running… End stops it."; }, 200);
  dbg.postMessage({ what, breaks: [...breaks] });
}
$("debug").onclick = startDebug; $("d-end").onclick = endDebug;
$("d-step").onclick = () => move("step"); $("d-over").onclick = () => move("over"); $("d-back").onclick = () => move("back"); $("d-go").onclick = () => move("go");
addEventListener("keydown", (e) => {
  if (!dbg || e.metaKey || e.ctrlKey || e.altKey || (e.target !== src && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))) return;
  const what = { s: "step", o: "over", b: "back", c: "go" }[e.key.toLowerCase()];
  if (what) { e.preventDefault(); move(what); } else if (e.key === "Escape") endDebug();
});
function toggleBreak(start) { const w = info.get(start); if (!w || ["ornament", "small", "god", "heading"].includes(w.kind) || (w.kind === "mod" && !w.gloss)) return; if (!breaks.delete(start)) breaks.add(start); mark(); }
src.addEventListener("click", (e) => { if (e.altKey) toggleBreak(spanAt(e.clientX, e.clientY)?.start); });
src.addEventListener("keydown", (e) => { if (e.key === "F9") { e.preventDefault(); const c = src.selectionStart; toggleBreak(spanWhere((s) => s.start <= c && c <= s.start + s.textContent.length)?.start); } });

// --- reference
function selectTab(id) { for (const x of document.querySelectorAll("[data-tab]")) { x.setAttribute("aria-selected", x.dataset.tab === id); $(x.dataset.tab).hidden = x.dataset.tab !== id; } }
for (const b of document.querySelectorAll("[data-tab]")) b.onclick = () => selectTab(b.dataset.tab);
const label = (c) => c === "V" ? "vowels, j" : c === "k" ? "k, hv" : c;
const classes = [...new Set(data.ops.flatMap(([, h]) => h.map(stave)))].sort((a, b) => a.localeCompare(b, "is"));
$("initial").append(el("option", { value: "", textContent: "anything" }), ...classes.map((c) => el("option", { value: c, textContent: label(c) })));
function listOps() {
  const q = $("find").value.trim().toLowerCase(), c = $("initial").value;
  const rows = data.ops.filter(([n, h]) => (!q || n.includes(q) || HELP[n].toLowerCase().includes(q) || h.some((x) => x.includes(q))) && (!c || h.some((x) => stave(x) === c)));
  $("ops").replaceChildren(...(rows.length ? rows.map(([n, h]) => el("div", { className: "op" }, el("b", { textContent: n }), el("span", { textContent: HELP[n] }),
    el("div", {}, ...h.flatMap((x, i) => [i ? ", " : "", c && stave(x) === c ? el("em", { textContent: x }) : x])))) : [el("p", { textContent: "No operation matches." })]));
}
$("find").oninput = listOps; $("initial").onchange = listOps; listOps();
$("symbols").append(...data.symbols.map(([s, g]) => el("tr", {}, el("td", {}, el("code", { textContent: s })), el("td", {}, el("i", { textContent: g.map((x) => x[0].toUpperCase() + x.slice(1)).join(", ") })))));
const withGod = Object.keys(data.godsByStave).sort((a, b) => a.localeCompare(b, "is"));
$("gods").append(...withGod.map((c) => el("tr", {}, el("td", { textContent: label(c) }), el("td", {}, el("i", { textContent: data.godsByStave[c].join(", ") })))));
$("godless").textContent = `No god yet for ${classes.filter((c) => !withGod.includes(c)).join(", ")}: pair two program words there.`;
$("numerals").textContent = data.numerals.map(([n, w]) => `${w} ${n}`).join(", ");
$("nouns").textContent = data.nouns.join(", ");

const first = data.poems.find(([n]) => n === "2024-01a");
src.value = load("src") ?? first[1]; $("input").value = load("input") ?? first[2];
refresh();
