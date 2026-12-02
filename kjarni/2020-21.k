read lines map: food() >foods
$foods map: #2 flatten unique sort >als
$als map: cand() >cands
$cands map: #2 flatten set >bad
$foods map: #1 flatten filter: good() count print
map >used map >res
while( more() | round() )
$res values fold: comma() print
part food: "(contains " split unpack ")" split #1 ", " split swap words swap pair
part cand: >al $al $foods filter: has() map: #1 fold: inter() pair
part has: #2 $al member
part inter: set >b filter: inb()
part inb: $b swap member
part good: $bad swap not: member
part more: $res count $als count lt
part round: $cands map: try() drop
part try: >e $e #2 filter: unused() >r if( single() | take1() | 0 )
part single: $r count 1 eq
part unused: $used swap not: member
part take1: $used $r #1 1 put >used $res $e #1 $r #1 put >res 0
part comma: >b "," concat $b concat
