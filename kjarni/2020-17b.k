1 neg 1 range >d3 empty empty append map: ext() flatten map: ext() flatten map: ext() flatten map: ext() flatten >offs
read lines grid >g $g keys filter: on() map: deep() >cells
6 while( dup 0 gt | tick() )
 drop
$cells count print
part on: $g swap index "#" eq
part ext: >o $d3 map: app()
part app: $o swap append
part tick: gen() 1 sub
part gen: $cells set >alive $cells map: near() flatten freq filter: lives() map: #1 >cells
part near: >c $offs map: plus()
part plus: $c add
part lives: unpack >n >c if( born() | 1 | stays() )
part born: $n 3 eq
part stays: $n 4 eq $alive $c member and
part deep: 0 append 0 append
