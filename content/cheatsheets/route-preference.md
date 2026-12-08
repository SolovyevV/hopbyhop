---
title: "Route preference: Cisco vs Junos"
summary: Administrative distance and Junos route preference side by side. Lower wins on both, but the numbers don't line up.
date: 2026-11-23
order: 2
---
When two protocols offer the same prefix, the router installs the one with the lowest value. Cisco calls it **administrative distance**, Junos calls it **route preference**. The defaults differ in ways that matter when you mix the two, or migrate from one to the other.

| Route source | Cisco administrative distance | Junos preference |
|---|---|---|
| Connected / direct | 0 | 0 |
| Local interface address | 0 | 0 |
| Static | 1 | 5 |
| EIGRP summary | 5 | |
| eBGP | 20 | 170 |
| EIGRP internal | 90 | |
| OSPF internal | 110 | 10 |
| IS-IS level 1 internal | 115 | 15 |
| IS-IS level 2 internal | 115 | 18 |
| RIP | 120 | 100 |
| Aggregate | 200 (BGP `aggregate-address`) | 130 |
| OSPF external | 110 | 150 |
| IS-IS level 1 external | 115 | 160 |
| IS-IS level 2 external | 115 | 165 |
| EIGRP external | 170 | |
| iBGP | 200 | 170 |
| Unusable | 255 | |

## The differences that bite

- **Junos gives eBGP and iBGP the same preference, 170.** BGP's own path selection prefers the eBGP path later. Cisco settles it up front: eBGP 20 beats every IGP, iBGP 200 loses to all of them.
- **Junos ranks OSPF external routes (150) below internal ones (10).** Cisco uses 110 for both and lets OSPF's own route-type preference sort them out.
- **Static routes are 1 on Cisco and 5 on Junos.** Floating statics set their own value on both:

```ios
ip route 0.0.0.0 0.0.0.0 192.0.2.1 250
```

```junos
set routing-options static route 0.0.0.0/0 qualified-next-hop 192.0.2.1 preference 250
```
