// Holds the debugger off the page's thread, so that no single word can freeze it. End terminates the worker.
import { Debugger } from "./havamal.js";
let d;
onmessage = ({ data: m }) => {
  if (m.src !== undefined) d = new Debugger(m.src, m.input, m.kjarni);
  else {
    if (m.what === "step") d.step(); else if (m.what === "over") d.over(); else if (m.what === "back") d.back(); else d.to(new Set(m.breaks));
    d.go();
  }
  postMessage(d.view());
};
