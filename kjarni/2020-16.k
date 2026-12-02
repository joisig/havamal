read sections >s
$s #1 lines ints >rules
$s #1 lines >names
$s #2 lines last ints >mine
$s #3 lines tail ints >near
$near flatten filter: bad() sum print
$near filter: allok() zip >cols
map >used 1 >prod
1 $rules count range map: cand() >cands
while( more() | round() )
$prod print
part bad: >v $rules map: fits() none
part allok: map: bad() none
part fits: >r $r 2 take in() $r 2 skip in() or
part in: unpack $v lt swap $v gt not: or
part cand: >ri $rules $ri index >r 1 $cols count range filter: colok() >cs $ri $cs pair
part colok: $cols swap index map: miss() none
part miss: >v $r not: fits()
part more: $used count $rules count lt
part round: $cands map: try() drop
part try: unpack >cs >ri $cs filter: free() >r if( single() | assign() | 0 )
part single: $r count 1 eq
part assign: $used $r #1 1 put >used if( departs() | gather() | 0 )
part departs: $names $ri index "departure" member
part gather: $prod $mine $r #1 index mul >prod 0
part free: $used swap not: member
