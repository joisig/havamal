30000000 >end
read ints >l
$l reverse tail reverse >h
$h 1 $h count range pair zip frompairs >m
$l last >n $l count >t
while( $t $end lt | step() )
$n print
part step: $t $m $n $t getor sub >d $m $n $t put >m $d >n $t 1 add >t
