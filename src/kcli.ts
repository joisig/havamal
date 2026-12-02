// deno run --allow-read src/kcli.ts program.k < input
import { run } from "./havamal.ts";
import { assemble } from "./kjarni.ts";
run(assemble(Deno.readTextFileSync(Deno.args[0])), await new Response(Deno.stdin.readable).text(), (s) => console.log(s));
