read sections map: deck() game()
flatten reverse dup count 1 swap range mul sum print
part deck: lines tail nums
part game: map pair while( on() | round() ) #1
part on: dup #1 map: count 0 gt fold: and
part round: unpack >seen >p if( $seen $p member | first() | play() )
part first: $p #1 empty pair $seen pair
part play: $p unpack >b >a $a #1 >x $b #1 >y $a tail >a2 $b tail >b2 if( who() | awin() | bwin() ) $seen $p 1 put pair
part who: if( deep() | sub1() | $x $y gt )
part deep: $a2 count $x not: lt $b2 count $y not: lt and
part sub1: $a2 $x take $b2 $y take pair game() #2 count 0 eq
part awin: $a2 $x append $y append $b2 pair
part bwin: $a2 $b2 $y append $x append pair
