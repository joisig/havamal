# The Hávamál language

A concatenative, list-processing language written in ljóðaháttur. A word is code if and only if it carries the alliteration.

Pipeline: verse → scansion and lexicon → Kjarni (IR) → interpreter. Planned: Kjarni → WasmGC, checked against the interpreter.

## 1. Form
- Blocks are separated by blank lines. A block is either a six-line stanza or a one-line heading.
- A stanza is two halves. Each half is a long line (two lines of text) and a full line.
- A long line has 1–2 staves in its first line and exactly one in its second. A full line has 2–3 staves.
- All staves in a long line, or in a full line, share one alliteration class.
- At most one no-op god per long line and per full line. A genitive that pushes a symbol does not count.

**Classes.** The first sounds of the word: all vowels and *j* together; *sp st sk sl sm sn* each alone; *hv* with *k*; otherwise the first letter.

**Words.**
| Kind | Stave | Executes |
|---|---|---|
| program word (`lexicon/*.txt`, every listed inflected form) | must | yes |
| god, place or heirloom (`gods.txt`, `symbols.txt`) | must | no; but a genitive in `symbols.txt` pushes its symbol |
| compound in *-rún* (*limrún*) | must | pushes its first letter; definite (*limrúnin*) is upper case |
| small word (`small.txt`) | never | only the modifiers and openers in section 4 |
| anything else (ornament) | must not | no |
| literal „…“ | outside the metre | pushes text |

Violations are compile errors. The lexicon build fails if a form belongs to two program words. A form that is also a small word counts only as a small word (*mundu*, *vil*). Not checked: lifts, line length, position of the höfuðstafur, spelling of ornament.

## 2. Values
64-bit integers (overflow traps), text, lists, persistent maps, persistent priority queues. A queue cannot be a map key, and cannot hold maps or queues. Map keys are integers, text or lists of them; *unique*, *freq* and *set* treat their elements as keys, so a map among them traps. Truth is 1 or 0. All runtime errors trap.

## 3. Words
Code runs in reading order on a stack.
- **Cardinals** push a number. **Ordinals** take that element (1-based) of a list or text.
- **Nouns** from `nouns.txt`: the indefinite form pops and binds, the definite form (suffixed article) pushes. A noun that the main program binds is shared: any part may read or rebind it. A noun that a part binds is its own. A noun that a part reads but does not bind is its caller's; this is how a filter or map uses a local noun (*sem vík*, where *Víkurþáttur* reads the noun). A noun that no caller binds is a compile error.
- **Heading** `Dómsþáttur` defines a part named by the noun *dómur*. Any form of that noun then calls it. Stanzas before the first heading are the main program.
- **Memory:** `Dómsþáttur Munins` is memoised. It takes exactly one value that could be a map key (a pair or list for several values; a map is not allowed) and leaves one. It may not rebind shared nouns, read its caller's nouns, read input, print or halt. Rebinding a shared noun clears all memory.
- **Old Norse spelling:** masculine nouns and gods also take *-r* (*hestr, Baldr*). *Maðr, gestr, vinr, gumi* are free ornament.

Operations (heiti in `lexicon/ops.txt`; top of stack rightmost):
| Op | Effect | Op | Effect |
|---|---|---|---|
| read | → text (all input) | print | v → |
| lines, sections, words, chars | text → list | nums | text → int, elementwise |
| split | text sep → list, elementwise on the left | pad | v width → text, right-aligned |
| add sub mul div mod absdiff neg | elementwise; div floors | eq gt lt and or | elementwise, 1/0; *a b gt* is a > b |
| dup drop swap halt | | empty | → [] |
| sum count max min sort reverse unique last tail | list → | freq | list → [[value, count]…] |
| steps | list → b−a of neighbours | pairs | list → [a,b] of neighbours |
| zip | list of lists → transposed | pair / unpack | a b ↔ [a,b] |
| concat, append | list list / list v → list | range | a b → [a..b] |
| index | list i, or map k → v | member | list v, map k or text text → 1/0 |
| map | → empty map | put / delete | map k v → map / map k → map |
| getor | map k default → v | keys, values | map → list, in key order |
| set | list → map to 1 | frompairs | [[k,v]…] → map |
| grid | list of rows → map of [row,col] | n4, n8 | [row,col] → neighbours |
| flatten | list of lists → list | none, any | list of 1/0 → 1/0 |
| text | int → text | pow | a b → a^b |
| ints | text → every integer in it, elementwise; a minus right after a letter or digit is not a sign | take, skip | list or text, n → first n / the rest; traps if there are fewer |
| queue | → empty queue (*dísir*) | enqueue / dequeue | queue v → queue / queue → queue, smallest v |
| xor band bor | bits, elementwise (*hamskipti*, *Svaðilfari*, *Sleipnir*) | shl, shr | a n → shifted; shr keeps the sign |

## 4. Syntax in small words
- Modifiers apply to the next program word: *hver* and *hvor* map, in any form but *hvort* (also "whether"), *sem* filters, *æ* folds, *ey* scans, *ekki / eigi / skalat / erat / verðurat* negates. They stack. The word must come in the same half (in an *Ef*, *Meðan* or *Unz* half: the same long or full line; an *En* half is an ordinary half); otherwise it is a compile error. A literal between a modifier and its word does not take the modifier. A map, filter, fold or scan body sees only its own arguments.
- A half that opens with *Ef*: the long line is the condition, the full line runs if it is 1. If the first half opens with *Ef* and the second with *En*, the whole second half is the else.
- A half that opens with *Meðan* (while) or *Unz* (until) loops its full line; the long line is the condition.

Recursion through parts plus unbounded lists makes it Turing complete. About a million pending calls or loops trap as *of djúp endurkvæmni*; tail calls take no room.

## 5. Kjarni as text
`src/kjarni.ts` reads the IR as text, within the limits of verse: a condition and a then-branch hold 1–3 words, an else 1–6, a loop body 1–3, and a number without a numeral is built from those that have one. The syntax is at the top of that file. `tools/plan.ts` finds whether a program can be laid out so that every line alliterates, and in how many stanzas.

## 6. Tools
See [README.md](README.md). Inflections come from BÍN (Beygingarlýsing íslensks nútímamáls, Stofnun Árna Magnússonar í íslenskum fræðum), CC BY-SA 4.0. `src/lexicon.json` is derived from it.
