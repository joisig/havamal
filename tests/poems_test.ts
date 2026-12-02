// Each poem against an independent oracle on random inputs, plus metre rejections.
import { compile, dump, PMap, PRIMS, run, stave } from "../src/havamal.ts";
import lex from "../src/lexicon.json" with { type: "json" };
const eq = (a: unknown, b: unknown, m: string) => { if (a !== b) throw new Error(`${m}: got ${a}, want ${b}`); };
const poem = (n: string) => Deno.readTextFileSync(new URL(`../poems/${n}.mal`, import.meta.url));
const exec = (src: string, inp: string) => { const o: string[] = []; run(compile(src), inp, (s) => o.push(s)); return o.join("\n"); };
let seed = 7; const rnd = (n: number) => (seed = (seed * 1103515245 + 12345) & 0x7fffffff, (seed >> 8) % n);
const times = <T>(n: number, f: () => T) => Array.from({ length: n }, f);
const cases: Record<string, () => [string, number]> = {
  "2024-01a": () => { const r = times(40, () => [rnd(99), rnd(99)]), s = (i: number) => r.map((x) => x[i]).sort((a, b) => a - b); const b = s(1); return [r.map((x) => x.join("   ")).join("\n") + "\n", s(0).reduce((t, x, i) => t + Math.abs(x - b[i]), 0)]; },
  "2024-01b": () => { const r = times(40, () => [rnd(20), rnd(20)]); return [r.map((x) => x.join("   ")).join("\n") + "\n", r.reduce((t, x) => t + x[0] * r.filter((y) => y[1] === x[0]).length, 0)]; },
  "2024-02a": () => {
    const r = times(60, () => { let v = 50; const up = rnd(2) ? 1 : -1; return times(5, () => v += up * (rnd(9) ? 1 + rnd(3) : rnd(6) - 1)); });
    const ok = (l: number[]) => { const d = l.slice(1).map((x, i) => x - l[i]); return d.every((x) => x >= 1 && x <= 3) || d.every((x) => x <= -1 && x >= -3); };
    return [r.map((x) => x.join(" ")).join("\n") + "\n", r.filter(ok).length];
  },
  "2025-01a": () => { let p = 50, c = 0; const r = times(400, () => { const left = rnd(2), n = rnd(250); p = (((p + (left ? -n : n)) % 100) + 100) % 100; if (!p) c++; return (left ? "L" : "R") + n; }); return [r.join("\n") + "\n", c]; },
  "2025-04a": () => {
    const w = 11, h = 8, g = times(h, () => times(w, () => rnd(3) ? "@" : ".").join("")); let c = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (g[y][x] === "@") { let n = -1; for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) if (g[y + a]?.[x + b] === "@") n++; if (n < 4) c++; }
    return [g.join("\n") + "\n", c];
  },
  "2024-10a": () => {
    const w = 9, g = times(w, () => times(w, () => 0)); let v = rnd(10);
    for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) g[y][x] = rnd(4) ? (v = (v + 1) % 10) : (v = rnd(10)); // runs, so that trails exist
    const at = (y: number, x: number) => g[y]?.[x] ?? -9, ends = (y: number, x: number, s: Set<string>): Set<string> => { if (at(y, x) === 9) s.add(`${y},${x}`); else for (const [a, b] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) if (at(y + a, x + b) === at(y, x) + 1) ends(y + a, x + b, s); return s; };
    let t = 0; g.forEach((r, y) => r.forEach((c, x) => { if (c === 0) t += ends(y, x, new Set()).size; }));
    return [g.map((r) => r.join("")).join("\n") + "\n", t];
  },
  "2025-11a": () => {
    // layered DAG, wide enough that unmemoised search would be exponential
    const layers = [["you"], ...times(30, () => 0).map((_, i) => ["a", "b", "c"].map((c) => c + i)), ["out"]], ways: Record<string, number> = { out: 1 }, ls: string[] = [];
    for (let i = layers.length - 2; i >= 0; i--) for (const n of layers[i]) { const to = layers[i + 1].filter((_, j) => j === 0 || rnd(2)); ways[n] = to.reduce((t, x) => t + ways[x], 0); ls.push(`${n}: ${to.join(" ")}`); }
    return [ls.join("\n") + "\n", ways.you];
  },
  "2025-05a": () => { const r = times(6, () => { const a = rnd(300); return [a, a + rnd(40)]; }), q = times(50, () => rnd(360)); return [r.map((x) => x.join("-")).join("\n") + "\n\n" + q.join("\n") + "\n", q.filter((x) => r.some(([a, b]) => a <= x && x <= b)).length]; },
};
for (const [n, f] of Object.entries(cases)) Deno.test(n, () => { for (let i = 0; i < 50; i++) { const [inp, want] = f(); eq(exec(poem(n), inp), String(want), n); } });
const rejects = (src: string, part: string) => { try { compile(src); } catch (e) { if ((e as Error).message.includes(part)) return; throw e; } throw new Error(`accepted: ${part}`); };
const base = poem("2024-01a");
Deno.test("metre is enforced", () => {
  rejects(base.replace("safnar", "mælir"), "stuðlar ekki");
  rejects(base.replace("tvinna", "tvista"), "óþekkt orð ber staf");
  rejects(base.replace("Kvasi treystir,", "Loki treystir,"), "stuðlar ekki");
  rejects(base.replace("Sif ann þeim er safnar", "Sif ann Sifjar þá"), "eitt goð");
  rejects(base.replace("þó mun Dvalinn deyja.", ""), "sex línur");
});
Deno.test("every lexicon op is implemented", () => { for (const t of Object.values(lex.words)) if (t[0] === "op" && !PRIMS.includes(String(t[1]))) throw new Error(String(t[1])); });
Deno.test("stave classes", () => { eq(stave("hver"), stave("kona"), "hv=k"); eq(stave("jörð"), stave("ás"), "j=V"); eq(stave("skip") === stave("safna"), false, "sk"); });
Deno.test("a literal does not take a pending modifier", () => {
  const p = compile("Heyrðu, Huginn,\n hermdu eftir,\nekki „x“ jafn skal Óðinn vera;\nbirtu það öllum,\n Baldur hinn góði,\nþá skal Dvalinn deyja.");
  eq(p.main.slice(2, 4).map((i) => i.op).join(), "text,not", "order");
});
Deno.test("decomposed accents compile, numerals inflect, dangling modifiers are rejected", () => {
  for (const n of Object.keys(cases)) { const [inp, want] = cases[n](); eq(exec(poem(n).normalize("NFD"), inp), String(want), n); }
  eq(String((lex.words as any)["núlli"]), "num,0", "núlli");
  rejects(base.replace("Sif ann þeim er safnar", "Sif ann þeim er safnar hver"), "smáorð vísar á ekkert");
});
const loop = `Fimm skaltu þá
   Frey gefa,
geyma skaltu og gleyma;
unz þú endurtakir engu
   hið jafna,
dagur er Dellingi.

Dags þáttur

Eitt skal nú
   Óðni gefa,
draga skal Dvalinn;
geymdu það hjá
   Gunnlöðu,
birta skal Baldur það.
`.replace("Gunnlöðu", "Gunnlöð");
Deno.test("until, while and else", () => {
  const meðan = loop.replace("unz þú", "meðan þú").replace("hið jafna", "ekki hið jafna");
  eq(exec(loop, ""), "4\n3\n2\n1\n0", "unz"); eq(exec(meðan, ""), "4\n3\n2\n1\n0", "meðan");
  eq(dump(compile(loop)).includes("until"), true, "dump unz"); eq(dump(compile(meðan)).includes("until"), false, "dump meðan");
  const branch = (n: string) => `${n}\ngeyma skaltu og gleyma;\nendurtaktu\n hjá Óðni,\ngeyma skaltu og gleyma.

Ef þú endurtakir engu
   hið jafna,
„já“ skal birta Baldur;
en „nei“ skal birta
   Baldur hinn góði,
þá skal Dvalinn deyja.`;
  eq(exec(branch("Núll skal nú\n Njörður eiga,"), ""), "já", "then"); eq(exec(branch("Fimm skaltu þá\n Frey gefa,"), ""), "nei", "else");
});
Deno.test("filter, scan and fold", () => {
  const ops = (body: any[]) => { const o: string[] = []; run({ main: [{ op: "num", n: 1n }, { op: "num", n: 4n }, { op: "prim", name: "range" }, ...body, { op: "prim", name: "print" }], parts: {}, memo: [] }, "", (s) => o.push(s)); return o.join(); };
  eq(ops([{ op: "fold", body: [{ op: "prim", name: "sub" }] }]), "-8", "fold");
  eq(ops([{ op: "scan", body: [{ op: "prim", name: "add" }] }]), "1 3 6 10", "scan");
  eq(ops([{ op: "filter", body: [{ op: "num", n: 2n }, { op: "prim", name: "gt" }] }]), "3 4", "filter");
});
Deno.test("literals are not normalized", () => {
  const p = compile("Heyrðu, Huginn,\n hermdu eftir,\n„e\u0301“ jafn skal Óðinn vera;\nbirtu það öllum,\n Baldur hinn góði,\nþá skal Dvalinn deyja.");
  eq(p.main.flatMap((i) => i.op === "text" ? [i.s] : [])[0], "e\u0301", "literal");
});
Deno.test("symbols: genitive names, letter runes, no-ops otherwise", () => {
  const texts = (src: string) => compile(src).main.flatMap((i) => i.op === "text" ? [i.s] : []).join("");
  const st = (full: string) => `Heyri sá er kann\n hendingar fornar,\n${full};\nbirtir sá margt\n er Baldri treystir,\nþó mun Dvalinn deyja.`;
  eq(texts(st("hendingar skal Hárbarðs höggva")), "-", "genitive"); eq(texts(st("hendingar skal Hárbarðr höggva")), "", "nominative");
  eq(texts(st("heyri nú hugrún Baldrs")), "h", "rune"); eq(texts(st("heyri nú hugrúnin Baldrs")), "H", "upper");
});
const ir = (body: any[], parts: any = {}, memo: string[] = []) => { const o: string[] = []; run({ main: [...body, { op: "prim", name: "print" }], parts, memo }, "", (s) => o.push(s)); return o.join(); };
const pr = (...n: string[]) => n.map((name) => ({ op: "prim", name }));
const n = (...v: number[]) => v.map((x) => ({ op: "num", n: BigInt(x) }));
Deno.test("maps are persistent", () => {
  const a = new PMap(), b = a.with("x", ["x", 1n]), c = b.with("x", ["x", 2n]), d = b.with("y", ["y", 3n]);
  eq([a, b, c, d, b, a].map((m) => [...m.entries().values()].map((e) => e.join("")).join("+")).join("|"), "|x1|x2|x1+y3|x1|", "versions");
  eq(ir([...pr("map"), ...n(7, 8), ...pr("put"), ...n(7, 9), ...pr("put"), ...n(7), ...pr("index")]), "9", "put/index");
  eq(ir([...pr("map"), ...n(7, 5), ...pr("getor")]), "5", "getor");
  eq(ir([...n(1, 4), ...pr("range", "set"), ...n(2), ...pr("delete", "keys")]), "1 3 4", "set/delete/keys");
  eq(ir([{ op: "text", s: "ab\ncd" }, ...pr("lines", "grid"), ...n(2, 1), ...pr("pair", "index")]), "c", "grid");
  eq(ir([...n(2, 3), ...pr("pair", "n4", "count")]), "4", "n4"); eq(ir([...n(2, 3), ...pr("pair", "n8", "count")]), "8", "n8");
});
Deno.test("a part updates nouns the main program binds; its own nouns stay local; memo parts are pure", () => {
  const shared = { op: "bind", name: "gull", where: "shared" }, get = { op: "get", name: "gull", where: "shared" };
  eq(ir([...n(1), shared, { op: "call", name: "f" }, get], { f: [...n(9), shared] }), "9", "shared");
  const poem = (head: string, l: string) => `Fimm á gumi\n en fleygir þeim,\ngeymir maðr og gleymir;\nátta á maðr,\n orm mun hann vega,\nöngull Óðins bíður.\n\n${head}\n\n${l}\n Óðni til lofs,\ngeymir maðr og gleymir;\ngeymir sá best\n er gleymir fáu,\ntvöfaldar sá er týnir.`;
  compile(poem("Önglaþáttur", "Orm skal reisa"));
  rejects(poem("Önglaþáttur Munins", "Orm skal reisa"), "má engu breyta");
  rejects(poem("Önglaþáttur", "Úlfinn skal reisa"), "óbundið heiti");
});
Deno.test("mixed keys enumerate, neighbours trap on overflow, memo arguments are keys", () => {
  eq(ir([...pr("empty"), { op: "text", s: "a" }, ...pr("append"), ...n(2), ...pr("append", "set", "keys")]), "2 a", "mixed");
  const traps = (f: () => unknown) => { try { f(); } catch (e) { if ((e as Error).name === "Error") return; throw e; } throw new Error("no trap"); };
  traps(() => ir([{ op: "num", n: 2n ** 63n - 1n }, ...n(1), ...pr("pair", "n4")]));
  traps(() => ir([...pr("map"), { op: "call", name: "f" }], { f: [] }, ["f"]));
});
Deno.test("pow", () => {
  for (const [a, b, r] of [[1, 100, "1"], [0, 100, "0"], [0, 0, "1"], [-1, 101, "-1"], [-1, 100, "1"], [-2, 63, "-9223372036854775808"], [3, 4, "81"]] as [number, number, string][]) eq(ir([...n(a, b), ...pr("pow")]), r, `${a}^${b}`);
});
Deno.test("none and any check every element", () => {
  for (const op of ["none", "any"]) for (const l of [[1, 2], [2, 1]]) { let ok = false; try { ir([...n(...l), ...pr("pair", op)]); } catch { ok = true; } eq(ok, true, `${op} ${l}`); }
  eq(ir([...n(1, 0), ...pr("pair", "any")]) + ir([...n(0, 0), ...pr("pair", "none")]), "11", "values");
});
Deno.test("blank-line runs separate sections once; every map form but hvort maps", () => {
  eq(ir([{ op: "text", s: "\n\na\nb\n\n \n\nc\n\n" }, ...pr("sections", "count")]), "2", "sections");
  for (const w of ["hvors", "hvorra", "hvers", "hver", "hvort"]) eq(compile(base.replace("hvorri", w)).main.some((i) => i.op === "map" && JSON.stringify(i).includes("sort")), w !== "hvort", w);
});
Deno.test("sections keep trailing spaces on content lines", () => {
  eq(ir([{ op: "text", s: "a \n\nb \n \n" }, ...pr("sections", "last", "count")]), "2", "last"); eq(ir([{ op: "text", s: "a \n\nb " }, ...pr("sections", "last", "count")]), "2", "no newline");
});
const trapped = (f: () => unknown, what: string) => { try { f(); } catch { return; } throw new Error(`no trap: ${what}`); };
const tx = (s: string) => ({ op: "text", s });
Deno.test("ints, take and skip", () => {
  eq(ir([tx("p=3,-4 v=-2,10 a-5 3-5"), ...pr("ints")]), "3 -4 -2 10 5 3 5", "ints");
  eq(ir([tx("1,2\n-3"), ...pr("lines", "ints", "flatten", "sum")]), "0", "elementwise");
  eq(ir([tx("abcd"), ...n(1), ...pr("take")]) + ir([tx("abcd"), ...n(1), ...pr("skip")]), "abcd", "text");
  eq(ir([...n(1, 5), ...pr("range"), ...n(2), ...pr("skip"), ...n(2), ...pr("take")]), "3 4", "list");
  trapped(() => ir([tx("ab"), ...n(3), ...pr("take")]), "take past the end"); trapped(() => ir([tx("ab"), ...n(-1), ...pr("skip")]), "negative");
});
Deno.test("bits", () => {
  eq(["xor", "band", "bor"].map((o) => ir([...n(12, 10), ...pr(o)])).join(), "6,8,14", "xor band bor");
  eq(ir([...n(99, 7), ...pr("xor"), ...n(7), ...pr("xor")]), "99", "hamskipti twice"); eq(ir([...n(3, 4), ...pr("shl")]) + ir([...n(-9, 1), ...pr("shr")]), "48-5", "shifts");
  trapped(() => ir([...n(1, 63), ...pr("shl")]), "overflow"); eq(ir([...n(1, 62), ...pr("shl")]), String(2n ** 62n), "top bit");
});
Deno.test("dísir: smallest first, persistent, against sorting", () => {
  const vs = times(300, () => [rnd(50), rnd(50)]);
  const push = vs.flatMap(([a, b]) => [...n(a, b), ...pr("pair", "enqueue")]);
  const drain = times(300, () => [...pr("dequeue"), { op: "bind", name: "x", where: "shared" }, { op: "get", name: "x", where: "shared" }, ...pr("print")]).flat();
  const o: string[] = []; run({ main: [...pr("queue"), ...push, ...drain, ...pr("count", "print")] as any, parts: {}, memo: [] }, "", (s) => o.push(s));
  eq(o.join("|"), [...vs].sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((v) => v.join(" ")).join("|") + "|0", "order");
  eq(ir([...pr("queue"), ...n(2), ...pr("enqueue", "dup"), ...n(1), ...pr("enqueue", "drop", "dequeue", "swap", "drop")]), "2", "persistent");
  trapped(() => ir(pr("queue", "dequeue")), "empty"); trapped(() => ir([...pr("queue"), ...n(1), ...pr("enqueue"), tx("a"), ...pr("enqueue")]), "mixed");
});
Deno.test("recursion is limited by memory, tail calls by nothing, and runaway recursion traps", () => {
  const f = (after: any[]) => ({ f: [{ op: "if", cond: [...pr("dup"), ...n(0), ...pr("eq")], then: [], else: [...n(1), ...pr("sub"), { op: "call", name: "f" }, ...after] }] });
  eq(ir([...n(200000), { op: "call", name: "f" }], f([...n(1), ...pr("add")])), "200000", "200k deep"); eq(ir([...n(3000000), { op: "call", name: "f" }], f([])), "0", "tail");
  eq(ir([...n(100000), { op: "call", name: "f" }], { f: [{ op: "if", cond: [...pr("dup"), ...n(0), ...pr("eq")], then: [], else: [...n(1), ...pr("sub"), { op: "call", name: "f" }, ...n(1), ...pr("add")] }] }, ["f"]), "100000", "memo");
  try { ir([{ op: "call", name: "f" }], { f: [{ op: "call", name: "f" }, ...n(1)] }); throw new Error("no trap"); } catch (e) { eq((e as Error).message, "of djúp endurkvæmni", "runaway"); }
});
Deno.test("a part reads nouns from its caller, checked at compile time", () => {
  const own = (op: string, where: string) => ({ op, name: "gull", where });
  // f binds gull=5 and filters with g, which reads it; h binds its own gull and must not disturb f's
  const parts = { f: [...n(5), own("bind", "own"), { op: "filter", body: [{ op: "call", name: "g" }] }, { op: "call", name: "h" }, own("get", "own"), ...pr("append")], g: [own("get", "caller"), ...pr("gt")], h: [...n(9), own("bind", "own")] };
  eq(ir([...n(3, 7), ...pr("range"), { op: "call", name: "f" }], parts), "6 7 5", "filter by a local noun");
  const p10 = poem("2024-10a");
  rejects(p10.replace("gull er hjá granna", "geymir hann hjá granna"), "má ekki lesa heiti kallarans");
  rejects(p10.replace("hverjum foss, hverjum fjöldi", "hverjum fjörð, hverjum fjöldi").replace("gull er hjá granna", "geymir hann hjá granna").replace("Fossþáttur Munins", "Fossþáttur"), "óbundið heiti");
});
Deno.test("tail recursion that reads a caller's noun stays flat; mutual recursion too", () => {
  const own = (op: string, where: string) => ({ op, name: "gull", where }), loop = (callee: string) => [{ op: "if", cond: [...pr("dup"), ...n(0), ...pr("eq")], then: [own("get", "caller"), ...pr("add")], else: [...n(1), ...pr("sub"), { op: "call", name: callee }] }];
  const t = performance.now();
  eq(ir([...n(400000), { op: "call", name: "f" }], { f: [...n(5), own("bind", "own"), { op: "call", name: "g" }], g: loop("h"), h: loop("g") }), "5", "deep read");
  if (performance.now() - t > 5000) throw new Error("slow");
});
Deno.test("dísir refuse nested maps", () => trapped(() => ir([...pr("queue"), ...n(1), ...pr("map", "pair", "enqueue")]), "nested map"));
