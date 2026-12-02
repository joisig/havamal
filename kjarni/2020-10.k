read lines nums 0 append sort dup last 3 add append steps
dup 1 eq sum swap 3 eq sum mul print
read lines nums 0 append set >s
read lines nums max ways() print
memo ways: >x if( $x 0 eq | 1 | more() )
part more: if( $s $x member | three() | 0 )
part three: $x 1 sub ways() $x 2 sub ways() add $x 3 sub ways() add
