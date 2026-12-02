// Plans the Kjarni program as verse off the page's thread: the search can take seconds on a long program.
import { assemble, plan } from "./havamal.js";
import data from "./data.js";
onmessage = ({ data: src }) => {
  try { postMessage({ plan: plan(assemble(src), data) }); } catch (e) { postMessage({ error: e.message }); }
};
