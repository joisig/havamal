// deno run --allow-read tools/plan.ts kjarni/*.k : can each program be laid out as ljóðaháttur, and in how many stanzas?
// Lines hold 1-3 program words that share a stave (a lone word is joined by a god). Nouns and parts are named freely,
// but each has one name, hence one stave, throughout the program.
import { type Instr, type Program, stave } from "../src/havamal.ts";
import { assemble } from "../src/kjarni.ts";
import data from "../web/data.js";

const classes = (ws: string[]) => new Set(ws.map((w) => stave(w.toLowerCase())));
const OPS = new Map((data.ops as [string, string[]][]).map(([n, h]) => [n, classes(h)]));
const SYMS = new Map((data.symbols as [string, string[]][]).map(([s, g]) => [s === "space" ? " " : s === "newline" ? "\n" : s, classes(g)]));
const NUMS = data.numeralWords as Record<string, string[]>, ORDS = data.ordinalWords as Record<string, string[]>;
const GODS = new Set(Object.keys(data.godsByStave));
const NOUNS = [...classes(data.nouns as string[])];

/** what a line that cannot be made to alliterate costs; keeps the search moving */
const BAD = 1000;
type Item = { fixed?: Set<string>; name?: string };
/** the program words of one instruction, or null for one that takes no stave */
function item(i: Instr): Item | null {
  switch (i.op) {
    case "num": return { fixed: classes(NUMS[String(i.n)]) };
    case "at": return { fixed: classes(ORDS[i.n]) };
    case "prim": return { fixed: OPS.get(i.name)! };
    // no Icelandic word starts with c, q, w, x or z, so those stay in „…“, outside the metre
    case "text": return i.s.length !== 1 || /[cqwxz]/i.test(i.s) ? null : { fixed: SYMS.get(i.s) ?? new Set([stave(i.s.toLowerCase())]) };
    case "bind": case "get": case "call": return { name: i.name };
    case "map": case "filter": case "fold": case "scan": case "not": return item(i.body[0]);
    default: throw new Error(i.op);
  }
}
const items = (c: Instr[]) => c.map(item).filter((x) => x !== null) as Item[];

function plan(p: Program) {
  const names = new Set<string>();
  const each = (c: Instr[]): void => c.forEach((i) => { if (i.op === "if") { [i.cond, i.then, i.else].forEach(each); } else if (i.op === "while") { [i.cond, i.body].forEach(each); } else { const x = item(i); if (x?.name) names.add(x.name); } });
  [p.main, ...Object.values(p.parts)].forEach(each);
  const named = new Map<string, string>([...names].map((n, k) => [n, NOUNS[k % NOUNS.length]]));
  const cls = (x: Item) => x.fixed ?? new Set([named.get(x.name!)!]);
  /** can these words stand in one line? */
  const line = (xs: Item[]): boolean => {
    if (!xs.length || xs.length > 3) return false;
    const both = [...cls(xs[0])].filter((c) => xs.every((x) => cls(x).has(c)));
    return xs.length > 1 ? both.length > 0 : both.some((c) => GODS.has(c));
  };
  /** fewest lines for a run of words, in a half (long + full); null if it cannot be done */
  const inHalf = (xs: Item[]): boolean => Array.from({ length: xs.length + 1 }, (_, k) => k).some((k) => (k === 0 || line(xs.slice(0, k))) && (k === xs.length || line(xs.slice(k))));
  let stuck: string[] = [];
  function unit(code: Instr[], what: string): number {
    type Best = number; const memo = new Map<string, Best>();
    const go = (n: number, pos: number): Best => {
      if (n === code.length) return pos === 0 ? 0 : 4 - pos;
      const k = `${n},${pos}`; if (memo.has(k)) return memo.get(k)!;
      let best = Infinity;
      const i = code[n];
      if (i.op === "if" || i.op === "while") {
        const bad = [line(items(i.cond)), line(items(i.op === "if" ? i.then : i.body)), i.op === "while" || !i.else.length || inHalf(items(i.else))].filter((x) => !x).length;
        const whole = i.op === "if" && i.else.length > 0;
        { const wait = whole ? (4 - pos) % 4 : pos % 2; best = wait + (whole ? 4 : 2) + BAD * bad + go(n + 1, whole ? 0 : (pos + wait + 2) % 4); }
      } else {
        // take instructions until three words, all in one line
        const xs: Item[] = []; let m = n;
        while (m < code.length && !["if", "while"].includes(code[m].op)) {
          const x = item(code[m]); if (x) { xs.push(x); if (xs.length > 3) break; }
          m++;
          if (xs.length && (line(xs) || xs.length === 1)) best = Math.min(best, 1 + (line(xs) ? 0 : BAD) + go(m, (pos + 1) % 4));
          else if (!xs.length) best = Math.min(best, go(m, pos));
        }
      }
      memo.set(k, best); return best;
    };
    const r = go(0, 0);
    if (r >= BAD) stuck.push(`${what} (${Math.floor(r / BAD)})`);
    return r;
  }
  const total = () => { stuck = []; let t = 0; for (const [n, c] of [["main", p.main], ...Object.entries(p.parts)] as [string, Instr[]][]) { const r = unit(c, n); t += r; } return t; };
  let best = Infinity, keep = new Map(named), seed = 1;
  const rnd = (n: number) => (seed = (seed * 1103515245 + 12345) & 0x7fffffff, (seed >> 8) % n);
  for (let start = 0; start < 6; start++) {
    for (const n of names) named.set(n, NOUNS[start ? rnd(NOUNS.length) : 0]);
    let here = total();
    for (let sweep = 0, better = true; better && sweep < 4; sweep++) {
      better = false;
      for (const n of names) for (const c of NOUNS) { const old = named.get(n)!; if (c === old) continue; named.set(n, c); const t = total(); if (t < here) { here = t; better = true; } else named.set(n, old); }
    }
    if (here < best) { best = here; keep = new Map(named); }
  }
  for (const [n, c] of keep) named.set(n, c);
  total();
  return { stanzas: (best % BAD) / 4, parts: Object.keys(p.parts).length, names: names.size, stuck };
}
for (const f of Deno.args) {
  const r = plan(assemble(Deno.readTextFileSync(f)));
  console.log(`${f.replace(/.*\//, "").padEnd(12)} ${String(r.stanzas).padStart(6)} stanzas  ${String(r.parts).padStart(3)} parts  ${r.stuck.length ? "STUCK: " + r.stuck.join(", ") : "fits"}`);
}
