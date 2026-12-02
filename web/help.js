// One line of help per operation. tests/web_test.ts checks that none is missing.
export const HELP = {
  read: "→ all input as text", lines: "text → list of lines", sections: "text → list of blank-line-separated blocks", words: "text → list of words", chars: "text → list of characters",
  nums: "text → integer; on a list, every element", split: "text sep → list; on a list, every element", print: "prints the top value", pad: "value width → right-aligned text", text: "integer → text", halt: "ends the program",
  dup: "a → a a", drop: "a →", swap: "a b → b a",
  add: "a b → a+b, elementwise", sub: "a b → a−b, elementwise", mul: "a b → a×b, elementwise", div: "a b → a÷b rounded down, elementwise", mod: "a b → remainder, elementwise", pow: "a b → a to the b", neg: "a → −a, elementwise", absdiff: "a b → |a−b|, elementwise",
  eq: "a b → 1 if equal, elementwise", gt: "a b → 1 if a > b, elementwise", lt: "a b → 1 if a < b, elementwise", and: "1/0 1/0 → both, elementwise", or: "1/0 1/0 → either, elementwise", none: "list of 1/0 → 1 if none is 1", any: "list of 1/0 → 1 if any is 1",
  sum: "list → sum", count: "list, text, map or queue → size", max: "list → largest", min: "list → smallest", sort: "list → sorted", reverse: "list or text → reversed", unique: "list → without repeats (no maps in it)", freq: "list → [value, count] pairs (no maps in it)", last: "list or text → last element", tail: "list or text → all but the first",
  steps: "list → differences between neighbours", pairs: "list → pairs of neighbours", zip: "list of lists → transposed", pair: "a b → [a, b]", unpack: "[a, b] → a b", concat: "list list, or text text → joined", append: "list value → list", empty: "→ empty list", range: "a b → list from a to b", index: "list number, or map key → element", member: "list value, map key, or text text → 1/0", flatten: "list of lists → list",
  map: "→ empty map", put: "map key value → map", getor: "map key default → value", delete: "map key → map", keys: "map → keys in order", values: "map → values in key order", set: "list → map of each element to 1", frompairs: "[key, value] pairs → map", grid: "list of rows → map of [row, column]", n4: "[row, column] → 4 neighbours", n8: "[row, column] → 8 neighbours",
  ints: "text → list of every integer in it; on a list, every element", take: "list or text, n → its first n", skip: "list or text, n → all after its first n",
  queue: "→ empty priority queue", enqueue: "queue value → queue", dequeue: "queue → queue and its smallest value",
  xor: "a b → bits in exactly one, elementwise", band: "a b → bits in both, elementwise", bor: "a b → bits in either, elementwise", shl: "a n → bits moved up n, elementwise", shr: "a n → bits moved down n, elementwise",
};
