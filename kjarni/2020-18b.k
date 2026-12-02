empty >ts
read lines map: line() sum print
part line: chars filter: solid() >ts expr()
part solid: " " not: eq
part next: $ts tail >ts
part done: $ts count 0 eq
part atom: $ts #1 >t next() if( $t "(" eq | paren() | $t nums )
part paren: expr() next()
part expr: sums() while( star() | next() sums() mul )
part sums: atom() while( plus() | next() atom() add )
part plus: if( done() | 0 | isplus() )
part isplus: $ts #1 "+" eq
part star: if( done() | 0 | isstar() )
part isstar: $ts #1 "*" eq
