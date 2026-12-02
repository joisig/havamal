// Kjarni as text: the IR written by hand, under the limits a verse would put on it.
//   part name: / memo name:   start a part; what comes before is the main program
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

export function assemble(src: string): Program {
  const toks = [...src.replace(/^\s*;.*$/gm, "").matchAll(/"((?:[^"\\]|\\.)*)"|[^\s"]+|"/g)].map((m) => ({ t: m[0], s: m[1] as string | undefined }));
  let p = 0;
  const stray = toks.find((x) => x.t === '"');
  if (stray) throw new MalError("kjarni: a quote without its pair");
  const fail = (m: string): never => { throw new MalError(`kjarni: ${m} (near ${toks.slice(Math.max(0, p - 4), p + 2).map((x) => x.t).join(" ")})`); };
  const calls = new Set<string>();
  function one(): Instr[] {
    const { t, s } = toks[p++] ?? fail("unexpected end");
    if (s !== undefined) return [{ op: "text", s: JSON.parse(`"${s}"`) }];
    if (/^\d+$/.test(t)) return number(BigInt(t));
    if (/^#[1-9]$/.test(t)) return [{ op: "at", n: Number(t[1]) }];
    if (t[0] === ">") return [{ op: "bind", name: t.slice(1), where: "own" }];
    if (t[0] === "$") return [{ op: "get", name: t.slice(1), where: "own" }];
    if (/^\w+\(\)$/.test(t)) { calls.add(t.slice(0, -2)); return [{ op: "call", name: t.slice(0, -2) }]; }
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
  while (p < toks.length) {
    const { t } = toks[p];
    if (t === "part" || t === "memo") {
      const name = toks[p + 1]?.t.replace(/:$/, "");
      if (!name || prog.parts[name]) fail(`bad part ${name}`);
      cur = prog.parts[name] = []; if (t === "memo") prog.memo.push(name);
      p += 2;
    } else cur.push(...one());
  }
  for (const c of calls) if (!prog.parts[c]) throw new MalError(`kjarni: no part ${c}`);
  resolve(prog);
  return prog;
}
