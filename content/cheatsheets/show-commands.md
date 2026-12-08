---
title: "Show commands: IOS-XE, Junos, EOS"
summary: The same question asked three ways, from interface status to optics levels, for when you know the box but not the dialect.
date: 2026-11-16
order: 1
---
| Task | Cisco IOS-XE | Juniper Junos | Arista EOS |
|---|---|---|---|
| Interface status at a glance | `show ip interface brief` | `show interfaces terse` | `show ip interface brief` |
| One interface in detail, with errors | `show interfaces Gi1/0/1` | `show interfaces ge-0/0/0 extensive` | `show interfaces Ethernet1` |
| Error counters for all ports | `show interfaces counters errors` | `show interfaces statistics detail` | `show interfaces counters errors` |
| Optics levels | `show interfaces Te1/0/1 transceiver detail` | `show interfaces diagnostics optics xe-0/0/0` | `show interfaces Ethernet1 transceiver` |
| Routing table | `show ip route` | `show route` | `show ip route` |
| One prefix | `show ip route 192.0.2.0` | `show route 192.0.2.0/24` | `show ip route 192.0.2.0/24` |
| Routing table of a VRF | `show ip route vrf BLUE` | `show route table BLUE.inet.0` | `show ip route vrf BLUE` |
| BGP summary | `show ip bgp summary` | `show bgp summary` | `show ip bgp summary` |
| BGP neighbor detail | `show ip bgp neighbors 192.0.2.2` | `show bgp neighbor 192.0.2.2` | `show ip bgp neighbors 192.0.2.2` |
| Routes received from a BGP peer | `show ip bgp neighbors 192.0.2.2 received-routes` (needs soft-reconfiguration inbound) | `show route receive-protocol bgp 192.0.2.2` | `show ip bgp neighbors 192.0.2.2 received-routes` |
| Routes advertised to a BGP peer | `show ip bgp neighbors 192.0.2.2 advertised-routes` | `show route advertising-protocol bgp 192.0.2.2` | `show ip bgp neighbors 192.0.2.2 advertised-routes` |
| OSPF neighbors | `show ip ospf neighbor` | `show ospf neighbor` | `show ip ospf neighbor` |
| IS-IS adjacencies | `show isis neighbors` | `show isis adjacency` | `show isis neighbors` |
| LLDP neighbors | `show lldp neighbors` | `show lldp neighbors` | `show lldp neighbors` |
| MAC address table | `show mac address-table` | `show ethernet-switching table` | `show mac address-table` |
| ARP table | `show ip arp` | `show arp no-resolve` | `show ip arp` |
| IPv6 neighbors | `show ipv6 neighbors` | `show ipv6 neighbors` | `show ipv6 neighbors` |
| VLANs | `show vlan brief` | `show vlans` | `show vlan` |
| Port-channels and LACP | `show etherchannel summary` | `show lacp interfaces` | `show port-channel summary` |
| Spanning tree | `show spanning-tree` | `show spanning-tree bridge` | `show spanning-tree` |
| Running configuration | `show running-config` | `show configuration` | `show running-config` |
| One section of the config | `show running-config \| section router bgp` | `show configuration protocols bgp` | `show running-config section router bgp` |
| Config as set commands | | `show configuration \| display set` | |
| Filter any output | `show running-config \| include bgp` | `show configuration \| match bgp` | `show running-config \| include bgp` |
| Unsaved changes | `show archive config differences` | `show \| compare` (in configuration mode) | `show running-config diffs` |
| Save the configuration | `copy running-config startup-config` | `commit` (applies and saves) | `copy running-config startup-config` |
| Logs | `show logging` | `show log messages` | `show logging` |
| Software version | `show version` | `show version` | `show version` |
| Hardware inventory | `show inventory` | `show chassis hardware` | `show inventory` |
| CPU usage | `show processes cpu sorted` | `show chassis routing-engine` | `show processes top once` |
