read sections map: deck() unpack >b >a
while( both() | round() )
$a $b concat reverse dup count 1 swap range mul sum print
part deck: lines tail nums
part both: $a count 0 gt $b count 0 gt and
part round: $a #1 >x $b #1 >y if( $x $y gt | awin() | bwin() )
part awin: $a tail $x append $y append >a $b tail >b
part bwin: $b tail $y append $x append >b $a tail >a
