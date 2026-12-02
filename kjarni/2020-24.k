map "e" 1 0 pair put "w" 1 neg 0 pair put "se" 0 1 pair put "nw" 0 1 neg pair put "sw" 1 neg 1 pair put "ne" 1 1 neg pair put >dirs
read lines map: walk() freq filter: odd() map: #1 >cells
$cells count print
100 while( dup 0 gt | tick() ) drop
$cells count print
part walk: chars >cs empty 0 0 pair "" pair append $cs concat fold: step() #1
part step: >ch unpack $ch concat >key >pos if( $dirs $key member | moved() | $pos $key pair )
part moved: $pos $dirs $key index add "" pair
part odd: #2 2 mod
part tick: gen() 1 sub
part gen: $cells set >alive $dirs values >offs $cells map: near() flatten freq filter: lives() map: #1 >cells
part near: >c $offs map: plus()
part plus: $c add
part lives: unpack >n >c if( pairs2() | 1 | stays() )
part pairs2: $n 2 eq
part stays: $n 1 eq $alive $c member and
