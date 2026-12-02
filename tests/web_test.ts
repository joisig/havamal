import { check, compile, PRIMS, run, words } from "../src/havamal.ts";
import { Debugger } from "../src/debug.ts";
import { analyze } from "../src/analyze.ts";
import { HELP } from "../web/help.js";
import data from "../web/data.js";
const eq = (a: unknown, b: unknown, m: string) => { if (a !== b) throw new Error(`${m}: got ${a}, want ${b}`); };
Deno.test("every operation has help and heiti", () => { for (const p of PRIMS) if (!(p in HELP) || !data.ops.some(([n]: any) => n === p)) throw new Error(p); });
Deno.test("the built poems match poems/ and run on their inputs", () => {
  const want: Record<string, string> = { "2024-01a": "3", "2024-01b": "9", "2024-02a": "2", "2025-01a": "2", "2025-04a": "2", "2025-05a": "2", "2025-11a": "3", "2024-10a": "1", "2020-15a": (() => { const l = [1, 2, 1]; while (l.length < 2020) { const p = l.slice(0, -1).lastIndexOf(l.at(-1)!); l.push(p < 0 ? 0 : l.length - 1 - p); } return String(l[2019]); })(), disablot: "1,3,3,5,9", hamskipti: "9" };
  for (const [n, src, input] of data.poems as string[][]) { eq(src, Deno.readTextFileSync(new URL(`../poems/${n}.mal`, import.meta.url)), n); const o: string[] = []; run(compile(src), input, (s) => o.push(s)); eq(o.join(), want[n], n); eq(check(src).length, 0, n); }
});
Deno.test("check reports every bad line; words cover the source", () => {
  const src = (data.poems as string[][]).find((p) => p[0] === "2024-01a")![1], bad = src.replace("tvinna", "tvista").replace("safnar", "mælir");
  eq(check(bad).map((e) => e.line).join(), "4,10", "lines");
  for (const w of words(src)) if (/\s/.test(src.slice(w.start, w.end))) throw new Error("span");
});
const poem = (n: string) => (data.poems as string[][]).find((p) => p[0] === n)![1];
const look = (n: string) => { const src = poem(n), ws = analyze(src), t = (s: number) => { const w = ws.find((x) => x.start === s)!; return src.slice(w.start, w.end).toLowerCase(); }; return (word: string, k: "takes" | "gives" | "acts" | "same" | "staves", nth = 0) => ws.filter((w) => t(w.start) === word)[nth][k].map(t).sort().join(","); };
Deno.test("analysis links words by what they pass on", () => {
  const a = look("2024-01a");
  eq(a("hendingar", "takes"), "heyri", "lines"); eq(a("hendingar", "gives"), "hverrar,orð", "lines feed the map and, one by one, its word"); eq(a("hverrar", "acts"), "orð", "map acts"); eq(a("greinir", "takes"), "greiðir", "absdiff"); eq(a("safnar", "gives"), "kveður", "sum to print"); eq(a("kvasi", "takes"), "", "god"); eq(a("kvasi", "staves"), "kveður", "staves"); eq(a("sá", "staves"), "", "small");
  eq(look("2024-01b")("gullinu", "same"), "gull", "noun"); eq(look("2024-01b")("dóm", "same"), "dómsþáttur", "part");
  eq(look("2024-01b")("geymir", "takes"), "dómsþáttur", "a part's first word takes from the caller");
});
Deno.test("analysis handles every poem, broken poems and recursion", () => {
  for (const [n, src] of data.poems as string[][]) { const ws = analyze(src); for (const w of ws) if (w.kind === "op" && !w.dead && !w.takes.length && !w.gives.length && !["drop", "halt"].includes(w.gloss!)) throw new Error(`${n}: ${src.slice(w.start, w.end)} is linked to nothing`); analyze(src.slice(0, src.length / 2)); }
  eq(analyze("").length, 0, "empty");
});
Deno.test("trace records the first values", () => {
  const src = poem("2024-01a"), trace: any = {}; run(compile(src), "7 2\n1 9\n", () => {}, trace);
  const t = trace[src.indexOf("greinir")]; eq(t.took.join("|") + ">" + t.gave!.join(), "[1, 7]|[2, 9]>[1, 2]", "greinir");
});
Deno.test("analysis: branches share what they take; a heading may come first", () => {
  const simple = (body: string) => `Dómsþáttur\n\n${body}`;
  const src = simple("Geymir sá best\n er gleymir fáu,\ngeymir maðr og gleymir;\ngeymir sá best\n er gleymir fáu,\ngeymir maðr og gleymir.");
  const w = analyze(src).find((x) => src.slice(x.start, x.end) === "Geymir")!;
  eq(w.takes.join(), "0", "takes from the heading at 0");
});
Deno.test("analysis: both branches of an if use the same incoming value", () => {
  // 5, 4 and 3 are on the stack; the part pops a flag, then either branch negates one value; print must then show the part's result
  const src = `Fimm á gumi
   en fjögur maðr,
þrír eru nú Þökk;
dómi skal
   Dellingr ráða,
birtir Baldr hið sanna.

Dómsþáttur

Ef átta er ellefu
   jafn,
hafnar Heimdallr því;
en hafnar fljótt
   Heimdallr því,
hafnar Heimdallr aftur.
`;
  const ws = analyze(src), t = (s: number) => { const w = ws.find((x) => x.start === s)!; return src.slice(w.start, w.end).toLowerCase(); }, call = ws.find((w) => t(w.start) === "dómi")!;
  eq(check(src).map((e) => e.message).join(), "", "compiles");
  eq(call.takes.map(t).join(), "þrír", "the part takes only the top value"); eq(ws.find((w) => t(w.start) === "birtir")!.takes.map(t).join(), "dómi", "and gives one");
});
Deno.test("analysis: a condition may take its flag from the caller", () => {
  // the condition drops one value and tests the next, so the part takes two and, after the branches, gives none
  const src = `Fimm á gumi
   en fjögur maðr,
þrír eru nú Þökk;
dómi skal
   Dellingr ráða,
birtir Baldr hið sanna.

Dómsþáttur

Ef týnir hann
   Tý úr fjarska,
geymir maðr og gleymir;
neitar sá glaðr
   er neitar aftur,
hafnar Heimdallr öllu.
`;
  const ws = analyze(src), t = (s: number) => { const w = ws.find((x) => x.start === s)!; return src.slice(w.start, w.end).toLowerCase(); };
  eq(check(src).map((e) => e.message).join(), "", "compiles");
  eq(ws.find((w) => t(w.start) === "dómi")!.takes.map(t).join(), "þrír,fjögur,fimm", "flag and operand, then the value the rest negates");
});
Deno.test("Kjarni text: assembles, and holds to the limits of verse", async () => {
  const { assemble } = await import("../src/kjarni.ts");
  const out = (k: string, input = "") => { const o: string[] = []; run(assemble(k), input, (s) => o.push(s)); return o.join(); };
  eq(out("2024 print 13 print 5 f() print part f: >x if( $x 5 eq | 1 | 0 )"), "2024,13,1", "numbers and choice");
  eq(out('read ints map: f() fold: add print part f: 2 mul', "1 2 3"), "12", "modifiers");
  eq(out("3 while( dup 0 gt | dup print f() ) part f: 1 sub"), "3,2,1", "loop");
  for (const bad of ['"42 print', '1 print "', "if( 1 2 3 4 | 1 )", "nosuch", "f()", "$x", "if( 1 | 1", "map: if( 1 | 1 )", "if( 1 | 300 4 )"]) { let ok = false; try { assemble(bad); } catch { ok = true; } eq(ok, true, bad); }
  for (const e of Deno.readDirSync(new URL("../kjarni/", import.meta.url))) assemble(Deno.readTextFileSync(new URL(`../kjarni/${e.name}`, import.meta.url)));
});
Deno.test("2020 programs hold beyond one input", async () => {
  const { assemble } = await import("../src/kjarni.ts");
  const out = (f: string, input: string) => { const o: string[] = []; run(assemble(f.includes(" ") ? f : Deno.readTextFileSync(new URL(`../kjarni/2020-${f}.k`, import.meta.url))), input, (s) => o.push(s)); return o.join(); };
  eq(out("9007199254740993 print", ""), "9007199254740993", "wide literal");
  eq(out("13", "10\n5,7\n").split(",")[0], "0", "a bus leaving on arrival");
  const say = (l: number[], end: number) => { l = [...l]; while (l.length < end) { const p = l.slice(0, -1).lastIndexOf(l.at(-1)!); l.push(p < 0 ? 0 : l.length - 1 - p); } return String(l[end - 1]); };
  for (const l of [[1, 2, 1], [5], [0, 3, 6], [2, 2]]) eq(out("15a", l.join(",") + "\n"), say(l, 2020), l.join());
  // the rules fit columns {1}, {2,3} and {1,2}, so they are columns 1, 3 and 2; only the second departs
  eq(out("16", "first: 1-1 or 1-1\ndeparture x: 2-3 or 2-3\nthird: 1-2 or 1-2\n\nyour ticket:\n5,6,7\n\nnearby tickets:\n1,2,3\n1,2,9\n"), "9,7", "16");
});
Deno.test("debugger: steps, steps over, goes back, breaks, and ends like a run", () => {
  for (const [name, src, input] of data.poems as string[][]) {
    const o: string[] = []; run(compile(src), input, (s) => o.push(s));
    const d = new Debugger(src, input); let n = 0;
    while (!d.view().ended && n++ < 200000) d.step();
    eq(d.view().output.trim(), o.join("\n"), name);
  }
  const src = poem("2024-01b"), input = "1 2\n2 2\n", at = (w: string) => src.indexOf(w), d = new Debugger(src, input), done = () => d.go();
  eq(d.view().word, 0, "starts on the first word"); eq(d.view().stacks[0].length, 0, "empty stack");
  d.step(); eq(d.view().stacks[0].join(), '"1 2\\n2 2\\n"', "read"); d.step(); eq(d.view().stacks[0].join(), '["1 2", "2 2"]', "lines");
  eq(d.view().word, at("hverrar"), "a modifier is a word"); d.over(); done(); eq(d.view().stacks[0][0], '[["1", "2"], ["2", "2"]]', "over a map"); eq(d.view().word, at("tölur"), "then the next word");
  d.back(); done(); eq(d.view().word, at("hverrar"), "back over it"); d.back(); done(); eq(d.view().word, at("línur"), "back one more");
  d.to(new Set([at("efla") < 0 ? at("eflir") : at("efla")])); done();
  const v = d.view(); eq(v.word, at("eflir"), "break in a part"); eq(v.chain.join(), "map 1/2,dómur", "chain"); eq(v.stacks.length, 2, "inner and outer stack"); eq(v.stacks[0].join(), "0,1", "stack in the part, top first"); eq(v.nouns.map((x) => x.name + x.value + x.shared).join(), "gull[2, 2]true", "nouns");
  d.to(new Set()); done(); eq(d.view().ended, "Halted", "ends"); d.back(); done(); eq(d.view().word, at("eflir"), "back from the end");
  const bad = new Debugger(src, "x"); bad.to(new Set()); bad.go(); eq(bad.view().ended?.includes("ekki tala"), true, "error");
});
Deno.test("the page's scripts parse", () => {
  // Function cannot hold import statements, so those lines are dropped; everything else must be sound
  for (const f of ["app.js", "worker.js", "debug-worker.js", "plan-worker.js", "help.js"]) new Function(Deno.readTextFileSync(new URL(`../web/${f}`, import.meta.url)).replace(/^import .*$/gm, "").replace(/^export (default )?/gm, ""));
});
Deno.test("debugger keeps the stack when a poem ends by itself", () => {
  const d = new Debugger("Fimm á gumi\n en fjögur maðr,\nþrír eru nú Þökk;\nnú er hundrað\n Heimdalli fært,\nengu trúir Óðinn meir.", "");
  d.to(new Set()); d.go();
  eq(d.view().ended, "Done", "ended"); eq(d.view().stacks[0].join(), "0,100,3,4,5", "stack");
});
Deno.test("every listed god is a no-op with the stave it is listed under", async () => {
  const { stave } = await import("../src/havamal.ts");
  for (const [c, gods] of Object.entries(data.godsByStave as Record<string, string[]>)) for (const g of gods) { eq(stave(g.toLowerCase()), c, g); eq(words(g)[0].kind, "god", g); eq(gods.filter((x) => x === g).length, 1, g + " listed once"); }
  const all = Object.values(data.godsByStave as Record<string, string[]>).flat();
  for (const g of ["Óðinn", "Týr", "Þór", "Baldur", "Loki", "Huginn", "Muninn", "Mjölnir", "Kvasir", "Dvalinn"]) eq(all.includes(g), true, g);
});
Deno.test("Kjarni prototype: positions, lines, main:, token kinds and the plan", async () => {
  const { assemble, kcheck, kwords, spell } = await import("../src/kjarni.ts");
  const { plan } = await import("../src/plan.ts");
  const src = "main:\n; a comment\nread lines map: #2 57 f()\npart f: >x $x \"ab\" drop if( 1 | 2 | 3 )\n";
  const p = assemble(src), at = (t: string) => src.indexOf(t);
  eq(p.main.map((i) => i.at).join(), [at("read"), at("lines"), at("map:"), at("57"), undefined, undefined, at("f()")].join(), "each token's first instruction knows where it starts");
  eq((p.main[2] as { body: { at?: number }[] }).body[0].at, at("#2"), "the word under a prefix");
  eq(p.parts.f.at(-1)!.at, undefined, "control has no place to stop");
  eq(spell(57n), "50 7 add", "spell");
  const ks = kwords(src), kind = (t: string) => ks.find((w) => w.start === at(t))?.kind;
  eq(["main:", "; a comment", "read", "#2", "57", "f()", "map:", ">x", "$x", '"ab"', "if(", "|", "part"].map(kind).join(), "heading,comment,op,ord,num,call,mod,bind,get,text,ctl,ctl,heading", "kinds");
  for (const w of ks) if (/\s/.test(src.slice(w.start, w.end).replace(/^; a comment$/, ""))) throw new Error("span");
  eq(kcheck(src).length, 0, "sound");
  eq(kwords("1 >tala-á $tala-á print").map((w) => w.kind).join(), "num,bind,get,op", "nouns named as the assembler takes them");
  eq(kcheck("read\nlines\nnosuch print").map((e) => e.line).join(), "3", "an error says its line");
  eq(kcheck('read\n"ab\nprint')[0].line, 2, "a quote stays on its line");
  eq(kcheck("read main:").length, 1, "main: only first");
  eq(kcheck("; x\nread f()")[0].line, 2, "a missing part says where it is called");
  const d = new Debugger(src, "ab\ncd\n", true);
  eq(d.view().word, at("read"), "the debugger starts on the first Kjarni word"); d.step(); eq(d.view().word, at("lines"), "and steps by tokens");
  d.to(new Set([at("$x")])); d.go(); eq(d.view().word, at("$x"), "breaks inside a part");
  const r = plan(assemble("read lines nums freq map: reverse sort reverse 3 take map: #2 fold: mul print"), data as any);
  eq(`${r.stanzas} ${r.parts} ${r.stuck.length}`, "2 0 0", "the plan");
});
Deno.test("every poem as Kjarni assembles to the same program", async () => {
  const { assemble, unassemble } = await import("../src/kjarni.ts");
  const { dump } = await import("../src/havamal.ts");
  for (const [n, src] of data.poems as string[][]) { const p = compile(src), k = unassemble(p, src); eq(dump(assemble(k)), dump(p), n); eq(k.split("\n").some((l) => l.length > 90), false, `${n}: one line of Kjarni per line of verse`); }
  eq(unassemble(assemble("1 >kýr kýr() part kýr: 2 print")), "1 >kýr kýr()\n\npart kýr:\n2 print\n", "part names in Icelandic");
});
Deno.test("a poem may open with § and its name, and nowhere else", async () => {
  const { unassemble } = await import("../src/kjarni.ts");
  const src = poem("2024-01a"), named = "\n  § Hávamál 5, or: Heyri\n" + src, o: string[] = [];
  run(compile(named), "1 2\n3 4\n", (s) => o.push(s)); eq(o.join(), "2", "runs");
  eq(check(named).length, 0, "the metre holds"); eq(check("§ a\n\n" + src).length, 0, "a blank line after it");
  eq(check(src.replace("Greiðir", "§ b\nGreiðir"))[0]?.message.includes("fyrstu línu"), true, "§ later is an error");
  const w = words(named); eq(w[0].kind, "title", "kind"); eq(named.slice(w[0].start, w[0].end), "§ Hávamál 5, or: Heyri", "span"); eq(w[1].kind, "op", "then the verse");
  const a = analyze(named), heyri = a.find((x) => named.slice(x.start, x.end) === "Heyri")!; eq(heyri.staves.map((s) => named.slice(s, s + 9)).join(), "hendingar", "staves still pair by line");
  const d = new Debugger(named, "1 2\n"); eq(d.view().word, named.indexOf("Heyri sá"), "debugger starts at the verse");
  eq(unassemble(compile(named), named).split("\n")[0], "; § Hávamál 5, or: Heyri", "Kjarni keeps the name as a comment");
});
