map >rules map >lit
read sections unpack >msgs lines map: rule() drop
$rules 8 "42 | 42 8" "|" split ints put 11 "42 31 | 42 11 31" "|" split ints put >rules
$msgs lines filter: ok() count print
part rule: >l $l ":" split unpack >b nums >k if( $b "\"" member | addlit() | addalts() ) 0
part addlit: $lit $k $b #3 put >lit
part addalts: $rules $k $b "|" split ints put >rules
part ok: chars >c 1 $c count range $c pair zip frompairs >sm 0 1 match() $c count 1 add member
part match: >p >r if( $lit $r member | char() | alts() )
part char: if( same() | hit() | empty )
part same: $sm $p 0 getor $lit $r index eq
part hit: empty $p 1 add append
part alts: $rules $r index map: alt() flatten
part alt: >q empty empty $p append append $q concat fold: then()
part then: >r2 map: go() flatten
part go: $r2 swap match()
