import { analyze, check, compile, kcheck, kwords, spell, stave, unassemble, words } from "./havamal.js";
import data from "./data.js";
import { HELP } from "./help.js";
const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const cap = (x) => x[0].toUpperCase() + x.slice(1);
const label = (c) => c === "V" ? "vowels, j" : c === "k" ? "k, hv" : c;

// --- painting
function paint(target, src, badLines = new Set(), lex = words) {
  const out = document.createDocumentFragment(), ws = lex(src);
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

// --- editors: the poem, and Kjarni beside it in prototype mode. `info` is what hover knows of each word, by where it starts.
const eds = {
  verse: { ta: $("src"), shade: $("paint"), problems: $("problems"), lex: words, key: "src", name: "Hávamál", info: new Map(), trace: {}, breaks: new Set() },
  kjarni: { ta: $("ksrc"), shade: $("kpaint"), problems: $("kproblems"), lex: kwords, key: "kjarni", name: "Kjarni", kjarni: true, info: new Map(), trace: {}, breaks: new Set() },
};
const both = Object.values(eds);
const proto = () => $("proto").checked;
/** the side that Run and Debug act on */
const target = () => proto() && document.querySelector("[name=target]:checked").value === "kjarni" ? eds.kjarni : eds.verse;

function refresh(ed) {
  paint(ed.shade, ed.ta.value, undefined, ed.lex);
  endDebug(); ed.breaks.clear(); hideCard(); ed.info = new Map(); ed.trace = {};
  clearTimeout(ed.timer);
  ed.timer = setTimeout(() => recheck(ed), 150);
  save(ed.key, ed.ta.value); sync(ed);
}
function recheck(ed) {
  const v = ed.ta.value, errs = v.trim() ? (ed.kjarni ? kcheck(v) : check(v)) : [];
  paint(ed.shade, v, new Set(errs.map((e) => e.line)), ed.lex);
  ed.info = new Map((ed.kjarni ? kwords(v) : analyze(v)).map((w) => [w.start, w])); mark(ed);
  const fine = v.trim() ? (ed.kjarni ? "It assembles." : "The metre holds.") : ed.kjarni ? "Write Kjarni here; the guide has a summary." : "Write a poem, or choose an example.";
  ed.problems.replaceChildren(...(errs.length ? errs.map((e) => el("button", { textContent: e.message, onclick: () => goto(ed, e.line) })) : [el("span", { className: "ok", textContent: fine })]));
  if (ed.kjarni) planFor(errs.length || !v.trim() ? undefined : v);
  sync(ed);
}
function sync(ed) { ed.shade.scrollTop = ed.ta.scrollTop; ed.shade.scrollLeft = ed.ta.scrollLeft; }
function goto(ed, line) {
  if (!line) return;
  const ls = ed.ta.value.split("\n"), at = ls.slice(0, line - 1).join("\n").length + (line > 1 ? 1 : 0);
  ed.ta.focus(); ed.ta.setSelectionRange(at, at + ls[line - 1].length);
}
for (const ed of both) { ed.ta.addEventListener("input", () => { if (ed === eds.verse) $("poems").value = ""; refresh(ed); }); ed.ta.addEventListener("scroll", () => sync(ed)); }
const save = (k, v) => { try { localStorage.setItem("havamal." + k, v); } catch { /* storage may be blocked or full; the page still works */ } };
const load = (k) => { try { return localStorage.getItem("havamal." + k); } catch { return null; } };
$("input").addEventListener("input", () => save("input", $("input").value));
$("file").addEventListener("change", async (e) => { const f = e.target.files[0]; if (f) { $("input").value = await f.text(); save("input", $("input").value); } e.target.value = ""; });

// --- the verse plan for the Kjarni program, in a worker: the search can take seconds
let planner;
function planFor(src) {
  planner?.terminate(); planner = undefined;
  const out = $("kplan");
  out.classList.remove("err");
  if (src === undefined) { out.textContent = ""; return; }
  out.textContent = "Planning the verse…";
  const w = planner = new Worker("plan-worker.js", { type: "module" });
  w.onmessage = ({ data: m }) => {
    if (planner !== w) return;
    w.terminate(); planner = undefined;
    const p = m.plan, n = (k, what) => `${k} ${what}${k === 1 ? "" : "s"}`;
    out.textContent = m.error ?? (p.stuck.length ? `Will not alliterate yet: ${p.stuck.map((s) => s.replace(/\((\d+)\)$/, (_, k) => `(${n(+k, "line")})`)).join(", ")}`
      : `Fits in ${n(p.stanzas, "stanza")}${p.parts ? `, with ${n(p.parts, "part")}` : ""}`);
    out.classList.toggle("err", !!m.error || p.stuck.length > 0);
  };
  w.onerror = (e) => { if (planner === w) { planner = undefined; out.textContent = e.message || "The planner could not start."; } };
  w.postMessage(src);
}

// --- what a word does, on hover or F1
const card = $("card");
const SMALL_HELP = {
  map: "maps the next program word over a list", filter: "keeps the elements the next program word answers 1 for", fold: "folds a list with the next program word", scan: "folds a list with the next program word, keeping every step", not: "turns the next program word's answer around",
};
const OPENERS = { ef: "if: the long line is the condition, the full line runs when it is 1", en: "else, when the half before opened with Ef", meðan: "while the long line is 1, run the full line", unz: "until the long line is 1, run the full line", uns: "until the long line is 1, run the full line" };
const show = (ed, start) => { const w = ed.info.get(start); return w ? ed.ta.value.slice(w.start, w.end) : "?"; };
function explain(ed, w) {
  const word = show(ed, w.start).toLowerCase(), named = `“${w.gloss}”`;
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
    case "title": return "the poem's name: the one line that is not verse";
    case "small": return "small word: never counts, does nothing";
    default: return "ornament: outside the staves, does nothing";
  }
}
/** Every word that would do the same: heiti for operations, names for characters, gods and numerals likewise. */
function heitiFor(ed, w) {
  const here = show(ed, w.start).toLowerCase();
  const all = w.part ? [] : w.kind === "op" ? data.ops.find(([n]) => n === w.gloss)?.[1] ?? [] : w.kind === "sym" ? data.symbols.find(([s]) => s === (w.gloss === " " ? "space" : w.gloss === "\n" ? "newline" : w.gloss))?.[1].map(cap) ?? [] : w.kind === "num" ? data.numeralWords[w.gloss] ?? [] : w.kind === "ord" ? data.ordinalWords[w.gloss] ?? [] : w.kind === "god" ? data.godsByStave[stave(here)] ?? [] : w.kind === "mod" && w.gloss ? data.modWords[w.gloss] ?? [] : [];
  return [...new Set(all)].filter((x) => x.toLowerCase() !== here);
}
function verseCard(ed, w) {
  const rows = [], list = (starts) => starts.map((s) => ed.info.get(s)?.kind === "heading" ? "the caller" : show(ed, s)).join(", ");
  const row = (cls, label, starts) => { if (starts.length) rows.push(el("div", { className: cls }, el("span", { textContent: label }), list(starts))); };
  row("c-in", "uses", w.takes); row("c-out", "used by", w.gives);
  row("c-act", w.kind === "mod" ? "acts on" : "under", w.acts);
  if (w.same.length) rows.push(el("div", { className: "c-same" }, el("span", { textContent: "same noun" }), w.same.map((s) => show(ed, s)).join(", ")));
  row("c-stave", "alliterates with", w.staves);
  const others = heitiFor(ed, w), here = stave(show(ed, w.start).toLowerCase());
  if (others.length) rows.push(el("div", { className: "c-heiti" }, el("span", { textContent: "could also be" }), ...others.flatMap((x, i) => [i ? ", " : "", w.staves.length && stave(x.toLowerCase()) === here ? el("em", { textContent: x }) : x])));
  if (w.dead) rows.push(el("div", { className: "c-run" }, el("span", { textContent: "never runs" }), "the poem has halted"));
  return [explain(ed, w), rows];
}

// Kjarni words: what they do, and how the verse would say them, grouped by stave
const SYMS = new Map(data.symbols.map(([s, g]) => [s === "space" ? " " : s === "newline" ? "\n" : s, g.map(cap)]));
function byStave(ws) {
  const g = new Map();
  for (const x of new Set(ws)) { const c = stave(x.toLowerCase()); if (!g.has(c)) g.set(c, []); g.get(c).push(x); }
  return [...g].sort((a, b) => a[0].localeCompare(b[0], "is")).map(([c, xs]) => el("div", { className: "c-heiti" }, el("span", { textContent: label(c) }), xs.join(", ")));
}
const CONTROL = {
  "if(": "if: in verse, a half that opens with Ef. The condition is the long line, then is the full line (1–3 words each). After the second |, the else is the next half, opening with En (up to 6 words).",
  "while(": "while: in verse, a half that opens with Meðan. The condition is the long line, the body the full line (1–3 words each).",
  "until(": "until: in verse, a half that opens with Unz. The condition is the long line, the body the full line (1–3 words each).",
  "|": "separates the condition, then and else", ")": "ends the choice or the loop",
};
function kjarniCard(w) {
  const g = w.gloss;
  switch (w.kind) {
    case "op": return [`${g}: ${HELP[g]}`, byStave(data.ops.find(([n]) => n === g)?.[1] ?? [])];
    case "num": {
      if (data.numeralWords[g]) return [`pushes ${g}`, byStave(data.numeralWords[g])];
      const said = spell(BigInt(g)), parts = [...new Set(said.split(" ").filter((x) => /^\d+$/.test(x)))];
      return [`pushes ${g}. No numeral says it, so the verse says ${said}: ${said.split(" ").length} program words.`, parts.map((n) => el("div", { className: "c-heiti" }, el("span", { textContent: n }), data.numeralWords[n].join(", ")))];
    }
    case "ord": return [`takes element ${g} of a list or text`, byStave(data.ordinalWords[g])];
    case "text":
      if (g.length !== 1) return ["pushes this text; in verse it goes in „…“, outside the metre", []];
      if (SYMS.has(g)) return [`pushes the character ${JSON.stringify(g)}; in verse one of these names in the genitive`, byStave(SYMS.get(g))];
      if (/^[a-zþæöðáéíóúý]$/i.test(g) && !/[cqwxz]/i.test(g)) return [`pushes ${JSON.stringify(g)}; in verse a compound in -rún that starts with ${g.toLowerCase()}, ${g === g.toLowerCase() ? "indefinite (limrún is l)" : "definite (limrúnin is L)"}`, []];
      return [`pushes ${JSON.stringify(g)}; in verse it goes in „…“, outside the metre`, []];
    case "bind": return [`takes the top value and names it ${g}. In verse, the indefinite form of a noun; the noun keeps one stave wherever it stands. Nouns are under Names.`, []];
    case "get": return [`gives back the value named ${g}. In verse, the definite form of its noun.`, []];
    case "call": return [`calls the part ${g}. In verse, any form of the part's noun.`, []];
    case "mod": return [`${SMALL_HELP[g]}. In verse a small word that never counts as a stave, and stands before its word in the same half:`, [el("div", { className: "c-heiti" }, el("span", { textContent: "any stave" }), data.modWords[g].join(", "))]];
    case "ctl": return [CONTROL[g], []];
    case "heading": return [g === "part" ? "starts a part; in verse a heading such as Dómsþáttur, named by a noun" : g === "memo" ? "starts a part that remembers its answers; in verse Dómsþáttur Munins" : g === "main" ? "the main program; optional, and first" : `the part's name; in verse a noun, and its forms call the part`, []];
    case "comment": return ["a comment; the verse has no room for it", []];
    default: return ["not a Kjarni word", []];
  }
}
let shown; // { ed, start } of the word the card is about
function showCard(ed, start, rect) {
  if (shown?.ed === ed && shown.start === start) return;
  hideCard();
  const w = ed.info.get(start);
  if (!w) return;
  shown = { ed, start };
  const [what, rows] = ed.kjarni ? kjarniCard(w) : verseCard(ed, w);
  // a Kjarni number with no numeral of its own runs as several instructions; the trace holds only the first
  const t = ed.kjarni && w.kind === "num" && !data.numeralWords[w.gloss] ? undefined : ed.trace[start];
  if (t) rows.push(el("div", { className: "c-run" }, el("span", { textContent: "first time run" }), [t.took.join("  "), ...(t.gave ? [t.gave.join("  ")] : [])].join(" → ").trim()));
  card.replaceChildren(el("b", { textContent: show(ed, start) }), el("p", { textContent: what }), ...rows);
  card.hidden = false;
  const r = card.getBoundingClientRect();
  // beside the verse if there is room, so that it hides none of the words it marks; otherwise below or above the word
  const beside = Math.max(...[...ed.shade.children].map((x) => x.getBoundingClientRect().right)) + 28;
  if (!ed.kjarni && beside + r.width + 8 <= innerWidth) {
    card.style.left = beside + "px";
    card.style.top = Math.max(8, Math.min(rect.top - 8, innerHeight - r.height - 8)) + "px";
  } else {
    card.style.left = Math.max(8, Math.min(rect.left, innerWidth - r.width - 8)) + "px";
    card.style.top = (rect.bottom + r.height + 10 > innerHeight ? Math.max(8, rect.top - r.height - 8) : rect.bottom + 6) + "px";
  }
  if (ed.kjarni) return;
  const mark = new Map([[start, "h-self"], ...w.staves.map((s) => [s, "h-stave"]), ...w.same.map((s) => [s, "h-same"]), ...w.acts.map((s) => [s, "h-act"]), ...w.gives.map((s) => [s, "h-out"]), ...w.takes.map((s) => [s, "h-in"])]);
  for (const s of ed.shade.querySelectorAll("span span")) if (mark.has(s.start)) s.classList.add(mark.get(s.start));
}
function hideCard() {
  if (shown === undefined) return;
  const { ed } = shown;
  shown = undefined; card.hidden = true;
  for (const s of ed.shade.querySelectorAll("[class*=h-]")) s.classList.remove("h-self", "h-in", "h-out", "h-act", "h-same", "h-stave");
}
const spanWhere = (ed, f) => [...ed.shade.querySelectorAll("span span")].find(f);
const spanAt = (ed, x, y) => spanWhere(ed, (s) => { const r = s.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; });
const spanAtCaret = (ed) => { const c = ed.ta.selectionStart; return spanWhere(ed, (s) => s.start <= c && c <= s.start + s.textContent.length); };
for (const ed of both) {
  let waiting = false;
  ed.ta.addEventListener("mousemove", (e) => {
    if (waiting) return;
    waiting = true;
    requestAnimationFrame(() => {
      waiting = false;
      const hit = e.buttons ? undefined : spanAt(ed, e.clientX, e.clientY);
      if (hit) showCard(ed, hit.start, hit.getBoundingClientRect()); else hideCard();
    });
  });
  ed.ta.addEventListener("mouseleave", hideCard); ed.ta.addEventListener("scroll", hideCard);
  ed.ta.addEventListener("keydown", (e) => {
    if (e.key === "Escape") hideCard();
    if (e.key === "F1") { e.preventDefault(); const hit = spanAtCaret(ed); if (hit) showCard(ed, hit.start, hit.getBoundingClientRect()); }
    if (e.key === "F9") { e.preventDefault(); toggleBreak(ed, spanAtCaret(ed)?.start); }
  });
  ed.ta.addEventListener("click", (e) => { if (e.altKey) toggleBreak(ed, spanAt(ed, e.clientX, e.clientY)?.start); });
}

// --- examples
$("poems").append(el("option", { value: "", textContent: "Choose…" }), ...data.poems.map(([n]) => el("option", { value: n, textContent: n })));
$("poems").addEventListener("change", (e) => {
  const p = data.poems.find(([n]) => n === e.target.value), src = eds.verse.ta;
  if (!p) return;
  const mine = (v, i) => v.trim() && !data.poems.some((x) => x[i] === v);
  if ((mine(src.value, 1) || mine($("input").value, 2)) && !confirm("Replace your poem and input with this example?")) { e.target.value = ""; return; }
  src.value = p[1]; $("input").value = p[2]; save("input", p[2]); src.scrollTop = 0; refresh(eds.verse);
});

// --- running, in workers so that an endless program can be stopped
let workers = [];
function running(on, status) { $("run").disabled = $("agree").disabled = on; $("stop").disabled = !on; if (status !== undefined) $("status").textContent = status; }
function stopAll(status) { for (const w of workers) w.terminate(); workers = []; running(false, status); }
/** Runs one side; `on` has a handler for each kind of message the worker sends. */
function spawn(ed, on) {
  const w = new Worker("worker.js", { type: "module" });
  workers.push(w);
  w.onerror = (e) => on.error(e.message || "The worker could not start.");
  w.onmessage = ({ data: m }) => { for (const k of ["ir", "out", "trace", "error", "done"]) if (m[k] !== undefined) on[k]?.(m[k]); };
  w.postMessage({ src: ed.ta.value, input: $("input").value, kjarni: !!ed.kjarni });
}
function run() {
  if (workers.length) return;
  endDebug();
  const ed = target(), out = $("output"), ran = ed.ta.value;
  out.replaceChildren(); $("irtext").textContent = "";
  running(true, proto() ? `Running ${ed.name}…` : "Running…");
  spawn(ed, {
    ir: (s) => { $("irtext").textContent = s; },
    out: (s) => out.append(s),
    trace: (t) => { if (ed.ta.value === ran) ed.trace = t; },
    error: (m) => { out.append(el("span", { className: "err", textContent: m })); stopAll("Failed"); },
    done: (ms) => stopAll(`Done in ${ms} ms`),
  });
}
/** Runs both sides on the input and says whether they print the same. */
function compare() {
  if (workers.length) return;
  endDebug();
  const out = $("output"); out.replaceChildren();
  running(true, "Comparing…");
  const res = new Map(both.map((ed) => [ed, { out: "", end: undefined }]));
  const settle = () => {
    if ([...res.values()].some((r) => r.end === undefined)) return;
    const [k, v] = [res.get(eds.kjarni), res.get(eds.verse)];
    const lines = (t) => t ? t.replace(/\n$/, "").split("\n") : [];
    const lk = lines(k.out), lv = lines(v.out);
    let i = 0;
    while (i < lk.length && i < lv.length && lk[i] === lv[i]) i++;
    if (k.out === v.out && k.end === v.end) {
      stopAll(`They agree: ${lk.length} line${lk.length === 1 ? "" : "s"}${k.end === "Done" ? "" : ", and the same error"}`);
      out.append(k.out);
      if (k.end !== "Done") out.append(el("span", { className: "err", textContent: k.end }));
      return;
    }
    stopAll("They differ");
    const say = (l, n) => n < l.length ? l[n] : "(no more output)";
    out.append(el("span", { className: "err", textContent: k.out === v.out ? `They print the same ${lk.length} lines, but end differently.\n` : `They differ at line ${i + 1} of the output.\n` }),
      ...(k.out === v.out ? [] : [`Kjarni:  ${say(lk, i)}\nHávamál: ${say(lv, i)}\n`]),
      `\nKjarni ended:  ${k.end}\nHávamál ended: ${v.end}\n`);
  };
  for (const [ed, r] of res) spawn(ed, {
    out: (s) => { r.out += s; },
    error: (m) => { if (r.end === undefined) { r.end = m; settle(); } },
    done: () => { if (r.end === undefined) { r.end = "Done"; settle(); } },
  });
}
$("run").onclick = run; $("stop").onclick = () => stopAll("Stopped"); $("agree").onclick = compare;
addEventListener("keydown", (e) => { if ((e.metaKey || e.ctrlKey) && e.key === "Enter") { e.preventDefault(); run(); } });

// --- debugger: lives in its own worker; `dbg` is the worker, `dbgEd` the side it runs, `at` the word it waits on
let dbg, dbgEd, at, busy = false;
function mark(ed) {
  for (const s of ed.shade.querySelectorAll("span span")) { s.classList.toggle("d-now", ed === dbgEd && s.start === at && at !== undefined); s.classList.toggle("d-break", ed.breaks.has(s.start)); }
  const now = ed.shade.querySelector(".d-now");
  if (now) { // keep the word in sight
    const r = now.getBoundingClientRect(), box = ed.ta.getBoundingClientRect();
    if (r.top < box.top + 20 || r.bottom > box.bottom - 20) { ed.ta.scrollTop += r.top - box.top - box.height / 2; sync(ed); }
  }
}
function drawDebug(v) {
  at = v.word; busy = false;
  $("d-help").hidden = true; $("d-view").hidden = false;
  $("d-where").textContent = v.ended ? `After ${v.steps} words: ${v.ended}` : `After ${v.steps} words; next: ${show(dbgEd, v.word)}`;
  $("d-where").classList.toggle("err", !!v.ended && !["Done", "Halted"].includes(v.ended));
  $("d-stack").replaceChildren(...(v.stacks.length ? v.stacks : [[]]).map((s, n) => el("ol", { className: n ? "outer" : "" }, ...(s.length ? s.map((x) => el("li", { textContent: x })) : [el("li", { className: "none", textContent: "empty" })]))));
  $("d-nouns").replaceChildren(...(v.nouns.length ? v.nouns.map((x) => el("tr", {}, el("td", {}, el("i", { textContent: x.name })), el("td", {}, el("code", { textContent: x.value })), el("td", { textContent: x.shared ? "shared" : "" }))) : [el("tr", {}, el("td", { className: "none", textContent: "none yet" }))]));
  $("d-chain").textContent = v.chain.length ? v.chain.join(" › ") : "the main program";
  $("output").textContent = v.output; $("status").textContent = v.ended ? "" : `Debugging${proto() ? " " + dbgEd.name : ""}`;
  for (const [id, off] of [["d-step", v.ended], ["d-over", v.ended], ["d-go", v.ended], ["d-back", !v.steps]]) $(id).disabled = !!off;
  mark(dbgEd);
}
function startDebug() {
  if (workers.length) return;
  endDebug();
  const ed = target(), errs = ed.kjarni ? kcheck(ed.ta.value) : check(ed.ta.value);
  selectTab("debugger");
  if (errs.length) { $("d-help").textContent = `The ${ed.kjarni ? "Kjarni" : "poem"} does not ${ed.kjarni ? "assemble" : "compile"} yet. ${errs[0].message}`; $("d-help").hidden = false; return; }
  hideCard();
  dbgEd = ed;
  dbg = new Worker("debug-worker.js", { type: "module" });
  dbg.onmessage = ({ data }) => drawDebug(data);
  dbg.onerror = (e) => { endDebug(); $("d-help").textContent = e.message || "The debugger could not start."; };
  busy = true;
  dbg.postMessage({ src: ed.ta.value, input: $("input").value, kjarni: !!ed.kjarni });
  for (const x of both) x.ta.readOnly = true;
  ed.ta.focus();
}
function endDebug() {
  if (!dbg) return;
  dbg.terminate(); dbg = dbgEd = at = undefined; busy = false;
  for (const x of both) x.ta.readOnly = false;
  $("d-view").hidden = true; $("d-help").hidden = false; $("status").textContent = ""; $("d-help").textContent = HELP_TEXT;
  for (const x of both) mark(x);
}
const HELP_TEXT = $("d-help").textContent;
function move(what) {
  if (!dbg || busy) return;
  busy = true;
  const mine = dbg;
  setTimeout(() => { if (dbg === mine && busy) $("d-where").textContent = "Running… End stops it."; }, 200);
  dbg.postMessage({ what, breaks: [...dbgEd.breaks] });
}
$("debug").onclick = startDebug; $("d-end").onclick = endDebug;
$("d-step").onclick = () => move("step"); $("d-over").onclick = () => move("over"); $("d-back").onclick = () => move("back"); $("d-go").onclick = () => move("go");
addEventListener("keydown", (e) => {
  if (!dbg || e.metaKey || e.ctrlKey || e.altKey || (!both.some((x) => x.ta === e.target) && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))) return;
  const what = { s: "step", o: "over", b: "back", c: "go" }[e.key.toLowerCase()];
  if (what) { e.preventDefault(); move(what); } else if (e.key === "Escape") endDebug();
});
/** Only words that run can hold a breakpoint: not gods, ornament, headings, or the openers of a choice. */
const RUNS = { verse: ["op", "sym", "bind", "get", "num", "ord", "text"], kjarni: ["op", "num", "ord", "text", "bind", "get", "call", "mod"] };
function toggleBreak(ed, start) {
  const w = ed.info.get(start);
  if (!w || !(RUNS[ed.kjarni ? "kjarni" : "verse"].includes(w.kind) || (!ed.kjarni && w.kind === "mod" && w.gloss))) return;
  if (!ed.breaks.delete(start)) ed.breaks.add(start);
  mark(ed);
}

// --- prototype mode: Kjarni beside the poem, and a choice of which one runs
function setProto(on) {
  endDebug();
  document.body.classList.toggle("proto", on);
  $("kcol").hidden = $("kbar").hidden = $("target").hidden = $("agree").hidden = !on;
  save("proto", on ? "1" : "");
  if (on) refresh(eds.kjarni); else planFor(undefined);
}
$("proto").onchange = (e) => setProto(e.target.checked);
let made; // the last Kjarni written from the poem: replacing it needs no question
$("tok").onclick = () => {
  const k = eds.kjarni.ta, v = eds.verse.ta.value;
  let text;
  try { text = unassemble(compile(v), v); } catch (e) {
    eds.kjarni.problems.replaceChildren(el("button", { textContent: `The poem does not compile yet. ${e.message}`, onclick: () => goto(eds.verse, e.line) }));
    return;
  }
  if (k.value.trim() && ![made, STARTER, text].includes(k.value) && !confirm("Replace your Kjarni with the poem as Kjarni?")) return;
  k.value = made = text; k.scrollTop = 0; refresh(eds.kjarni);
};
for (const r of document.querySelectorAll("[name=target]")) r.onchange = () => { endDebug(); save("target", r.value); };

// --- reference
function selectTab(id) { for (const x of document.querySelectorAll("[data-tab]")) { x.setAttribute("aria-selected", x.dataset.tab === id); $(x.dataset.tab).hidden = x.dataset.tab !== id; } }
for (const b of document.querySelectorAll("[data-tab]")) b.onclick = () => selectTab(b.dataset.tab);
const classes = [...new Set(data.ops.flatMap(([, h]) => h.map(stave)))].sort((a, b) => a.localeCompare(b, "is"));
$("initial").append(el("option", { value: "", textContent: "anything" }), ...classes.map((c) => el("option", { value: c, textContent: label(c) })));
function listOps() {
  const q = $("find").value.trim().toLowerCase(), c = $("initial").value;
  const rows = data.ops.filter(([n, h]) => (!q || n.includes(q) || HELP[n].toLowerCase().includes(q) || h.some((x) => x.includes(q))) && (!c || h.some((x) => stave(x) === c)));
  $("ops").replaceChildren(...(rows.length ? rows.map(([n, h]) => el("div", { className: "op" }, el("b", { textContent: n }), el("span", { textContent: HELP[n] }),
    el("div", {}, ...h.flatMap((x, i) => [i ? ", " : "", c && stave(x) === c ? el("em", { textContent: x }) : x])))) : [el("p", { textContent: "No operation matches." })]));
}
$("find").oninput = listOps; $("initial").onchange = listOps; listOps();
$("symbols").append(...data.symbols.map(([s, g]) => el("tr", {}, el("td", {}, el("code", { textContent: s })), el("td", {}, el("i", { textContent: g.map(cap).join(", ") })))));
const withGod = Object.keys(data.godsByStave).sort((a, b) => a.localeCompare(b, "is"));
$("gods").append(...withGod.map((c) => el("tr", {}, el("td", { textContent: label(c) }), el("td", {}, el("i", { textContent: data.godsByStave[c].join(", ") })))));
$("godless").textContent = `No god yet for ${classes.filter((c) => !withGod.includes(c)).join(", ")}: pair two program words there.`;
$("numerals").textContent = data.numerals.map(([n, w]) => `${w} ${n}`).join(", ");
$("nouns").textContent = data.nouns.join(", ");

const first = data.poems.find(([n]) => n === "2024-01a");
const STARTER = "; The example 2024-01a in Kjarni. Hover a word to see how the verse says it.\nread lines map: words nums\nzip map: sort\nunpack absdiff sum print halt\n";
eds.verse.ta.value = load("src") ?? first[1]; $("input").value = load("input") ?? first[2];
eds.kjarni.ta.value = load("kjarni") ?? STARTER;
if (load("target") === "kjarni") document.querySelector("[name=target][value=kjarni]").checked = true;
$("proto").checked = load("proto") === "1";
refresh(eds.verse);
setProto(proto());
