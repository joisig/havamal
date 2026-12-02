map >tops map >lefts
read sections map: tile() map: orient() flatten >os
$os map: index1() drop
$os filter: corner() >cs
$cs map: #1 unique fold: mul print
"                  # \n#    ##    ##    ###\n #  #  #  #  #  #   " lines grid >mg
$mg keys filter: monon() >mk $mk map: rel() >mon
empty $cs #1 append until( bottomed() | lower() )
map: across() flatten >img
$img flatten "#" eq sum $img all8() map: hunt() sum $mon count mul sub print
part tile: lines >ls $ls #1 ints #1 $ls tail map: chars pair
part orient: unpack >m >id $m all8() map: withid()
part withid: $id swap pair
part all8: >a $a four() $a zip four() concat
part four: >x empty $x append $x rot() append $x rot() rot() append $x rot() rot() rot() append
part rot: reverse zip
part top: #2 #1
part left: #2 zip #1
part index1: >o $tops $o top() $tops $o top() empty getor $o append put >tops
  $lefts $o left() $lefts $o left() empty getor $o append put >lefts 0
part corner: >o $o top() lonely() $o left() lonely() and
part lonely: $tops swap index count 1 eq
part other: #1 $o #1 not: eq
part below: >o $tops $o #2 last empty getor filter: other()
part right: >o $lefts $o #2 zip last empty getor filter: other()
part bottomed: dup last below() count 0 eq
part lower: dup last below() #1 append
part ended: dup last right() count 0 eq
part further: dup last right() #1 append
part across: >o empty $o append until( ended() | further() ) map: core() zip map: flatten
part core: #2 inner() zip inner() zip
part inner: tail reverse tail reverse
part monon: $mg swap index "#" eq
part rel: $mk #1 sub
part hunt: grid >g $g keys filter: hash() >hs $hs set >h $hs filter: here() count
part hash: $g swap index "#" eq
part here: >p $mon map: gap() none
part gap: $p add $h swap not: member
