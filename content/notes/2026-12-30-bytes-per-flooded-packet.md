---
title: What's being flooded? Divide bytes by packets
tags: [vxlan, evpn, nexus, troubleshooting]
---
On a VTEP, `show nve vni <vni> counters` splits the flood by VNI: with ingress replication, TX multicast is every flooded BUM copy for that VNI. Run it twice, a minute or so apart, and divide the growth in bytes by the growth in packets:

```console
core1# show nve vni 10120 counters
core1# show nve vni 10120 counters
```

Around 1,400 bytes or more per flooded packet means a **data flow** is being flooded, almost always unicast to a MAC the fabric doesn't know. 60 to 300 bytes means ARP, ND or discovery traffic, which is normal. In [Nineteen days of unknown unicast](/articles/vxlan-unknown-unicast-two-nics-one-vlan/) it came out at exactly 1,460 bytes, and that number pointed straight at the cause.
