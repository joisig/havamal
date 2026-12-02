// Runs a poem word by word. Between words everything can be looked at; going back re-runs from the start.
import { assemble } from "./kjarni.ts";
import { compile, Halt, MalError, preview, start, type Task } from "./havamal.ts";

export type View = {
  word?: number; // where the word about to run starts; undefined once the poem is over
  stacks: string[][]; // innermost first, top value first
  nouns: { name: string; value: string; shared: boolean }[];
  chain: string[]; // what is under way, outermost first
  steps: number; output: string; ended?: string;
};
export class Debugger {
  private m!: ReturnType<typeof start>;
  private out = ""; private steps = 0; private ended?: string; private past: number[] = [];
  private prog;
  /** `kjarni`: the source is Kjarni text, not verse. */
  constructor(src: string, private input: string, kjarni = false) { this.prog = kjarni ? assemble(src) : compile(src); this.load(); }
  private load() {
    this.out = ""; this.steps = 0; this.ended = undefined;
    this.m = start(this.prog, this.input, (s) => { this.out += s + "\n"; if (this.out.length > 1_000_000) throw new MalError("Stopped: more than a million characters of output."); }, { keepTails: true });
    this.guard(() => this.settle());
  }
  private guard(f: () => void) {
    try { f(); } catch (e) {
      if (e instanceof Halt) this.ended = "Halted";
      else if (e instanceof MalError || e instanceof RangeError) this.ended = e.message;
      else throw e;
    }
  }
  private top = (): Task | undefined => this.m.tasks[this.m.tasks.length - 1];
  private next() { const t = this.top(); return t?.k === "code" ? t.code[t.pc] : undefined; }
  /** Goes on to the next word of the poem, through whatever is not a word. */
  private settle() {
    while (this.m.tasks.length && this.next()?.at === undefined) this.m.step();
    if (!this.m.tasks.length) this.ended = "Done";
  }
  private one() { if (this.ended) return; this.steps++; this.guard(() => { this.m.step(); this.settle(); }); }
  get word() { return this.ended ? undefined : this.next()?.at; }

  /** Each of these sets off; `go` runs on until it gets there. */
  step(): void { this.past.push(this.steps); this.one(); }
  private goal?: () => boolean;
  over(): void { const depth = this.m.tasks.length; this.past.push(this.steps); this.one(); this.goal = () => this.m.tasks.length <= depth; }
  to(breaks: Set<number>): void { this.past.push(this.steps); this.one(); this.goal = () => this.word !== undefined && breaks.has(this.word); }
  back(): void {
    const to = this.past.pop();
    if (to === undefined) return;
    this.load();
    this.goal = () => this.steps >= to;
  }
  go(): void {
    while (this.goal && !this.ended && !this.goal()) this.one();
    this.goal = undefined;
  }
  view(): View {
    const stacks: string[][] = [], seen = new Set<unknown>(), chain: string[] = [];
    for (let i = this.m.tasks.length - 1; i >= 0 && stacks.length < 12; i--) {
      const s = this.m.tasks[i].s;
      if (!seen.has(s)) { seen.add(s); stacks.push([...s].reverse().slice(0, 60).map((v) => preview(v, 120))); }
    }
    if (!seen.has(this.m.stack) && !this.m.tasks.length) stacks.push([...this.m.stack].reverse().slice(0, 60).map((v) => preview(v, 120)));
    for (const t of this.m.tasks) {
      if (t.k === "code" && t.part) chain.push(t.part);
      else if (t.k === "each" || t.k === "fold") chain.push(`${t.op} ${Math.min(t.n + (t.k === "fold" ? 1 : 0), t.l.length)}/${t.l.length}`);
    }
    const nouns: View["nouns"] = [], frame = [...this.m.tasks].reverse().find((t) => t.k === "code");
    if (frame?.k === "code" && frame.f !== this.m.globals) for (const [name, c] of frame.f) if (c.v !== undefined) nouns.push({ name, value: preview(c.v, 120), shared: false });
    for (const [name, c] of this.m.globals) if (c.v !== undefined) nouns.push({ name, value: preview(c.v, 120), shared: true });
    return { word: this.word, stacks, nouns, chain: chain.slice(-40), steps: this.steps, output: this.out, ended: this.ended };
  }
}
