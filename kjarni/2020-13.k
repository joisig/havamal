read lines >ls $ls #1 nums >t
$ls #2 ints map: wait() min unpack mul print
$ls #2 "," split >ps
$ps 0 $ps count 1 sub range pair zip filter: runs() >bs
empty 0 1 pair append $bs concat fold: sieve() #1 print
part wait: >b $t neg $b mod $b pair
part runs: #1 "x" not: eq
part sieve: >e unpack >st $e #1 nums >b $e #2 >o
  until( good() | $st add ) $st $b mul pair
part good: dup $o add $b mod 0 eq
