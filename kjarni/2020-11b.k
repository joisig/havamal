read lines grid >raw
$raw keys filter: isseat() >seats
$seats set >ss
$seats map: nbs() frompairs >nb
$seats map: zero() frompairs >g
$g >n
while( changed() | $n >g )
$g values sum print
part isseat: $raw swap index "L" eq
part isthere: $ss swap member
part zero: 0 pair
part val: $g swap index
part changed: $seats map: cell() frompairs >n $n $g not: eq
part cell: >k $nb $k index map: val() sum >c $k new() pair
part new: if( $c 0 eq | 1 | stays() )
part stays: $c 5 lt $k val() and
part nbs: >k $k 0 0 pair n8 map: see() filter: isthere() pair
part see: >d $k $d add until( stop() | $d add )
part stop: dup $raw swap 0 getor "." not: eq
