// What every word does and which words it works with, for the editor.
import { arity, MalError, compile, type Instr, type Kind, type Program, stave, words } from "./havamal.ts";

export type WordInfo = {
  start: number; end: number; kind: Kind; gloss?: string;
  takes: number[]; gives: number[]; // words whose results it uses; words that use its result
  acts: number[]; // a modifier's target, or the modifiers on this word
  same: number[]; // other places the same noun or part appears
  staves: number[]; // the words it alliterates with
  part?: boolean; // names a part
  dead?: boolean; // comes after a halt
};
type Slot = Set<number>;
type Effect = { takes: number; gives: number };

export function analyze(src: string): WordInfo[] {
  const info: WordInfo[] = words(src).map((w) => ({ ...w, takes: [], gives: [], acts: [], same: [], staves: [] }));
  const at = new Map(info.map((w) => [w.start, w]));
  staveMates(src, info);
  let prog: Program;
  try { prog = compile(src); } catch (e) { if (e instanceof MalError) return info; throw e; }
  const heads = headings(src, info, prog);
  for (const w of info) if ((w.kind === "bind" || w.kind === "get") && w.gloss! in prog.parts) w.part = true;
  const link = (list: "takes" | "gives" | "acts" | "same", a: number, b: number) => { const w = at.get(a); if (w && a !== b && !w[list].includes(b)) w[list].push(b); };
  sameNouns(info, heads, link);

  const effects = new Map<string, Effect>();
  // symbolic run: every slot knows which words may have put it there
  function walk(code: Instr[], stack: Slot[], need: () => Slot): Slot[] | null {
    let s: Slot[] = [...stack];
    const pop = () => s.pop() ?? need();
    const use = (slot: Slot, by: number | undefined) => { if (by !== undefined) for (const p of slot) { link("takes", by, p); link("gives", p, by); } };
    for (let n = 0; n < code.length; n++) {
      const i = code[n], me: Slot = new Set(i.at === undefined ? [] : [i.at]);
      const apply = (takes: number, gives: number) => { for (let k = 0; k < takes; k++) use(pop(), i.at); for (let k = 0; k < gives; k++) s.push(me); };
      switch (i.op) {
        case "num": case "text": case "get": apply(0, 1); break;
        case "at": apply(1, 1); break;
        case "bind": apply(1, 0); break;
        case "prim":
          apply(...arity(i.name));
          if (i.name === "halt") { for (const later of code.slice(n + 1)) kill(later); return null; }
          break;
        case "call": { const e = effects.get(i.name); if (!e) return null; apply(e.takes, e.gives); break; }
        case "not": {
          if (i.at !== undefined) target(i);
          const r = walk(i.body, s, need); if (!r) return null; s = r; break;
        }
        case "map": case "filter": case "fold": case "scan": {
          target(i);
          const l = pop(); use(l, i.at);
          const r = walk(i.body, i.op === "fold" || i.op === "scan" ? [l, l] : [l], need);
          s.push(i.op === "filter" ? me : r?.at(-1) ?? me); break;
        }
        case "if": {
          const c = walk(i.cond, s, need); if (!c) return null;
          if (!c.pop()) need(); // the flag may lie below
          // both branches reach for the same values below; what one leaves, it still has
          const below: Slot[] = [];
          const branch = (code: Instr[]) => { let k = 0; const r = walk(code, c, () => { if (k === below.length) below.push(need()); return below[k++]; }); return { r, k }; };
          const x = branch(i.then), y = branch(i.else);
          const a = x.r && [...below.slice(x.k).reverse(), ...x.r], b = y.r && [...below.slice(y.k).reverse(), ...y.r];
          if (!a && !b) return null;
          s = !a ? b! : !b ? a : merge(a, b); break;
        }
        case "while": {
          const c = walk(i.cond, s, need); if (!c) return null;
          if (!c.pop()) need(); // the flag may lie below
          const b = walk(i.body, c, need);
          s = b ? merge(c, b) : c; break;
        }
      }
    }
    return s;
  }
  const merge = (a: Slot[], b: Slot[]): Slot[] => { const n = Math.min(a.length, b.length); return Array.from({ length: n }, (_, k) => new Set([...a[a.length - n + k], ...b[b.length - n + k]])); };
  const target = (i: Extract<Instr, { body: Instr[] }>) => { for (const b of i.body) if (i.at !== undefined && b.at !== undefined) { link("acts", i.at, b.at); link("acts", b.at, i.at); } };
  const kill = (i: Instr) => { if (i.at !== undefined) at.get(i.at)!.dead = true; for (const k of ["body", "cond", "then", "else"] as const) if (k in i) for (const x of (i as any)[k]) kill(x); };
  const runPart = (name: string): Effect | null => {
    let takes = 0; const h = heads.get(name);
    const r = walk(prog.parts[name], [], () => { takes++; return new Set(h === undefined ? [] : [h]); });
    return r && { takes, gives: r.length };
  };
  for (const m of prog.memo) effects.set(m, { takes: 1, gives: 1 });
  // a recursive part is known once any branch that does not recurse is
  for (let grew = true; grew;) { grew = false; for (const name of Object.keys(prog.parts)) if (!effects.has(name)) { const e = runPart(name); if (e) { effects.set(name, e); grew = true; } } }
  for (const name of Object.keys(prog.parts)) runPart(name);
  walk(prog.main, [], () => new Set());
  return info;
}

function staveMates(src: string, info: WordInfo[]): void {
  let base = 0, row = 0; let group: WordInfo[] = [];
  const flush = () => { for (const a of group) a.staves = group.filter((b) => b !== a && stave(text(src, b)) === stave(text(src, a))).map((b) => b.start); group = []; };
  for (const line of src.split("\n")) {
    const here = info.filter((w) => w.start >= base && w.start < base + line.length);
    if (!line.trim() || here.some((w) => w.kind === "heading" || w.kind === "title")) { flush(); row = 0; }
    else {
      group.push(...here.filter((w) => !["small", "mod", "text", "ornament", "heading"].includes(w.kind)));
      if (row % 3 !== 0) flush(); // after the second half of a long line, and after a full line
      row++;
    }
    base += line.length + 1;
  }
  flush();
}
const text = (src: string, w: { start: number; end: number }) => src.slice(w.start, w.end).normalize("NFC").toLowerCase();

/** part name -> where its heading stands */
function headings(src: string, info: WordInfo[], prog: Program): Map<string, number> {
  const out = new Map<string, number>(), names = Object.keys(prog.parts);
  let n = 0, last = -2;
  for (const w of info) if (w.kind === "heading") {
    const line = src.lastIndexOf("\n", w.start);
    if (line !== last) { if (n < names.length) out.set(names[n++], w.start); last = line; }
  }
  return out;
}
function sameNouns(info: WordInfo[], heads: Map<string, number>, link: (l: "same", a: number, b: number) => void): void {
  const byName = new Map<string, number[]>();
  for (const w of info) if (w.kind === "bind" || w.kind === "get") byName.set(w.gloss!, [...byName.get(w.gloss!) ?? [], w.start]);
  for (const [name, h] of heads) byName.set(name, [...byName.get(name) ?? [], h]);
  for (const places of byName.values()) for (const a of places) for (const b of places) link("same", a, b);
}
