"""Build src/lexicon.json from lexicon/*.txt and BÍN (package `islenska`; BÍN data CC BY-SA 4.0)."""
import re,json,collections,pathlib,sys
from islenska import Bin
b=Bin(); R=pathlib.Path(__file__).parent.parent; L=R/'lexicon'
NOUN={'kk','kvk','hk'}
def lines_sym(): return [l for l in (L/'symbols.txt').read_text().splitlines() if l and not l.startswith('# ')]
def lines(f): return [l for l in (L/f).read_text().splitlines() if l.strip() and not l.startswith('#')]
# Old Norse nominative: hestur -> hestr
def old_r(m): return m.mark=='NFET' and m.bmynd.endswith('ur')
def forms(lemma,ofl):
    _,ms=b.lookup_lemmas(lemma); ids={m.bin_id for m in ms if m.ofl==ofl and m.ord==lemma}
    if not ids: sys.exit(f'not in BÍN: {lemma}/{ofl}')
    out=set()
    for i in ids:
        for m in b.lookup_id(i):
            if '-' in m.bmynd: continue
            # verbs: skip adjectival past participles and middle voice; adjectives: positive/superlative all
            if ofl=='so' and (m.mark.startswith('LHÞT') or m.mark.startswith('LH-') or m.mark.startswith('MM') or m.mark.startswith('OP')): continue
            if ofl=='lo' and m.mark.startswith('MST'): continue
            out.add((m.bmynd.lower(), 'gr' in m.mark))
            if ofl=='kk' and old_r(m): out.add((m.bmynd.lower()[:-2]+'r', False))
    return out
small=set(w for l in lines('small.txt') for w in l.split())
table={}; dropped=[]; clash=collections.defaultdict(set)
def put(form,tok,who):
    if form in small:
        dropped.append((who,form,'small word')); return
    if form in table and table[form][0]!=tok: clash[form]|={table[form][1],who}
    table.setdefault(form,(tok,who))
for l in lines('ops.txt'):
    op,h=l.split(':')
    for x in h.split():
        if x[0]=='=': put(x[1:],['op',op],x)
        else:
            for f,_ in forms(*x.split('/')): put(f,['op',op],x)
for fn,k in (('numerals.txt','num'),('ordinals.txt','ord')):
    for l in lines(fn):
        n,*h=l.split()
        for x in h:
            for f in ([x[1:]] if x[0]=='=' else [f for f,_ in forms(*x.split('/'))]): put(f,[k,int(n)],f'{k}{n}')
for l in lines('gods.txt'):
    for w in l.split():
        w=w.lower(); put(w,['god',w],w)
        if w.endswith('ur'): put(w[:-2]+'r',['god',w],w)
for l in lines_sym():
    sym,rest=re.match(r'(space|newline|.): (.*)',l).groups(); sym={'space':' ','newline':'\n'}.get(sym,sym)
    gen,other=rest.split('|')
    for w in gen.split(): put(w,['sym',sym],w)
    for w in other.split():
        put(w,['god',w],w)
        if w.endswith('ur'): put(w[:-2]+'r',['god',w],w)
# a form claimed by two program words fails the build
amb={f:sorted(v) for f,v in clash.items()}
nouns={}
for w in ' '.join(lines('nouns.txt')).split():
    if w in nouns: continue
    ofls=[o for o in NOUN if any(m.ofl==o and m.ord==w for m in b.lookup_lemmas(w)[1])]
    if not ofls: sys.exit(f'noun not in BÍN: {w}')
    ids={m.bin_id for m in b.lookup_lemmas(w)[1] if m.ord==w and m.ofl in NOUN}
    ids=sorted(ids)[:1] if len(ids)>1 else sorted(ids)
    ind,de=set(),set()
    for m in b.lookup_id(ids[0]):
        (de if 'gr' in m.mark else ind).add(m.bmynd.lower())
        if m.ofl=='kk' and old_r(m): ind.add(m.bmynd.lower()[:-2]+'r')
    # record every collision: indefinite/definite of the same noun, or with a program word
    for f in (ind&de): amb[f]=sorted(set(amb.get(f,[]))|{w+' (indef.)',w+' (def.)'})
    for f in (ind|de)-small:
        if f in table: amb[f]=sorted(set(amb.get(f,[]))|{w,table[f][1]})
    bad=(ind&de)|{f for f in ind|de if f in table or f in amb}
    if bad & {w}: dropped.append((w,w,'taken')); continue
    nouns[w]=(ind-bad-small,de-bad-small)
for w,(ind,de) in nouns.items():
    for s,k in((ind,'bind'),(de,'get')):
        for f in s:
            if f in table and table[f][0][1]!=w: amb.setdefault(f,[]); amb[f]=sorted(set(amb[f])|{w,table[f][1]})
            else: table[f]=([k,w],w)
for f in amb: table[f]=(['amb',', '.join(amb[f])],'')
if amb: sys.exit(f'ambiguous forms, fix lexicon/: {amb}')
(R/'src/lexicon.json').write_text(json.dumps({'words':{f:t for f,(t,_) in sorted(table.items())},'small':sorted(small)},ensure_ascii=False,separators=(',',':')).replace('],"','],\n"')+'\n')
print(len(table),'forms;',len(nouns),'nouns;',len(amb),'ambiguous'); 
print('ambiguous:',amb); print('dropped:',dropped)
