---
title: Ports and protocol numbers worth knowing
summary: TCP and UDP ports, IP protocol numbers and EtherTypes that come up in ACLs, captures and firewall requests.
date: 2026-11-30
order: 3
---
## Routing and redundancy

| Protocol | Carried in | Port or number | Notes |
|---|---|---|---|
| BGP | TCP | 179 | |
| OSPF | IP protocol | 89 | Multicast 224.0.0.5 (all routers) and 224.0.0.6 (DR/BDR) |
| IS-IS | Layer 2 | none | Runs directly over the link, not over IP |
| EIGRP | IP protocol | 88 | Multicast 224.0.0.10 |
| BFD | UDP | 3784, 4784 | Single-hop, multihop; echo uses 3785 |
| LDP | UDP and TCP | 646 | Discovery over UDP, sessions over TCP |
| RSVP | IP protocol | 46 | |
| PIM | IP protocol | 103 | Multicast 224.0.0.13 |
| IGMP | IP protocol | 2 | |
| VRRP | IP protocol | 112 | Multicast 224.0.0.18 |
| HSRP | UDP | 1985 | v1 to 224.0.0.2, v2 to 224.0.0.102 |

## Tunnels and VPN

| Protocol | Carried in | Port or number | Notes |
|---|---|---|---|
| GRE | IP protocol | 47 | |
| IPsec ESP | IP protocol | 50 | |
| IPsec AH | IP protocol | 51 | |
| IKE | UDP | 500 | |
| IPsec NAT traversal | UDP | 4500 | IKE and ESP move here when NAT is detected |
| VXLAN | UDP | 4789 | |
| Geneve | UDP | 6081 | |
| WireGuard | UDP | 51820 | Default only, freely configurable |

## Management and services

| Protocol | Carried in | Port or number | Notes |
|---|---|---|---|
| SSH | TCP | 22 | |
| NETCONF over SSH | TCP | 830 | |
| gNMI | TCP | 9339 | IANA port; many platforms default to others |
| SNMP | UDP | 161, 162 | Polling, traps |
| Syslog | UDP | 514 | TLS syslog uses TCP 6514 |
| NTP | UDP | 123 | |
| TACACS+ | TCP | 49 | |
| RADIUS | UDP | 1812, 1813 | Authentication, accounting |
| DHCP | UDP | 67, 68 | Server, client |
| DHCPv6 | UDP | 547, 546 | Server, client |
| DNS | UDP and TCP | 53 | |
| TFTP | UDP | 69 | |
| NetFlow | UDP | 2055 | Convention, not an IANA assignment |
| IPFIX | UDP | 4739 | |
| sFlow | UDP | 6343 | |
| traceroute (Linux default) | UDP | 33434 and up | |

## EtherTypes

| Protocol | Carried in | Port or number | Notes |
|---|---|---|---|
| IPv4 | EtherType | 0x0800 | |
| ARP | EtherType | 0x0806 | |
| 802.1Q VLAN tag | EtherType | 0x8100 | 802.1ad outer tag uses 0x88A8 |
| IPv6 | EtherType | 0x86DD | |
| MPLS unicast | EtherType | 0x8847 | |
| LACP and other slow protocols | EtherType | 0x8809 | |
| LLDP | EtherType | 0x88CC | |
