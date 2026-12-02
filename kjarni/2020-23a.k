read lines #1 chars nums >l 100 >moves
$l pairs frompairs $l last $l #1 put >nx
$l #1 >cur $l count >max
$moves while( dup 0 gt | tick() ) drop
0 $nx 1 index while( dup 1 not: eq | dig() ) drop print
part tick: move() 1 sub
part move: $nx $cur index >a $nx $a index >b $nx $b index >c $nx $c index >d
  $cur dec() while( picked() | dec() ) >t
  $nx $c $nx $t index put $t $a put $cur $d put >nx $d >cur
part dec: if( dup 1 eq | drop $max | 1 sub )
part picked: >v $v $v $a eq $v $b eq or $v $c eq or
part dig: >v 10 mul $v add $nx $v index
