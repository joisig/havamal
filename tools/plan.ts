// deno run --allow-read tools/plan.ts kjarni/*.k : can each program be laid out as ljóðaháttur, and in how many stanzas?
import { assemble } from "../src/kjarni.ts";
import { plan, type Words } from "../src/plan.ts";
import data from "../web/data.js";

for (const f of Deno.args) {
  const r = plan(assemble(Deno.readTextFileSync(f)), data as unknown as Words);
  console.log(`${f.replace(/.*\//, "").padEnd(12)} ${String(r.stanzas).padStart(6)} stanzas  ${String(r.parts).padStart(3)} parts  ${r.stuck.length ? "STUCK: " + r.stuck.join(", ") : "fits"}`);
}
