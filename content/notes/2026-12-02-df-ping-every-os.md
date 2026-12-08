---
title: Don't-fragment ping on every OS
tags: [mtu]
---
To test a 1500-byte path: 1472 bytes of payload plus 8 bytes of ICMP header plus 20 bytes of IP header.

```console
$ ping -M do -s 1472 192.0.2.10
$ ping -D -s 1472 192.0.2.10
C:\> ping -f -l 1472 192.0.2.10
```

Linux, macOS and Windows, in that order. Cisco IOS-XE counts the whole packet instead: `ping 192.0.2.10 size 1500 df-bit`. More in [the PMTUD article](/articles/mtu-mss-pmtud-black-hole/).
