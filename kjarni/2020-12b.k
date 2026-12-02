10 1 pair >w
map "N" 0 1 pair put "S" 0 1 neg pair put "E" 1 0 pair put "W" 1 neg 0 pair put >dirs
0 0 pair >s
read lines map: cmd() drop
$s 0 absdiff sum print
part cmd: >l $l tail nums >n $l #1 >c
  if( "NSEW" $c member | moves() | other() ) 0
part other: if( ahead() | go() | turn() )
part ahead: $c "F" eq
part go: $w $n mul $s add >s
part turn: amount() while( dup 0 gt | spin() ) drop
part amount: if( $c "L" eq | left() | $n )
part spin: 90 sub rot()
part left: 360 $n sub
part rot: $w unpack swap neg pair >w
part moves: $dirs $c index $n mul $w add >w
