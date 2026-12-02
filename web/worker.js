import { assemble, compile, dump, run } from "./havamal.js";
const MAX = 1_000_000; // characters of output; a poem that prints forever must not swamp the page
onmessage = ({ data: { src, input, kjarni } }) => {
  const start = performance.now();
  let buf = "", total = 0, sent = start;
  const trace = {};
  const flush = () => { if (buf) postMessage({ out: buf }); buf = ""; sent = performance.now(); };
  try {
    const prog = kjarni ? assemble(src) : compile(src);
    postMessage({ ir: dump(prog) });
    run(prog, input, (line) => {
      total += line.length + 1;
      if (total > MAX) throw new Error("Stopped: more than a million characters of output.");
      buf += line + "\n";
      if (performance.now() - sent > 50) flush();
    }, trace);
    flush();
    postMessage({ trace });
    postMessage({ done: Math.round(performance.now() - start) });
  } catch (e) {
    flush();
    postMessage({ trace });
    postMessage({ error: e.message });
  }
};
