0 >and
map >mem 0 >or
read lines map: line() drop
$mem values sum print
part line: >l if( $l "mask" member | setmask() | setmem() ) 0
part bits: fold: two()
part two: swap 2 mul add
part setmask: $l 7 skip chars >m $m 1 text eq bits() >or 1 $m 0 text eq sub bits() >and
part setmem: $l ints unpack >v >a $mem $a $v $or bor $and band put >mem
