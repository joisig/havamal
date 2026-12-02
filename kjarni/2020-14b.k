0 >xm 0 >offs 0 35 range reverse map: pw() >pows
map >mem 0 >or
read lines map: line() drop
$mem values sum print
part line: >l if( $l "mask" member | setmask() | setmem() ) 0
part bits: fold: two()
part two: swap 2 mul add
part pw: 2 swap pow
part setmask: $l 7 skip chars >m $m 1 text eq bits() >or
  $m "X" eq $pows mul filter: some() >xs $xs sum >xm
  empty empty 0 append append $xs concat fold: grow() >offs
part some: 0 gt
part grow: >b dup $b add concat
part setmem: $l ints unpack >v >a $a $or bor $xm bor $xm sub $offs add map: put1() drop
part put1: $mem swap $v put >mem 0
