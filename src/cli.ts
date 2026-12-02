// deno run --allow-read src/cli.ts [--ir] poem.mal < input
import { compile, dump, run } from "./havamal.ts";
const ir = Deno.args[0] === "--ir";
const prog = compile(Deno.readTextFileSync(Deno.args.at(-1)!));
if (ir) console.log(dump(prog));
else run(prog, await new Response(Deno.stdin.readable).text(), (s) => console.log(s));
