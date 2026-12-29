---
title: "NSX-T DNAT: which address does the firewall rule need?"
tags: [nsx-t, cloud-director, nat, firewall]
---
On an NSX-T Edge Gateway in Cloud Director, every DNAT rule has a **Firewall Match** setting, and its default is **Match Internal Address**. So the firewall rule that lets traffic in must name the server's internal address, not the public one.

Habits from NSX-V, where rules were written against the public address, break here: the rule never matches, the default rule at the bottom drops the traffic, and the published server looks dead. Either write rules against the internal address, or set Firewall Match to **Match External Address** on every DNAT rule. Pick one convention per tenant. More in [Firewall and NAT in Cloud Director](/articles/cloud-director-firewall-nat-nsx-v-vs-nsx-t/).
