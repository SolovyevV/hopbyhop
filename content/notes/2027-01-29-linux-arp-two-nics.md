---
title: "Two NICs in one VLAN: Linux answers ARP on both"
tags: [linux, arp]
---
By default Linux answers ARP for any of its addresses on any interface (`arp_ignore=0`). Put two NICs of one VM in the same VLAN and either NIC can answer for the other's address, so neighbours cache whichever MAC replied first, sometimes the one the switches never learn.

The real fix is to give the second NIC its own VLAN. If that isn't possible, make Linux answer and announce only an interface's own addresses:

```sh
# /etc/sysctl.d/90-arp.conf, then: sysctl --system
net.ipv4.conf.all.arp_ignore = 1
net.ipv4.conf.all.arp_announce = 2
```

That default cost nineteen days of flooded traffic in [Nineteen days of unknown unicast](/articles/vxlan-unknown-unicast-two-nics-one-vlan/).
