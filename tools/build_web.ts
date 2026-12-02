// deno run -A tools/build_web.ts : bundles src/ and writes web/havamal.js and web/data.js
import { stave } from "../src/havamal.ts";
const MOD_WORDS = { map: "hver hvern hverjum hvers hverja hvor hvorn hvorum hvora".split(" "), filter: ["sem"], fold: ["æ"], scan: ["ey"], not: "ekki eigi skalat skalattu erat verðurat".split(" ") };
const root = import.meta.dirname + "/../";
const r = await new Deno.Command("deno", { args: ["bundle", "--platform", "browser", "-o", root + "web/havamal.js", root + "src/web.ts"], stderr: "piped" }).output();
if (!r.success) throw new Error(new TextDecoder().decode(r.stderr));
const read = (f: string) => Deno.readTextFileSync(root + f);
const rows = (f: string) => read(f).split("\n").filter((l) => l && !l.startsWith("# "));
const ops = rows("lexicon/ops.txt").map((l) => { const i = l.indexOf(":"); return [l.slice(0, i), l.slice(i + 1).trim().split(/\s+/).map((x) => x.replace(/^=/, "").replace(/\/.*/, ""))]; });
const symbols = rows("lexicon/symbols.txt").map((l) => { const m = /^(space|newline|.): (.*?)\s*\|/.exec(l)!; return [m[1], m[2].split(" ")]; });
const numerals = rows("lexicon/numerals.txt").map((l) => { const [n, ...w] = l.split(/\s+/); return [n, w[0].replace(/^=/, "").replace(/\/.*/, "")]; });
const byFirst = (f: string) => Object.fromEntries(rows(f).map((l) => { const [n, ...w] = l.split(/\s+/); return [n, w.map((x) => x.replace(/^=/, "").replace(/\/.*/, ""))]; }));
const numeralWords = byFirst("lexicon/numerals.txt"), ordinalWords = byFirst("lexicon/ordinals.txt");
const godsByStave: Record<string, string[]> = {};
const gods = [...rows("lexicon/gods.txt").map((l) => l.split(" ")[0]), ...rows("lexicon/symbols.txt").flatMap((l) => { const [gen, rest] = l.slice(l.indexOf(": ") + 2).split("|").map((x) => x.trim().split(/\s+/)); return gen.flatMap((g) => [3, 2].map((n) => rest.find((r) => r.slice(0, n) === g.slice(0, n))).find((r) => r) ?? []); })];
for (const w of gods) (godsByStave[stave(w.toLowerCase())] ??= []).push(w[0].toUpperCase() + w.slice(1));
const poems = [...Deno.readDirSync(root + "poems")].map((e) => e.name.replace(".mal", "")).sort().map((n) => [n, read(`poems/${n}.mal`), read(`web/inputs/${n}.txt`)]);
Deno.writeTextFileSync(root + "web/data.js", "export default " + JSON.stringify({ numeralWords, ordinalWords, godsByStave, modWords: MOD_WORDS, ops, symbols, numerals, poems, nouns: read("lexicon/nouns.txt").split(/\s+/).filter(Boolean) }) + ";\n");
