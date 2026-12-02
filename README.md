# Hávamál

```
Vits er þörf,              There is need of wits
þeim er víða ratar;        for him who fares far;
dælt er heima hvat;        things are simple at home;
at augabragði verðr,       but will have eyebrows raised at him
sá er ekki kann            he who knows nothing
ok með snotrum sitr.       and sits with the wise.
```

*Hávamál, stanza 5*

A programming language written in ljóðaháttur, the metre of the Old Norse poem Hávamál. *Mál* also means language.

A word is code if and only if it carries the alliteration. Everything else is ornament.

```
Greiðir sá best             He untangles best
   er greinir á milli,        who tells things apart,      unpack, absolute differences
Sif ann þeim er safnar;     Sif loves him who gathers;     sum
kveður sá satt              he speaks true
   er Kvasi treystir,         who trusts in Kvasir,        print
þó mun Dvalinn deyja.       yet Dvalinn shall die.         halt
```

Programs are words in a row working on a stack, with lists as values, after [Joy](https://en.wikipedia.org/wiki/Joy_(programming_language)). Arithmetic on whole lists and the modifiers come from [APL](https://en.wikipedia.org/wiki/APL_(programming_language)). The full definition is in [SPEC.md](SPEC.md).

## Run it

You need [Deno](https://docs.deno.com/runtime/getting_started/installation/) 2.4 or later. On macOS: `brew install deno`.

**Run a poem** on input from a file:

    deno run --allow-read src/cli.ts poems/2025-01a.mal < web/inputs/2025-01a.txt

**See the poem as Kjarni**, the intermediate form that runs:

    deno run --allow-read src/cli.ts --ir poems/2025-01a.mal

**Open the editor and guide** in a browser. Any static web server will do:

    deno run --allow-net --allow-read --allow-sys jsr:@std/http/file-server --port 8000 web
    # or: python3 -m http.server -d web 8000

Then open http://localhost:8000. Hover over a word to see what it does. Tick **Prototype in Kjarni** to write Kjarni beside the poem: hover shows the heiti for each Kjarni word by stave, a planner says how many stanzas it needs, and **Compare** checks that both print the same.

**Run a program written in Kjarni**, for trying an algorithm before versifying it:

    deno run --allow-read src/kcli.ts kjarni/2020-10.k < input.txt

## Change it

    deno test --allow-read tests/                  # run the tests
    deno run -A tools/build_web.ts                 # rebuild web/ after changing src/, lexicon/ or poems/
    deno run --allow-read tools/plan.ts kjarni/*.k # can these programs be laid out as verse?

After changing `lexicon/`, rebuild the inflections first. This needs [uv](https://docs.astral.sh/uv/):

    uv run --no-project -p 3.12 --with islenska python tools/build_lexicon.py

| Folder | Holds |
|---|---|
| `poems/` | programs in verse (`.mal`). Those with a year are Advent of Code; `disablot` sorts with a priority queue and `hamskipti` finds the number without a pair |
| `kjarni/` | programs in the intermediate form (`.k`) |
| `lexicon/` | operations and their heiti, nouns, gods, numerals |
| `src/` | compiler and interpreter |
| `web/` | the editor and guide, as static files |

## License and credits

The code, poems and documents are under the [MIT license](LICENSE). The inflections are not: `src/lexicon.json`, and the copy of it inside `web/havamal.js`, derive from BÍN and stay under CC BY-SA 4.0.

Inflections come from [BÍN](https://bin.arnastofnun.is/), Beygingarlýsing íslensks nútímamáls, © Stofnun Árna Magnússonar í íslenskum fræðum, under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

Designed and written with the help of Claude. Some poems and Kjarni programs solve [Advent of Code](https://adventofcode.com) puzzles; puzzle texts and inputs are not included.
