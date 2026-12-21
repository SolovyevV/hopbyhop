---
title: "Firewall and NAT in Cloud Director: what changes from NSX-V to NSX-T"
summary: Same Edge Gateway, same two tabs, different rules underneath. Firewall groups next to typed addresses, "external" and "internal" instead of "original" and "translated", five NAT actions instead of two, and the default setting that quietly breaks NSX-V-style firewall rules.
tags: [cloud-director, nsx-t, nsx-v, firewall, nat]
---

Move a tenant from an NSX-V-backed organisation VDC to an NSX-T-backed one and the Edge Gateway looks reassuringly familiar: there's still a Firewall tab and a NAT tab. Then you rebuild the rules the way you always have, and a published web server stops answering.

Nothing is broken. The rules simply mean something slightly different. Three changes cause almost all of the surprises:

1. Firewall rules lean on **objects**: firewall groups for addresses and application profiles for ports.
2. NAT fields are renamed from **original/translated** to **external/internal**, and for SNAT that flips which field you're filling in.
3. Each NAT rule has a **firewall match** setting that decides which address the firewall sees, and its default is not what NSX-V did.

<figure class="shot"><img src="/images/cloud-director-firewall-nat/nsxv-firewall-rules-crop.webp" alt="NSX-V Edge Gateway firewall rules in Cloud Director: rule 1 internal for the edge itself with source vse, rules 3 and 4 allowing tcp and udp port 5201 to the public address 203.0.113.11, user rules with typed private and public sources, and rule 7, the default policy, set to Deny" width="954" height="446" loading="lazy"><figcaption>NSX-V: addresses typed straight into the rules. Rules 3 and 4 allow port 5201 to the public address 203.0.113.11, which the DNAT rules further down publish. <a href="/images/cloud-director-firewall-nat/nsxv-firewall-rules.webp">Full screenshot</a></figcaption></figure>

<figure class="shot"><img src="/images/cloud-director-firewall-nat/nsxt-firewall-rules.webp" alt="NSX-T Edge Gateway firewall in Cloud Director: three user-defined rules with CIDR sources and destinations, and a locked default rule at the bottom set to Drop" width="2000" height="585" loading="lazy"><figcaption>NSX-T: user-defined rules, then the locked default rule, set to Drop.</figcaption></figure>

## At a glance

| | NSX-V Edge Gateway | NSX-T Edge Gateway |
|---|---|---|
| What it is | An Edge Services Gateway VM for each tenant edge | A Tier-1 gateway; its services run on shared NSX Edge nodes |
| Firewall source and destination | Addresses, ranges and CIDRs typed in the rule, gateway interfaces, IP sets | Firewall groups (IP sets, static groups of organisation networks), or addresses typed on a second tab |
| Services | Protocol and port typed in the rule | Application port profiles, built-in or your own |
| Extra rule fields | | Context profiles, IP protocol (IPv4, IPv6), applied to, position |
| When nothing matches | A default rule at the bottom, Accept or Deny | A locked default rule at the bottom, set to Drop |
| NAT field names | Original and translated | External and internal |
| NAT actions | SNAT, DNAT | DNAT, SNAT, NO DNAT, NO SNAT, reflexive |
| Which NAT rule wins | The first match in list order | The lowest priority number |
| Where a NAT rule applies | The edge interface chosen in Applied On | The whole Edge Gateway, or one organisation network chosen in Applied To |
| NAT and firewall | The firewall sees the public address | Chosen per NAT rule; the default matches the internal address |
| Distributed firewall | Per organisation VDC | On data center groups |

## Firewall: groups first, typed addresses allowed

On NSX-V you could open a rule and type `203.0.113.10` as the destination and `tcp/443` as the service. The NSX-T rule editor has more fields, and the source and destination picker has two tabs:

- **Firewall Groups:** IP sets for addresses, ranges and CIDRs, and static groups for whole organisation VDC networks, so a rule follows the network whatever addresses it uses.
- **Firewall IP Addresses:** an address, CIDR or range typed straight into the rule, much as on NSX-V. Older releases offered only the groups, which is why plenty of guides still say you must create an IP set first. On 10.6 you don't.

The groups live under **Security** in the Edge Gateway's menu, next to MAC sets, application port profiles and network context profiles.

<div class="compare">
<figure class="shot"><img src="/images/cloud-director-firewall-nat/nsxt-firewall-rule-editor.webp" alt="Cloud Director NSX-T New Rule dialog with fields Name, Category, State, Applications, Context, Source, Destination, Action, IP Protocol, Applied To, Logging, Comments and Position" width="1167" height="1629" loading="lazy"><figcaption>NSX-T: applications and context, then source and destination, IP protocol and position.</figcaption></figure>
<figure class="shot"><img src="/images/cloud-director-firewall-nat/nsxt-rule-source-picker.webp" alt="Cloud Director NSX-T Select Source Firewall Groups dialog on its Firewall IP Addresses tab, with a field for an IP address, CIDR or range" width="1300" height="1710" loading="lazy"><figcaption>The NSX-T source picker: a firewall group, or an address typed on the second tab.</figcaption></figure>
</div>

A few fields have no NSX-V equivalent. **Context** takes network context profiles, for rules that match the application rather than just the port. **IP Protocol** chooses IPv4, IPv6 or both. **Position** puts the new rule at a given place in the list instead of at the bottom.

Typed addresses are fine for a one-off rule. For anything that appears in more than one rule, create an IP set or a static group first: when the address changes, you edit one object instead of every rule that mentions it. Name objects so a rule reads on its own, and use the description for the detail.

<figure class="shot"><img src="/images/cloud-director-firewall-nat/nsxt-new-ip-set.webp" alt="Cloud Director New IP Set dialog: name ssh-server, description jump-server, one address 10.1.1.2" width="1767" height="1080" loading="lazy"><figcaption>An IP set: a name that says what it is, a description, and the addresses.</figcaption></figure>

Services are objects too: **application port profiles**. Over four hundred come built in. Anything else, like the Kubernetes API on 6443, needs a profile of your own first.

<figure class="shot"><img src="/images/cloud-director-firewall-nat/nsxt-application-port-profiles.webp" alt="Application port profiles in Cloud Director: custom profiles for DHCP (name blurred), k8s-api on TCP 443 and 6443, and ssh on TCP 22, above a list of 412 default profiles" width="2000" height="1181" loading="lazy"><figcaption>Custom and default application port profiles. One internal name is blurred.</figcaption></figure>

## NAT: the same rules with new names

NSX-T names the fields by side, not by direction. **External** is always the public side and **internal** is always the tenant side, whichever way the packet travels. NSX-V named them by what happens to the packet, so "original" meant the public address in a DNAT rule and the private address in an SNAT rule.

<figure class="shot"><img src="/images/cloud-director-firewall-nat/nsxv-nat-rules-crop.webp" alt="NSX-V NAT44 rules in Cloud Director: SNAT and DNAT rules applied on an external interface; DNAT rules have the public address under Original, SNAT rules have it under Translated" width="778" height="259" loading="lazy"><figcaption>NSX-V NAT rules: the public address is under Original in DNAT rules and under Translated in SNAT rules. Applied on picks the edge interface. <a href="/images/cloud-director-firewall-nat/nsxv-nat-rules.webp">Full screenshot</a></figcaption></figure>

| Rule | NSX-V field | NSX-T field | Example |
|---|---|---|---|
| DNAT | Original IP | External IP | 203.0.113.10 |
| DNAT | Translated IP | Internal IP | 10.10.10.5 |
| SNAT | Original source IP | Internal IP | 10.10.10.0/24 |
| SNAT | Translated IP | External IP | 203.0.113.11 |

<div class="compare">
<figure class="shot"><img src="/images/cloud-director-firewall-nat/nsxv-dnat-editor.webp" alt="NSX-V Add DNAT Rule dialog: Applied On, Original IP/Range, Protocol, Original Port, ICMP Type, Translated IP/Range, Translated Port, Source IP Address and Source Port" width="520" height="594" loading="lazy"><figcaption>NSX-V DNAT: the public address goes in Original IP/Range.</figcaption></figure>
<figure class="shot"><img src="/images/cloud-director-firewall-nat/nsxv-snat-editor.webp" alt="NSX-V Add SNAT Rule dialog: Applied On, Original Source IP/Range, Protocol, Original Port, ICMP Type, Translated Source IP/Range, Destination IP Address and Destination Port" width="518" height="592" loading="lazy"><figcaption>NSX-V SNAT: the public address goes in Translated Source IP/Range.</figcaption></figure>
</div>

Copying an SNAT rule field by field from the NSX-V screen puts the addresses on the wrong sides. Once you know the rule, the NSX-T names are easier: the public address always goes in External.

## The five NAT actions

NSX-V had SNAT and DNAT. The NSX-T rule editor offers five actions.

<figure class="shot narrow"><img src="/images/cloud-director-firewall-nat/nsxt-nat-actions.webp" alt="Cloud Director Add NAT Rule dialog with the NAT Action list open, showing DNAT, SNAT, NO DNAT, NO SNAT and REFLEXIVE" width="1172" height="1654" loading="lazy"><figcaption>The NAT Action list in Cloud Director 10.6.1.</figcaption></figure>

| NAT action | What it does | You fill in | Typical use |
|---|---|---|---|
| DNAT | Rewrites the destination of incoming traffic from the external address to the internal one | External IP, internal IP, optionally a port | Publishing a server |
| SNAT | Rewrites the source of outgoing traffic from the internal addresses to the external one | Internal IP or CIDR, external IP, optionally a destination | Internet access for a network |
| NO DNAT | Lets matching incoming traffic through untranslated | External IP, optionally an external port | An exception inside a broader DNAT rule |
| NO SNAT | Lets matching outgoing traffic leave with its real source address | Internal IP or CIDR, optionally a destination | VPN peers, shared services, routed transit networks |
| Reflexive | Translates both directions, one to one, without tracking connections | External IP, internal IP | A VM that must use the same public address in and out |

**DNAT and SNAT** are stateful: the gateway remembers each connection and translates the replies back without a second rule. A DNAT rule alone doesn't change the VM's own outgoing traffic, though. Connections the VM starts leave through whichever SNAT rule covers its network, usually with a different public address.

**NO SNAT and NO DNAT** are exceptions. Typical case: a tenant network has an SNAT rule for the internet, but traffic to a VPN peer or a shared service must keep its real source address. Add a NO SNAT rule for that destination. Because both rules match the same traffic, the NO SNAT rule needs the **lower priority number**, as the hint under the Priority field says.

**Reflexive** is a one-to-one mapping in both directions in a single rule: outgoing traffic from the VM leaves as the public address, and incoming traffic to the public address reaches the VM. It doesn't track connections, so it doesn't care whether the two directions take the same path, which is why NSX uses it on active-active gateways. Two cautions. It translates addresses only, not ports. And every port of the public address now reaches the VM, so the firewall rules are the only thing between it and the internet.

<div class="compare">
<figure class="shot"><img src="/images/cloud-director-firewall-nat/nsxt-nat-reflexive.webp" alt="Cloud Director Add NAT Rule dialog with NAT Action REFLEXIVE: required External IP and Internal IP fields, the internal one described as source IP or CIDR" width="1164" height="990" loading="lazy"><figcaption>Reflexive: just the two addresses.</figcaption></figure>
<figure class="shot"><img src="/images/cloud-director-firewall-nat/nsxt-nat-no-dnat.webp" alt="Cloud Director Add NAT Rule dialog with NAT Action NO DNAT: External IP, an optional External Port, and Apply to Policy Based VPN with the choices Bypass and Match" width="1164" height="1113" loading="lazy"><figcaption>NO DNAT: an address, an optional port, and the policy-based VPN choice.</figcaption></figure>
</div>

Two more fields are easy to miss. **Apply to Policy Based VPN** decides whether the rule touches traffic that travels through a policy-based IPsec VPN: Bypass, the default, leaves that traffic alone; Match applies the rule to it. And the advanced settings have **Applied To**, which limits a rule to one organisation network. Only networks with distributed routing disabled can be chosen.

## Firewall match: the default that breaks NSX-V habits

Take one published web server: DNAT from `203.0.113.10:443` to `10.10.10.5:443`. The firewall rule that lets the world in has to name the server by one of those two addresses. Which one depends on the DNAT rule's **Firewall Match** setting:

| Firewall match | The firewall rule's destination must be | Use it when |
|---|---|---|
| Match internal address (the default) | `10.10.10.5`, the server | Rules should follow the VM, whatever public address it's published on |
| Match external address | `203.0.113.10`, the public address | You want rules written the NSX-V way, against public addresses |
| Bypass | No firewall rule needed | Almost never for anything facing the internet |

<figure class="shot narrow"><img src="/images/cloud-director-firewall-nat/nsxt-nat-rule-firewall-match.webp" alt="Cloud Director Add NAT Rule dialog with Advanced Settings open: State, Logging, Priority, Firewall Match set to Match Internal Address, and Applied To" width="1171" height="1650" loading="lazy"><figcaption>A new NAT rule: Firewall Match starts at Match Internal Address.</figcaption></figure>

On NSX-V the habit was to allow traffic to the public address: rules 3 and 4 in the NSX-V screenshot at the top do exactly that. Recreate that rule on NSX-T, leave Firewall Match at its default, and the firewall never sees `203.0.113.10`. The rule doesn't match, the locked default rule at the bottom drops the traffic, and the web server looks dead.

Pick one convention for each tenant and stick to it. Matching the internal address suits rules built from static groups of organisation networks. Matching the external address keeps rules readable for people who think in public addresses, but you have to remember to change it on every new DNAT rule. Mixing the two on one Edge Gateway makes every rule review a puzzle.

## Rebuilding a tenant's rules on NSX-T

1. Export or screenshot the NSX-V firewall and NAT rules before anything changes.
2. Create IP sets for addresses used in more than one rule, and a static group for every organisation network the rules cover.
3. Create application port profiles for every port that isn't built in.
4. Rebuild the NAT rules with the field table above, set priorities, and add NO SNAT rules where traffic must keep its real address. Use reflexive only where a VM truly needs one public address in both directions.
5. Decide the firewall match convention and set it on every DNAT rule.
6. Rebuild the firewall rules, top to bottom. Anything you forget is dropped by the default rule.
7. From outside, test every published service once, and from inside, test outbound access from each network.

## Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| A published service is unreachable, though a rule allows its public address | Firewall Match is still on Match Internal Address | Point the rule at the internal address, or set the DNAT rule to match the external address |
| Traffic to a VPN peer or shared service arrives translated | No NO SNAT rule, or its priority number is higher than the SNAT rule's | Add a NO SNAT rule with a lower priority number |
| An SNAT rule copied from NSX-V doesn't work | Original and translated copied into internal and external the wrong way round | External is always the public address |
| A VM published with DNAT shows a different public address when it connects out | DNAT doesn't change outgoing connections; the network's SNAT rule does | Add an SNAT rule for the VM with the same external address, or use reflexive |
| A custom port isn't offered in the rule editor | No application port profile for it | Create the profile first |

Written against VMware Cloud Director 10.6.1 with NSX 4.1.2. Screenshots come from lab and test tenants, with public addresses replaced by documentation addresses; the examples in the text use documentation ranges too.
