---
title: Two counter snapshots, no timestamps? Count the LACP packets
tags: [nexus, lacp, troubleshooting]
---
Someone pastes `show interface counters` twice and you need a rate, but neither output says when it was taken. Look at an idle port-channel member running `lacp rate fast`: it receives one LACP PDU per second, and those count as inbound multicast.

So the growth in inbound multicast on an idle LACP port is the number of seconds between the two snapshots. In [Nineteen days of unknown unicast](/articles/vxlan-unknown-unicast-two-nics-one-vlan/) the idle port-channels gained 65 to 68 packets each: about 66 seconds, enough to turn every other counter into packets per second.

With the default slow rate it's one PDU every 30 seconds, which still gives you the interval to within half a minute.
