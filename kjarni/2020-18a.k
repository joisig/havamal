empty >ts
read lines map: line() sum print
part line: chars filter: solid() >ts expr()
part solid: " " not: eq
part next: $ts tail >ts
part done: $ts count 0 eq
part atom: $ts #1 >t next() if( $t "(" eq | paren() | $t nums )
part paren: expr() next()
part expr: atom() while( more() | opstep() )
part more: if( done() | 0 | $ts #1 ")" not: eq )
part opstep: $ts #1 >op next() atom() if( plus() | add | mul )
part plus: $op "+" eq
