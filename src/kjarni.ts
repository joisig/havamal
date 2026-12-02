// Kjarni as text: the IR written by hand, under the limits a verse would put on it.
//   main: (optional, first)   part name: / memo name:   start a part; what comes before is the main program
//   ; at the start of a line   a comment
//   5 "text" #2               number, text, take the 2nd element
//   >x $x f()                 bind a noun, read it, call a part
//   map: filter: fold: scan: not:   act on the next token
//   if( cond | then | else )  cond and then: 1-3 words; else: 1-6 (a half)   while( cond | body ) until( cond | body ): 1-3 each
import { MalError, type Instr, PRIMS, type Program, resolve } from "./havamal.ts";

const NUMERALS = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 20, 30, 40, 50, 60, 70, 80, 90, 100, 120, 1000].map(BigInt));
const PREFIX = new Set(["map", "filter", "fold", "scan", "not"]);

/** A number with no numeral of its own is built from those that have one, as a poem would have to. */
function number(n: bigint): Instr[] {
  const num = (x: bigint): Instr => ({ op: "num", n: x }), prim = (name: string): Instr => ({ op: "prim", name });
  if (NUMERALS.has(n)) return [num(n)];
  for (const base of [1000n, 100n]) if (n >= base) {
    const q = n / base, r = n % base;
    return [...(q === 1n ? [num(base)] : [...number(q), num(base), prim("mul")]), ...(r ? [...number(r), prim("add")] : [])];
  }
  const r = n % 10n;
  return [num(n - r), num(r), prim("add")];
}

export function words(c: Instr[]): number {
  return c.reduce((t, i) => t + (i.op === "text" && i.s.length !== 1 ? 0 : "body" in i && i.op !== "while" ? words(i.body) : i.op === "if" ? words(i.cond) + words(i.then) + words(i.else) : i.op === "while" ? words(i.cond) + words(i.body) : 1), 0);
}

/** Comments become spaces, so that every offset still points into the source. */
const uncomment = (src: string) => src.replace(/^[ \t]*;.*$/gm, (m) => " ".repeat(m.length));
const TOKEN = /"((?:[^"\\\n]|\\.)*)"|[^\s"]+|"/g;
const CONTROL = ["if(", "while(", "until(", "|", ")"];

/** The number as the verse has to say it, e.g. 57 -> "50 7 add". */
export function spell(n: bigint): string {
  return number(n).map((i) => i.op === "num" ? String(i.n) : (i as { name: string }).name).join(" ");
}

export function assemble(src: string): Program {
  const clean = uncomment(src);
  const toks = [...clean.matchAll(TOKEN)].map((m) => ({ t: m[0], s: m[1] as string | undefined, i: m.index }));
  let p = 0;
  const lineOf = (i: number) => clean.slice(0, i).split("\n").length;
  const stray = toks.find((x) => x.t === '"');
  if (stray) throw new MalError(`kjarni line ${lineOf(stray.i)}: a quote without its pair on the line`, lineOf(stray.i));
  const fail = (m: string): never => {
    const at = toks[Math.min(p, toks.length) - 1] ?? toks[0], line = at ? lineOf(at.i) : 1;
    throw new MalError(`kjarni line ${line}: ${m} (near ${toks.slice(Math.max(0, p - 4), p + 2).map((x) => x.t).join(" ")})`, line);
  };
  const calls = new Set<string>();
  function one(): Instr[] {
    const i = toks[p]?.i;
    const out = word();
    if (out[0].op !== "if" && out[0].op !== "while") out[0].at = i;
    return out;
  }
  function word(): Instr[] {
    const { t, s } = toks[p++] ?? fail("unexpected end");
    if (s !== undefined) { try { return [{ op: "text", s: JSON.parse(`"${s}"`) }]; } catch { return fail(`bad text ${t}`); } }
    if (/^\d+$/.test(t)) return number(BigInt(t));
    if (/^#[1-9]$/.test(t)) return [{ op: "at", n: Number(t[1]) }];
    if (t[0] === ">") return [{ op: "bind", name: t.slice(1), where: "own" }];
    if (t[0] === "$") return [{ op: "get", name: t.slice(1), where: "own" }];
    if (/^[\p{L}\p{N}_-]+\(\)$/u.test(t)) { calls.add(t.slice(0, -2)); return [{ op: "call", name: t.slice(0, -2) }]; }
    if (t.endsWith(":") && PREFIX.has(t.slice(0, -1))) {
      const body = one();
      if (body.length !== 1 || ["if", "while"].includes(body[0].op)) fail(`${t} acts on one word`);
      return [{ op: t.slice(0, -1), body } as Instr];
    }
    if (t === "if(") { const cond = until("|", 3), then = until("| )", 3), els = toks[p - 1].t === "|" ? until(")", 6) : []; return [{ op: "if", cond, then, else: els }]; }
    if (t === "while(" || t === "until(") return [{ op: "while", negate: t === "until(", cond: until("|", 3), body: until(")", 3) }];
    if (PRIMS.includes(t)) return [{ op: "prim", name: t }];
    return fail(`unknown word ${t}`);
  }
  function until(ends: string, most: number): Instr[] {
    const out: Instr[] = [], stop = ends.split(" ");
    while (p < toks.length && !stop.includes(toks[p].t)) out.push(...one());
    if (p++ >= toks.length) fail(`missing ${ends}`);
    if (out.some((i) => i.op === "if" || i.op === "while")) fail("no choice inside a choice; make it a part");
    if (most && words(out) > most) fail(`${words(out)} words where a verse has room for ${most}`);
    if (!out.length) fail("an empty branch");
    return out;
  }
  const prog: Program = { main: [], parts: {}, memo: [] };
  let cur = prog.main;
  if (toks[0]?.t === "main:") p++;
  while (p < toks.length) {
    const { t } = toks[p];
    if (t === "main:") { p++; fail("main: comes first, or not at all"); }
    if (t === "part" || t === "memo") {
      const name = toks[p + 1]?.t.replace(/:$/, "");
      if (!name || prog.parts[name]) fail(`bad part ${name}`);
      cur = prog.parts[name] = []; if (t === "memo") prog.memo.push(name);
      p += 2;
    } else cur.push(...one());
  }
  for (const c of calls) if (!prog.parts[c]) throw new MalError(`kjarni: no part ${c}`, lineOf(toks.find((x) => x.t === c + "()")!.i));
  resolve(prog);
  return prog;
}

/** Every problem in a Kjarni program: the first, since assembly stops there. For editors. */
export function kcheck(src: string): MalError[] {
  try { assemble(src); return []; } catch (e) { if (e instanceof MalError) return [e]; throw e; }
}

export type KKind = "op" | "num" | "ord" | "text" | "bind" | "get" | "call" | "mod" | "ctl" | "heading" | "comment" | "bad";
/** The kind of every token, for highlighting. Lexical only, like words() for verse. */
export function kwords(src: string): { start: number; end: number; kind: KKind; gloss?: string }[] {
  const out: { start: number; end: number; kind: KKind; gloss?: string }[] = [];
  for (const m of src.matchAll(/^([ \t]*)(;.*)$/gm)) out.push({ start: m.index + m[1].length, end: m.index + m[0].length, kind: "comment" });
  let head = false;
  for (const m of uncomment(src).matchAll(TOKEN)) {
    const t = m[0], w = { start: m.index, end: m.index + t.length };
    const kind = (k: KKind, gloss?: string) => out.push({ ...w, kind: k, gloss });
    if (head) { head = false; kind("heading", t.replace(/:$/, "")); continue; }
    if (m[1] !== undefined) { let s: string | undefined; try { s = JSON.parse(`"${m[1]}"`); } catch { /* shown as bad */ } if (s === undefined) kind("bad"); else kind("text", s); }
    else if (/^\d+$/.test(t)) kind("num", t);
    else if (/^#[1-9]$/.test(t)) kind("ord", t[1]);
    else if (t[0] === ">") kind("bind", t.slice(1)); // as assemble() reads them
    else if (t[0] === "$") kind("get", t.slice(1));
    else if (/^[\p{L}\p{N}_-]+\(\)$/u.test(t)) kind("call", t.slice(0, -2));
    else if (t.endsWith(":") && PREFIX.has(t.slice(0, -1))) kind("mod", t.slice(0, -1));
    else if (CONTROL.includes(t)) kind("ctl", t);
    else if (t === "part" || t === "memo") { head = true; kind("heading", t); }
    else if (t === "main:") kind("heading", "main");
    else if (PRIMS.includes(t)) kind("op", t);
    else kind("bad");
  }
  return out.sort((a, b) => a.start - b.start);
}

/** A program as Kjarni text. Given the poem it came from, each line of Kjarni holds the words of one line of verse. */
export function unassemble(p: Program, src?: string): string {
  const lineOf = (at?: number) => at === undefined || src === undefined ? undefined : src.slice(0, at).split("\n").length;
  const first = (i: Instr): number | undefined => i.at ?? ("cond" in i ? first(i.cond[0]) : undefined);
  const tok = (i: Instr): string => {
    switch (i.op) {
      case "num": return String(i.n);
      case "text": return JSON.stringify(i.s);
      case "at": return `#${i.n}`;
      case "bind": return `>${i.name}`;
      case "get": return "$" + i.name;
      case "call": return `${i.name}()`;
      case "prim": return i.name;
      case "if": return `if( ${seq(i.cond)} | ${seq(i.then)}${i.else.length ? ` | ${seq(i.else)}` : ""} )`;
      case "while": return `${i.negate ? "until" : "while"}( ${seq(i.cond)} | ${seq(i.body)} )`;
      default: return `${i.op}: ${tok(i.body[0])}`;
    }
  };
  const seq = (c: Instr[]) => c.map(tok).join(" ");
  const block = (c: Instr[]) => {
    const rows: string[] = [];
    let line: number | undefined, row: string[] = [];
    for (const i of c) {
      const l = lineOf(first(i));
      if (row.length && l !== undefined && l !== line) { rows.push(row.join(" ")); row = []; }
      if (l !== undefined) line = l;
      row.push(tok(i));
    }
    if (row.length) rows.push(row.join(" "));
    return rows.join("\n");
  };
  const top = src?.split("\n").find((l) => l.trim()), name = top && /^\s*§/.test(top) ? top.trim() : undefined;
  return (name ? `; ${name}\n` : "") + [block(p.main), ...Object.entries(p.parts).map(([n, c]) => `${p.memo.includes(n) ? "memo" : "part"} ${n}:\n${block(c)}`)].join("\n\n") + "\n";
}
