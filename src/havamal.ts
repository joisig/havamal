// Hávamál: verse -> (scansion + lexicon) -> Kjarni IR -> interpreter. No I/O here, so it also runs in a browser.
import lex from "./lexicon.json" with { type: "json" };

export type Value = bigint | string | Value[] | PMap | Queue;
/** `at` is where in the source the word that made the instruction starts. */
export type Instr = { at?: number } & (
  | { op: "num"; n: bigint } | { op: "text"; s: string } | { op: "at"; n: number }
  | { op: "bind" | "get"; name: string; where: "shared" | "own" | "caller" } | { op: "call"; name: string } | { op: "prim"; name: string }
  | { op: "map" | "filter" | "fold" | "scan" | "not"; body: Instr[] }
  | { op: "if"; cond: Instr[]; then: Instr[]; else: Instr[] }
  | { op: "while"; negate: boolean; cond: Instr[]; body: Instr[] });
export type Program = { main: Instr[]; parts: Record<string, Instr[]>; memo: string[] };

type Tok = ["op" | "god" | "sym" | "bind" | "get", string] | ["num" | "ord", number];
type Word = { raw: string; tok?: Tok; small: boolean; text?: string; at: number };
type Line = { no: number; words: Word[]; src: string };

const WORDS = lex.words as unknown as Record<string, Tok>;
const SMALL = new Set(lex.small);
const MOD: Record<string, "map" | "filter" | "fold" | "scan" | "not"> = { sem: "filter", æ: "fold", ey: "scan" };
for (const w of "hver hvern hverjum hvers hverja hverju hverra hverrar hverri hvert hverjar hverjir hvor hvorn hvorum hvora hvoru hvorra hvorrar hvorri hvorar hvorir hvors".split(" ")) MOD[w] = "map"; // not hvort: it is also "whether"
for (const w of "ekki eigi skalat skalattu erat verðurat".split(" ")) MOD[w] = "not";

export class MalError extends Error { constructor(m: string, public line?: number) { super(m); } }
const fail = (no: number, m: string): never => { throw new MalError(`lína ${no}: ${m}`, no); };

/** Alliteration class. All vowels and j are one class; hv joins k; s-clusters stand alone. */
export function stave(w: string): string {
  if (/^[aáeéiíoóuúyýæöj]/.test(w)) return "V";
  if (/^s[ptklmn]/.test(w)) return w.slice(0, 2);
  if (w.startsWith("hv")) return "k";
  return w[0];
}

/** limrún -> "l", limrúnin -> "L": a -rún compound is its first letter; the definite form is upper case. */
function letterRune(w: string): Tok | undefined {
  const m = /^(\p{L}\p{L}+?)(rún|rúnar|rúnir|rúnum|rúna|(rúnin|rúnina|rúninni|rúnarinnar|rúnirnar|rúnunum|rúnanna))$/u.exec(w);
  return m ? ["sym", m[3] ? m[1][0].toUpperCase() : m[1][0]] : undefined;
}

function readLine(src: string, no: number, base: number): Line {
  const words: Word[] = [];
  for (const m of src.matchAll(/„([^“]*)“|([\p{L}\p{M}]+)|([^\s\p{L}.,;:!?–—-])/gu)) {
    if (m[3]) fail(no, `óleyfilegt tákn: ${m[3]}`);
    if (m[1] !== undefined) { words.push({ raw: m[0], text: m[1], small: false, at: base + m.index }); continue; }
    const w = m[2].normalize("NFC").toLowerCase();
    words.push({ raw: w, tok: Object.hasOwn(WORDS, w) ? WORDS[w] : letterRune(w), small: SMALL.has(w), at: base + m.index });
  }
  return { no, words, src };
}

function scan(parts: Line[], full: boolean): void {
  const no = parts[0].no;
  const lifts = parts.map((p) => p.words.filter((w) => !w.small && w.text === undefined));
  const st = lifts.map((l) => l.filter((w) => w.tok));
  const all = st.flat();
  const classes = [...new Set(all.map((w) => stave(w.raw)))];
  if (classes.length !== 1) fail(no, `stuðlar ekki: ${all.map((w) => w.raw).join(", ") || "engin kvæðisorð"}`);
  for (const w of lifts.flat()) if (!w.tok && stave(w.raw) === classes[0]) fail(no, `óþekkt orð ber staf: ${w.raw}`);
  if (all.filter((w) => w.tok![0] === "god").length > 1) fail(no, "aðeins eitt goð í línu");
  if (full) { if (all.length < 2 || all.length > 3) fail(no, `full lína ber 2–3 stafi, hér ${all.length}`); }
  else if (st[0].length < 1 || st[0].length > 2 || st[1].length !== 1) fail(no, `langlína ber 1–2 stuðla og einn höfuðstaf, hér ${st[0].length} og ${st[1].length}`);
}

function emit(lines: Line[], partNames: Set<string>): Instr[] {
  const out: Instr[] = []; let mods: { op: string; at: number }[] = [];
  const push = (i: Instr, at: number) => { i.at = at; for (const m of mods.reverse()) i = { ...m, body: [i] } as Instr; mods = []; out.push(i); };
  for (const l of lines) for (const w of l.words) {
    if (w.text !== undefined) { out.push({ op: "text", s: w.text, at: w.at }); continue; }
    if (w.small) { if (Object.hasOwn(MOD, w.raw)) mods.push({ op: MOD[w.raw], at: w.at }); continue; }
    const t = w.tok; if (!t || t[0] === "god") continue;
    if (t[0] === "sym") out.push({ op: "text", s: String(t[1]), at: w.at });
    else if (t[0] === "num") push({ op: "num", n: BigInt(t[1]) }, w.at);
    else if (t[0] === "ord") push({ op: "at", n: t[1] }, w.at);
    else if (t[0] === "op") push({ op: "prim", name: t[1] }, w.at);
    else if (partNames.has(String(t[1]))) push({ op: "call", name: String(t[1]) }, w.at);
    else push({ op: t[0] as "bind" | "get", name: String(t[1]), where: "own" }, w.at);
  }
  if (mods.length) fail(lines[0].no, "smáorð vísar á ekkert kvæðisorð");
  return out;
}

const opens = (l: Line, w: string) => l.words[0]?.raw === w;

function half(ls: Line[], names: Set<string>): Instr[] {
  const [a, b, c] = ls, cond = () => emit([a, b], names), body = () => emit([c], names);
  if (opens(a, "ef")) return [{ op: "if", cond: cond(), then: body(), else: [] }];
  if (opens(a, "meðan")) return [{ op: "while", negate: false, cond: cond(), body: body() }];
  if (opens(a, "unz") || opens(a, "uns")) return [{ op: "while", negate: true, cond: cond(), body: body() }];
  return emit(ls, names);
}

/** A poem may open with one line naming it: § and the name. It is the only line that is not verse. */
const TITLE = /^\s*§/;
const titleLine = (lines: string[]) => { const i = lines.findIndex((s) => s.trim()); return i >= 0 && TITLE.test(lines[i]) ? i : -1; };

function readBlocks(src: string): Line[][] {
  const blocks: Line[][] = [[]], lines = src.split("\n"), title = titleLine(lines);
  let base = 0;
  lines.forEach((s, i) => {
    if (i !== title && TITLE.test(s)) fail(i + 1, "§ og nafn ljóðsins mega aðeins standa í fyrstu línu");
    if (s.trim() && i !== title) blocks.at(-1)!.push(readLine(s, i + 1, base)); else if (blocks.at(-1)!.length) blocks.push([]);
    base += s.length + 1;
  });
  if (!blocks.at(-1)!.length) blocks.pop();
  return blocks;
}

/** Every metre problem in a poem; if the metre is sound, the first compile problem. For editors. */
export function check(src: string): MalError[] {
  const out: MalError[] = [];
  const attempt = (f: () => void) => { try { f(); } catch (e) { if (!(e instanceof MalError)) throw e; out.push(e); } };
  attempt(() => {
    for (const b of readBlocks(src)) if (b.length === 6) for (const i of [0, 3]) { attempt(() => scan([b[i], b[i + 1]], false)); attempt(() => scan([b[i + 2]], true)); }
  });
  if (!out.length) attempt(() => compile(src));
  return out;
}

export type Kind = "op" | "god" | "sym" | "bind" | "get" | "num" | "ord" | "text" | "mod" | "small" | "heading" | "ornament" | "title";
/** The kind of every word, for highlighting. Purely lexical: says nothing about whether the metre holds. */
export function words(src: string): { start: number; end: number; kind: Kind; gloss?: string }[] {
  const out: { start: number; end: number; kind: Kind; gloss?: string }[] = [];
  let at = 0;
  const lines = src.split("\n"), title = titleLine(lines);
  for (const [i, line] of lines.entries()) {
    if (i === title) { const s = line.search(/\S/); out.push({ start: at + s, end: at + line.trimEnd().length, kind: "title" }); at += line.length + 1; continue; }
    const head = /þáttur(\s+munins)?\s*$/iu.test(line.normalize("NFC"));
    for (const m of line.matchAll(/„[^“]*“|[\p{L}\p{M}]+/gu)) {
      const w = m[0].normalize("NFC").toLowerCase(), small = SMALL.has(w);
      const t = small ? undefined : Object.hasOwn(WORDS, w) ? WORDS[w] : letterRune(w);
      const kind: Kind = head ? "heading" : m[0][0] === "„" ? "text" : Object.hasOwn(MOD, w) || ["ef", "en", "meðan", "unz", "uns"].includes(w) ? "mod" : small ? "small" : t ? t[0] : "ornament";
      out.push({ start: at + m.index, end: at + m.index + m[0].length, kind, gloss: t && !head ? String(t[1]) : MOD[w] });
    }
    at += line.length + 1;
  }
  return out;
}

export function compile(src: string): Program {
  const blocks = readBlocks(src);
  const heading = (b: Line[]): string | undefined => {
    const m = b.length === 1 && /^\s*(\p{L}+?)\s*þáttur(\s+munins)?\s*$/iu.exec(b[0].src.normalize("NFC"));
    if (!m) return;
    const t = WORDS[m[1].toLowerCase()];
    if (!t || (t[0] !== "bind" && t[0] !== "get")) fail(b[0].no, `óþekkt heiti þáttar: ${m[1]}`);
    return t[1] as string;
  };
  const names = new Set<string>();
  for (const b of blocks) { const h = heading(b); if (h) { if (names.has(h)) fail(b[0].no, `þáttur tvítekinn: ${h}`); names.add(h); } }
  const prog: Program = { main: [], parts: {}, memo: [] };
  let cur = prog.main;
  for (const b of blocks) {
    const h = heading(b);
    if (h) { cur = prog.parts[h] = []; if (/munins\s*$/iu.test(b[0].src.normalize("NFC"))) prog.memo.push(h); continue; }
    if (b.length !== 6) fail(b[0].no, `vísa skal vera sex línur, hér ${b.length}`);
    for (const i of [0, 3]) { scan([b[i], b[i + 1]], false); scan([b[i + 2]], true); }
    const first = half(b.slice(0, 3), names), second = half(b.slice(3), names);
    if (opens(b[0], "ef") && opens(b[3], "en")) { (first[0] as { else: Instr[] }).else = second; cur.push(...first); }
    else cur.push(...first, ...second);
  }
  resolve(prog);
  return prog;
}

function walk(c: Instr[], f: (i: Instr) => void): void {
  for (const i of c) {
    f(i);
    if ("body" in i) walk(i.body, f);
    if ("cond" in i) walk(i.cond, f);
    if ("then" in i) { walk(i.then, f); walk(i.else, f); }
  }
}

/** Where every noun lives: bound in the main program -> shared; bound in the part -> its own; otherwise the caller's. */
function bindsOf(c: Instr[]): Set<string> { const s = new Set<string>(); walk(c, (i) => { if (i.op === "bind") s.add(i.name); }); return s; }
export function callerNouns(p: Program): Map<string, Set<string>> {
  const shared = bindsOf(p.main), own = new Map<string, Set<string>>(), free = new Map<string, Set<string>>();
  for (const [n, c] of Object.entries(p.parts)) { own.set(n, bindsOf(c)); free.set(n, new Set()); }
  for (let grew = true; grew;) {
    grew = false;
    for (const [n, c] of Object.entries(p.parts)) {
      const need = (x: string) => { if (!shared.has(x) && !own.get(n)!.has(x) && !free.get(n)!.has(x)) { free.get(n)!.add(x); grew = true; } };
      walk(c, (i) => { if (i.op === "get") need(i.name); else if (i.op === "call") free.get(i.name)!.forEach(need); });
    }
  }
  return free;
}
export function resolve(p: Program): void {
  const shared = bindsOf(p.main), free = callerNouns(p);
  for (const c of [p.main, ...Object.values(p.parts)]) {
    const own = bindsOf(c);
    walk(c, (i) => { if (i.op === "bind" || i.op === "get") i.where = shared.has(i.name) ? "shared" : own.has(i.name) ? "own" : "caller"; });
  }
  for (const m of p.memo) if (free.get(m)!.size) throw new MalError(`${m}: þáttur Munins má ekki lesa heiti kallarans: ${[...free.get(m)!].join(", ")}`);
  walk(p.main, (i) => {
    const missing = i.op === "get" && i.where === "caller" ? [i.name] : i.op === "call" ? [...free.get(i.name)!] : [];
    if (missing.length) throw new MalError(`óbundið heiti: ${missing.join(", ")}`);
  });
  for (const m of p.memo) {
    const seen = new Set<string>(), todo = [m];
    while (todo.length) {
      const n = todo.pop()!; if (seen.has(n)) continue; seen.add(n);
      walk(p.parts[n], (i) => {
        if (i.op === "call") todo.push(i.name);
        if ((i.op === "bind" && i.where === "shared") || (i.op === "prim" && ["read", "print", "halt"].includes(i.name))) throw new MalError(`${m}: þáttur Munins má engu breyta utan sín`);
      });
    }
  }
}

export function dump(p: Program): string {
  const go = (c: Instr[], d: string): string => c.map((i) => {
    const k = i as any, rest = k.n ?? (k.s !== undefined ? JSON.stringify(k.s) : k.name) ?? "";
    let s = `${d}${i.op === "prim" ? "" : (i.op === "while" && i.negate ? "until" : i.op) + " "}${rest}`.trimEnd() + "\n";
    for (const f of ["cond", "then", "else", "body"]) if (k[f]?.length) s += `${d}  ${f}:\n` + go(k[f], d + "    ");
    return s;
  }).join("");
  return "main:\n" + go(p.main, "  ") + Object.entries(p.parts).map(([n, c]) => `${n}:\n${go(c, "  ")}`).join("");
}

// ---------------------------------------------------------------- interpreter
export class Halt extends Error {}
const trap = (m: string): never => { throw new MalError(m); };
const isList = Array.isArray;
const int = (v: Value): bigint => typeof v === "bigint" ? v : trap(`tölu vantar, fékk ${show(v)}`);
const list = (v: Value): Value[] => isList(v) ? v : trap(`lista vantar, fékk ${show(v)}`);
const text = (v: Value): string => typeof v === "string" ? v : trap(`texta vantar, fékk ${show(v)}`);
const i64 = (n: bigint): bigint => n >= -0x8000000000000000n && n <= 0x7fffffffffffffffn ? n : trap("tala of stór");
/** Persistent map (Baker rerooting): the newest version is a plain Map, older ones are diffs onto it. */
export class PMap {
  root: Map<Key, [Value, Value]> | null = new Map();
  key: Key = ""; old: [Value, Value] | undefined; next: PMap | null = null;
  entries(): Map<Key, [Value, Value]> {
    const path: PMap[] = [];
    let m: PMap = this; while (!m.root) { path.push(m); m = m.next!; }
    for (const p of path.reverse()) {
      const t = p.next!, r: Map<Key, [Value, Value]> = t.root!, cur = r.get(p.key);
      if (p.old) r.set(p.key, p.old); else r.delete(p.key);
      p.root = r; p.next = null; t.root = null; t.key = p.key; t.old = cur; t.next = p;
    }
    return this.root!;
  }
  with(k: Key, e: [Value, Value] | undefined): PMap {
    const r = this.entries(), n = new PMap();
    this.key = k; this.old = r.get(k); this.next = n; this.root = null;
    if (e) r.set(k, e); else r.delete(k);
    n.root = r; return n;
  }
}
/** Persistent priority queue (leftist heap), smallest first in the order of `order`. */
type Heap = { v: Value; rank: number; l: Heap | null; r: Heap | null } | null;
export class Queue {
  constructor(public h: Heap = null, public size = 0) {}
  static merge(a: Heap, b: Heap): Heap {
    if (!a) return b; if (!b) return a;
    if (order(b.v, a.v) < 0) [a, b] = [b, a];
    const r = Queue.merge(a.r, b), l = a.l, rl = l?.rank ?? 0, rr = r!.rank;
    return rl >= rr ? { v: a.v, rank: rr + 1, l, r } : { v: a.v, rank: rl + 1, l: r, r: l };
  }
  push(v: Value): Queue {
    const plain = (x: Value): boolean => isList(x) ? x.every(plain) : !(x instanceof PMap || x instanceof Queue);
    if (!plain(v)) trap("dísir taka ekki við skrám né dísum");
    if (this.h) order(v, this.h.v);
    return new Queue(Queue.merge(this.h, { v, rank: 1, l: null, r: null }), this.size + 1);
  }
  pop(): [Queue, Value] { return this.h ? [new Queue(Queue.merge(this.h.l, this.h.r), this.size - 1), this.h.v] : trap("engin dís svarar"); }
  list(): Value[] { const out: Value[] = []; let q: Queue = this; while (q.h) { const [n, v] = q.pop(); out.push(v); q = n; } return out; }
}
const queue = (v: Value): Queue => v instanceof Queue ? v : trap(`dísar vantar, fékk ${show(v)}`);
const map = (v: Value): PMap => v instanceof PMap ? v : trap(`skrá vantar, fékk ${show(v)}`);
type Key = string | bigint;
/** Integers are their own keys; everything else is spelled out. */
function keyOf(v: Value): Key { return typeof v === "bigint" ? v : spell(v); }
function spell(v: Value): string {
  if (typeof v === "bigint") return `i${v};`;
  if (typeof v === "string") return `t${v.length}:${v}`;
  return isList(v) ? `[${v.map(spell).join("")}]` : trap("skrá eða dís getur ekki verið lykill");
}
const fromPairs = (ps: [Value, Value][]): PMap => { const m = new PMap(); for (const [k, v] of ps) m.root!.set(keyOf(k), [k, v]); return m; };
const sortedEntries = (m: PMap) => [...m.entries().values()].sort((a, b) => keyOrder(a[0], b[0]));
// total over keys: integers, then text, then lists
function keyOrder(a: Value, b: Value): number {
  const rank = (v: Value) => typeof v === "bigint" ? 0 : typeof v === "string" ? 1 : 2;
  if (rank(a) !== rank(b)) return rank(a) - rank(b);
  if (!isList(a) || !isList(b)) return order(a, b);
  for (let i = 0; i < Math.min(a.length, b.length); i++) { const c = keyOrder(a[i], b[i]); if (c) return c; }
  return a.length - b.length;
}
export function show(v: Value): string { return v instanceof Queue ? show(v.list()) : v instanceof PMap ? sortedEntries(v).map(([k, x]) => `${show(k)}: ${show(x)}`).join(", ") : isList(v) ? v.map(show).join(" ") : String(v); }
function same(a: Value, b: Value): boolean {
  if (isList(a) && isList(b)) return a.length === b.length && a.every((x, i) => same(x, b[i]));
  if (a instanceof Queue && b instanceof Queue) return same(a.list(), b.list());
  if (a instanceof PMap && b instanceof PMap) {
    const x = [...a.entries()], y = new Map(b.entries());
    return x.length === y.size && x.every(([k, e]) => y.has(k) && same(e[1], y.get(k)![1]));
  }
  return a === b;
}
function order(a: Value, b: Value): number {
  if (isList(a) && isList(b)) { for (let i = 0; i < Math.min(a.length, b.length); i++) { const c = order(a[i], b[i]); if (c) return c; } return a.length - b.length; }
  if (typeof a !== typeof b || isList(a) !== isList(b) || a instanceof PMap || b instanceof PMap || a instanceof Queue || b instanceof Queue) trap("ósambærileg gildi");
  return a < b ? -1 : a > b ? 1 : 0;
}
function each2(f: (a: Value, b: Value) => Value, a: Value, b: Value): Value {
  if (isList(a) && isList(b)) { if (a.length !== b.length) trap("listar mislangir"); return a.map((x, i) => each2(f, x, b[i])); }
  if (isList(a)) return a.map((x) => each2(f, x, b));
  if (isList(b)) return b.map((y) => each2(f, a, y));
  return f(a, b);
}
const arith = (f: (a: bigint, b: bigint) => bigint) => (a: Value, b: Value): Value => typeof a === "bigint" && typeof b === "bigint" ? i64(f(a, b)) : each2((x, y) => i64(f(int(x), int(y))), a, b);
const cmp = (f: (c: number) => boolean) => (a: Value, b: Value): Value => typeof a === "bigint" && typeof b === "bigint" ? (f(a < b ? -1 : a > b ? 1 : 0) ? 1n : 0n) : each2((x, y) => f(order(x, y)) ? 1n : 0n, a, b);
const floorDiv = (a: bigint, b: bigint) => { if (b === 0n) trap("deilt með núlli"); const q = a / b; return a % b !== 0n && (a < 0n) !== (b < 0n) ? q - 1n : q; };
const pick = (v: Value, i: bigint): Value => { const s = isList(v) ? v : [...text(v)]; return i >= 1n && i <= BigInt(s.length) ? s[Number(i) - 1] : trap(`ekkert sæti ${i}`); };
const nums = (v: Value): Value => isList(v) ? v.map(nums) : /^[+-]?\d+$/.test(text(v)) ? i64(BigInt(text(v))) : trap(`ekki tala: „${v}“`);
const linesOf = (t: string) => { const l = t.replace(/\r/g, "").split("\n"); if (l.at(-1) === "") l.pop(); return l; };
const bit = (v: bigint) => v === 0n || v === 1n ? v : trap("sanngildi er 0 eða 1");

const fromFirst = (l: Value[]) => { const m = new Map<Key, Value>(); for (const x of l) { const k = keyOf(x); if (!m.has(k)) m.set(k, x); } return m; };
const around = (v: Value, ds: number[][]): Value => { const [y, x] = list(v).map(int); if (list(v).length !== 2) trap("reits vænst"); return ds.map(([a, b]) => [i64(y + BigInt(a)), i64(x + BigInt(b))]); };
const UN: Record<string, (v: Value) => Value> = {
  lines: (v) => linesOf(text(v)),
  sections: (v) => text(v).replace(/\r/g, "").replace(/^(?:[ \t]*\n)+/, "").replace(/(?:\n[ \t]*)+$/, "").split(/\n(?:[ \t]*\n)+/),
  words: (v) => text(v).trim().split(/\s+/).filter(Boolean),
  chars: (v) => [...text(v)], nums,
  sum: (v) => list(v).reduce((a: bigint, x) => i64(a + int(x)), 0n),
  count: (v) => v instanceof Queue ? BigInt(v.size) : v instanceof PMap ? BigInt(v.entries().size) : BigInt(isList(v) ? v.length : [...text(v)].length),
  max: (v) => list(v).length ? list(v).reduce((a, b) => order(a, b) >= 0 ? a : b) : trap("tómur listi"),
  min: (v) => list(v).length ? list(v).reduce((a, b) => order(a, b) <= 0 ? a : b) : trap("tómur listi"),
  sort: (v) => [...list(v)].sort(order), reverse: (v) => isList(v) ? [...v].reverse() : [...text(v)].reverse().join(""),
  zip: (v) => { const r = list(v).map(list); if (!r.length) return []; if (r.some((x) => x.length !== r[0].length)) trap("listar mislangir"); return r[0].map((_, i) => r.map((x) => x[i])); },
  last: (v) => isList(v) ? pick(v, BigInt(v.length)) : pick(v, BigInt([...text(v)].length)),
  tail: (v) => { const s = isList(v) ? v : [...text(v)]; if (!s.length) trap("enginn hali"); return isList(v) ? v.slice(1) : s.slice(1).join(""); },
  unique: (v) => [...fromFirst(list(v)).values()],
  freq: (v) => {
    const n = new Map<Key, [Value, bigint]>();
    for (const x of list(v)) { const k = keyOf(x), e = n.get(k); if (e) e[1]++; else n.set(k, [x, 1n]); }
    return [...n.values()];
  },
  none: (v) => list(v).map((x) => bit(int(x))).includes(1n) ? 0n : 1n, any: (v) => list(v).map((x) => bit(int(x))).includes(1n) ? 1n : 0n,
  keys: (v) => sortedEntries(map(v)).map((e) => e[0]), values: (v) => sortedEntries(map(v)).map((e) => e[1]),
  set: (v) => fromPairs(list(v).map((x) => [x, 1n])),
  grid: (v) => fromPairs(list(v).flatMap((r, y) => (isList(r) ? r : [...text(r)]).map((c, x) => [[BigInt(y + 1), BigInt(x + 1)], c] as [Value, Value]))),
  n4: (v) => around(v, [[-1, 0], [0, -1], [0, 1], [1, 0]]),
  n8: (v) => around(v, [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]]),
  flatten: (v) => list(v).flatMap(list),
  frompairs: (v) => fromPairs(list(v).map((p) => list(p).length === 2 ? [list(p)[0], list(p)[1]] : trap("pars vænst"))),
  text: (v) => String(int(v)),
  // a minus belongs to the number unless a letter or digit stands right before it: "x=-4" is -4, "3-5" is 3 and 5
  ints: (v) => isList(v) ? v.map(UN.ints) : [...text(v).matchAll(/(?<![\p{L}\d])-\d+|\d+/gu)].map((m) => i64(BigInt(m[0]))),
  steps: (v) => list(v).slice(1).map((x, i) => i64(int(x) - int(list(v)[i]))),
  pairs: (v) => list(v).slice(1).map((x, i) => [list(v)[i], x]),
  neg: (v) => each2((x) => i64(-int(x)), v, 0n),
};
const cut = (a: Value, b: Value, front: boolean): Value => {
  const n = int(b), s = isList(a) ? a : [...text(a)];
  if (n < 0n || n > BigInt(s.length)) trap(`ekki til ${n} af ${s.length}`);
  const r = front ? s.slice(0, Number(n)) : s.slice(Number(n));
  return isList(a) ? r : r.join("");
};
const BI: Record<string, (a: Value, b: Value) => Value> = {
  add: arith((a, b) => a + b), sub: arith((a, b) => a - b), mul: arith((a, b) => a * b),
  div: arith(floorDiv), mod: arith((a, b) => a - b * floorDiv(a, b)),
  absdiff: arith((a, b) => a > b ? a - b : b - a),
  and: arith((a, b) => bit(a) & bit(b)), or: arith((a, b) => bit(a) | bit(b)),
  eq: (a, b) => typeof a === "bigint" && typeof b === "bigint" ? (a === b ? 1n : 0n) : each2((x, y) => same(x, y) ? 1n : 0n, a, b), gt: cmp((c) => c > 0), lt: cmp((c) => c < 0),
  pow: (a, b) => {
    const x = int(a), e = int(b);
    if (e < 0n) trap("neikvætt veldi");
    if (x >= -1n && x <= 1n) return e === 0n ? 1n : e % 2n ? x : x * x;
    return e > 63n ? trap("tala of stór") : i64(x ** e);
  },
  pair: (a, b) => [a, b],
  take: (a, b) => cut(a, b, true), skip: (a, b) => cut(a, b, false), enqueue: (a, b) => queue(a).push(b),
  xor: arith((a, b) => a ^ b), band: arith((a, b) => a & b), bor: arith((a, b) => a | b),
  shl: arith((a, b) => b < 0n ? trap("neikvæð hliðrun") : a === 0n ? 0n : b > 63n ? trap("tala of stór") : a << b), shr: arith((a, b) => b < 0n ? trap("neikvæð hliðrun") : a >> (b > 63n ? 63n : b)), append: (a, b) => [...list(a), b],
  concat: (a, b) => isList(a) ? [...a, ...list(b)] : text(a) + text(b),
  range: (a, b) => { const r: Value[] = []; for (let i = int(a); i <= int(b); i++) r.push(i); return r; },
  index: (a, b) => a instanceof PMap ? (a.entries().get(keyOf(b)) ?? trap(`ekkert undir ${show(b)}`))[1] : pick(a, int(b)),
  delete: (a, b) => map(a).with(keyOf(b), undefined),
  member: (a, b) => (a instanceof PMap ? a.entries().has(keyOf(b)) : isList(a) ? a.some((x) => same(x, b)) : text(a).includes(text(b))) ? 1n : 0n,
  split: (a, b) => isList(a) ? a.map((x) => BI.split(x, b)) : text(b) === "" ? trap("tómt skil") : text(a).split(text(b)),
  pad: (a, b) => show(a).padStart(Number(int(b))),
};
/** How many values each operation takes and gives. */
export function arity(name: string): [number, number] {
  const odd: Record<string, [number, number]> = { read: [0, 1], print: [1, 0], halt: [0, 0], dup: [1, 2], drop: [1, 0], swap: [2, 2], unpack: [1, 2], empty: [0, 1], map: [0, 1], queue: [0, 1], put: [3, 1], getor: [3, 1], dequeue: [1, 2] };
  return Object.hasOwn(odd, name) ? odd[name] : Object.hasOwn(UN, name) ? [1, 1] : [2, 1];
}
/** A short rendering for the editor. */
export function preview(v: Value, room = 60): string {
  if (v instanceof PMap) return `skrá (${v.entries().size})`;
  if (v instanceof Queue) return `dísir (${v.size})`;
  if (typeof v === "string") return JSON.stringify(v.length > room ? v.slice(0, room) + "…" : v);
  if (!isList(v)) return String(v);
  const parts: string[] = []; let used = 0;
  for (const x of v) { if (used > room) { parts.push(`… (${v.length})`); break; } const p = preview(x, room - used); parts.push(p); used += p.length + 2; }
  return `[${parts.join(", ")}]`;
}
/** `gave` is missing for words that only set other words going. */
export type Trace = Record<number, { took: string[]; gave?: string[] }>;
export const PRIMS = [...Object.keys(UN), ...Object.keys(BI), "read", "print", "halt", "dup", "drop", "swap", "unpack", "empty", "map", "put", "getor", "queue", "dequeue"];

/** A noun's place. Frames hand on cells, never themselves, so finished frames can be collected. */
type Cell = { v?: Value };
export type Frame = Map<string, Cell>;
/** Work waiting to be done. Kept on an explicit stack, so recursion depth is limited by memory, not by the host. */
export type Task =
  | { k: "code"; code: Instr[]; pc: number; s: Value[]; f: Frame; part?: string }
  | { k: "each"; op: "map" | "filter"; l: Value[]; n: number; out: Value[]; body: Instr[]; t: Value[]; s: Value[]; f: Frame }
  | { k: "fold"; op: "fold" | "scan"; l: Value[]; n: number; out: Value[]; body: Instr[]; t: Value[]; s: Value[]; f: Frame }
  | { k: "not"; s: Value[] }
  | { k: "if"; then: Instr[]; else: Instr[]; s: Value[]; f: Frame }
  | { k: "while"; i: Extract<Instr, { op: "while" }>; tested: boolean; s: Value[]; f: Frame }
  | { k: "memo"; table: Map<Key, Value>; key: Key; t: Value[]; s: Value[] };
const DEEPEST = 1_000_000;

/** A machine ready to run. `step` does the task on top of `tasks`; a halted program throws Halt. */
export function start(p: Program, input: string, print: (s: string) => void, opts: { trace?: Trace; keepTails?: boolean } = {}): { tasks: Task[]; globals: Frame; stack: Value[]; step: () => void } {
  const { trace, keepTails } = opts;
  const pop = (s: Value[]): Value => s.length ? s.pop()! : trap("hlaðinn er tómur");
  const truth = (s: Value[]) => s.length ? bit(int(s.pop()!)) === 1n : trap("sanngildi vantar");
  const one = (s: Value[]) => s.length === 1 ? s[0] : trap(`eitt gildi átti að verða eftir, urðu ${s.length}`);
  const free = callerNouns(p);
  const globals: Frame = new Map(), memo = new Map<string, Map<Key, Value>>(p.memo.map((n) => [n, new Map()]));
  const tasks: Task[] = [];
  const code = (c: Instr[], s: Value[], f: Frame, part?: string) => { tasks.push({ k: "code", code: c, pc: 0, s, f, part }); };
  const cell = (f: Frame, name: string): Cell => { let c = f.get(name); if (!c) f.set(name, c = {}); return c; };
  const frame = (name: string, f: Frame): Frame => { const g: Frame = new Map(); for (const x of free.get(name)!) g.set(x, cell(f, x)); return g; };

  function instr(i: Instr, s: Value[], f: Frame): void {
    switch (i.op) {
      case "num": s.push(i.n); break;
      case "text": s.push(i.s); break;
      case "at": s.push(pick(pop(s), BigInt(i.n))); break;
      case "bind": { const v = pop(s); cell(i.where === "shared" ? globals : f, i.name).v = v; if (i.where === "shared") for (const m of memo.values()) m.clear(); break; }
      case "get": s.push(cell(i.where === "shared" ? globals : f, i.name).v ?? trap(`óbundið heiti: ${i.name}`)); break;
      case "call": {
        const table = memo.get(i.name);
        if (!table) { code(p.parts[i.name], s, frame(i.name, f), i.name); break; }
        // a memoised part takes exactly one value and leaves exactly one
        const x = pop(s), key = keyOf(x);
        if (table.has(key)) { s.push(table.get(key)!); break; }
        const t = [x];
        tasks.push({ k: "memo", table, key, t, s });
        code(p.parts[i.name], t, frame(i.name, f), i.name);
        break;
      }
      case "not": tasks.push({ k: "not", s }); code(i.body, s, f); break;
      case "map": case "filter": tasks.push({ k: "each", op: i.op, l: list(pop(s)), n: 0, out: [], body: i.body, t: [], s, f }); break;
      case "fold": case "scan": {
        const l = list(pop(s)); if (!l.length) trap("tómur listi");
        tasks.push({ k: "fold", op: i.op, l, n: 0, out: [], body: i.body, t: [l[0]], s, f });
        break;
      }
      case "if": tasks.push({ k: "if", then: i.then, else: i.else, s, f }); code(i.cond, s, f); break;
      case "while": tasks.push({ k: "while", i, tested: false, s, f }); break;
      case "prim": {
        const n = i.name;
        if (n in UN) s.push(UN[n](pop(s)));
        else if (n in BI) { const b = pop(s), a = pop(s); s.push(BI[n](a, b)); }
        else if (n === "read") s.push(input);
        else if (n === "print") print(show(pop(s)));
        else if (n === "halt") throw new Halt();
        else if (n === "dup") { const a = pop(s); s.push(a, a); }
        else if (n === "drop") pop(s);
        else if (n === "swap") { const b = pop(s), a = pop(s); s.push(b, a); }
        else if (n === "empty") s.push([]);
        else if (n === "map") s.push(new PMap());
        else if (n === "put") { const v = pop(s), k = pop(s); s.push(map(pop(s)).with(keyOf(k), [k, v])); }
        else if (n === "getor") { const d = pop(s), k = pop(s), e = map(pop(s)).entries().get(keyOf(k)); s.push(e ? e[1] : d); }
        else if (n === "queue") s.push(new Queue());
        else if (n === "dequeue") s.push(...queue(pop(s)).pop());
        else if (n === "unpack") { const l = list(pop(s)); if (l.length !== 2) trap("pars vænst"); s.push(...l); }
        else trap(`óþekkt aðgerð ${n}`);
      }
    }
  }
  /** The first time a word runs, note what it took and gave. Words that run other words only show what they took. */
  function traced(i: Instr, s: Value[], f: Frame): void {
    const [takes, gives] = i.op === "prim" ? arity(i.name) : i.op === "bind" || i.op === "at" ? [1, i.op === "at" ? 1 : 0] : i.op === "num" || i.op === "text" || i.op === "get" ? [0, 1] : i.op === "map" || i.op === "filter" || i.op === "fold" || i.op === "scan" ? [1, 0] : [0, 0];
    const note: Trace[number] = { took: takes ? s.slice(-takes).map((v) => preview(v)) : [] };
    if (takes + gives) trace![i.at!] = note;
    instr(i, s, f);
    if (gives) note.gave = s.slice(-gives).map((v) => preview(v));
  }
  function step(t: Task): void {
    switch (t.k) {
      case "code": {
        const i = t.code[t.pc++];
        if (!i || (t.pc >= t.code.length && !keepTails)) tasks.pop(); // popped before its last instruction: tail calls take no room
        if (i) if (trace && i.at !== undefined && !(i.at in trace)) traced(i, t.s, t.f); else instr(i, t.s, t.f);
        break;
      }
      case "each": {
        if (t.n > 0) { const r = one(t.t); if (t.op === "map") t.out.push(r); else if (bit(int(r)) === 1n) t.out.push(t.l[t.n - 1]); }
        if (t.n === t.l.length) { tasks.pop(); t.s.push(t.out); break; }
        t.t = [t.l[t.n++]];
        code(t.body, t.t, t.f);
        break;
      }
      case "fold": {
        const a = one(t.t);
        if (t.op === "scan") t.out.push(a);
        if (++t.n === t.l.length) { tasks.pop(); t.s.push(t.op === "fold" ? a : t.out); break; }
        t.t = [a, t.l[t.n]];
        code(t.body, t.t, t.f);
        break;
      }
      case "not": tasks.pop(); t.s.push(each2((x) => 1n - bit(int(x)), pop(t.s), 0n)); break;
      case "if": tasks.pop(); code(truth(t.s) ? t.then : t.else, t.s, t.f); break;
      case "while":
        if (t.tested && truth(t.s) === t.i.negate) { tasks.pop(); break; }
        if (t.tested) code(t.i.body, t.s, t.f); else code(t.i.cond, t.s, t.f);
        t.tested = !t.tested;
        break;
      case "memo": tasks.pop(); t.table.set(t.key, one(t.t)); t.s.push(one(t.t)); break;
    }
  }
  const stack: Value[] = [];
  code(p.main, stack, globals);
  return { tasks, globals, stack, step: () => { if (tasks.length > DEEPEST) trap("of djúp endurkvæmni"); step(tasks[tasks.length - 1]); } };
}

export function run(p: Program, input: string, print: (s: string) => void, trace?: Trace): void {
  const m = start(p, input, print, { trace });
  try {
    while (m.tasks.length) m.step();
  } catch (e) {
    if (e instanceof RangeError) trap(`of djúpt eða of stórt: ${e.message}`);
    if (!(e instanceof Halt)) throw e;
  }
}
