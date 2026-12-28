---
title: "One VLAN, seven hops: from a physical server to a Cloud Director Edge on NSX-T"
summary: Getting a VLAN from a bare-metal server, through a vPC EVPN fabric and a Synergy frame, onto a tenant's Edge Gateway in Cloud Director. The NSX-V habit that no longer works, and the two places the VLAN quietly goes missing.
tags: [nsx-t, cloud-director, evpn, synergy, troubleshooting]
---

A tenant needed to reach a network that lives behind a physical server. The server owns the gateway for that subnet and connects to the fabric over an LACP bond. The tenant's VMs live in Cloud Director, on NSX-T. The job: get that VLAN onto the tenant's Edge Gateway, so the Edge has an interface in the same subnet as the server.

On NSX-V this was a ten-minute job. On NSX-T it took three fixes, in three different products, and the server could only ping the Edge interface once all three were in place. Here is the whole path, hop by hop, with the places it broke.

## The path

<ol class="hops">
<li><b>Server</b><span>LACP bond, VLAN 2150 tagged, gateway 198.51.100.1</span></li>
<li><b>Server leaves</b><span>vPC port-channel, VLAN 2150 mapped to VNI 102150</span></li>
<li><b>Synergy leaves</b><span>Same VNI, vPC port-channel to the frame</span></li>
<li class="trouble"><b>Synergy</b><span>Network, uplink set and network set</span></li>
<li class="trouble"><b>ESXi host</b><span>Trunk port groups of the Edge VMs</span></li>
<li><b>NSX Edge</b><span>VLAN segment in the Edge's VLAN transport zone</span></li>
<li class="trouble"><b>Cloud Director</b><span>External network on that segment, Edge Gateway at 198.51.100.10</span></li>
</ol>

Orange marks the three places this VLAN went missing. Versions: VMware Cloud Director 10.6.1, NSX 4.1.2 and NX-OS 9.3(16). The VLAN ID, VNI and addresses in this article are examples.

## Hop 7 first: why the NSX-V way doesn't work any more

My first attempt was the one that always worked on NSX-V: create a port group in vCenter, import it into Cloud Director as an external network, attach it to the tenant's edge. Cloud Director accepted the network, the Edge Gateway took the attachment, and no error appeared anywhere. Not a single packet passed.

On NSX-V that works because the Edge Services Gateway is a VM, and a VM's vNIC can sit on any vSphere port group.

On NSX-T the tenant's Edge Gateway is a Tier-1 gateway. Its service router runs inside the NSX Edge nodes, and its interfaces live on **NSX segments**. A vCenter port group isn't one, and the Edge nodes have no path to it. So everything looks configured, and the interface goes nowhere. That's the dangerous part: nothing tells you, and you start suspecting the fabric.

The NSX-T way has three steps:

1. In NSX, create a **VLAN segment** with VLAN 2150 in a VLAN transport zone that the Edge nodes belong to.
2. In Cloud Director, create an **external network backed by that NSX-T segment**.
3. Attach that external network to the tenant's Edge Gateway and give the Edge an address from its pool.

The Edge's new interface lives on the Edge nodes, so the VLAN only has to reach the hosts that run Edge VMs, not every compute host. That narrows the next three hops.

## Hops 1 to 3: the server and the fabric

The server connects to a leaf pair with LACP, as a vPC port-channel:

```text
interface Ethernet1/21
  channel-group 21 mode active

interface port-channel21
  description server01 bond
  switchport mode trunk
  switchport trunk allowed vlan add 2150
  vpc 21
```

In the EVPN fabric the VLAN is a layer-2 VNI. Configure it the same way on both vPC peers of every leaf pair that needs it: the pair facing the server and the pair facing Synergy.

```text
vlan 2150
  vn-segment 102150

interface nve1
  member vni 102150
    ingress-replication protocol bgp

evpn
  vni 102150 l2
    rd auto
    route-target import auto
    route-target export auto
```

Use multicast replication instead of `ingress-replication` if that's what the rest of your fabric does. What you leave out matters as much: **no SVI and no anycast gateway for this VLAN.** The gateway is the server. A second gateway in the fabric only creates confusion.

To check the fabric side:

```console
leaf1# show nve vni 102150
leaf1# show l2route evpn mac evi 2150
leaf1# show bgp l2vpn evpn vni-id 102150
```

Once both ends have sent traffic, `show l2route evpn mac evi 2150` should list the server's MAC as local on the server leaves and the Edge interface's MAC as learned from the Synergy leaves, and the other way round.

## Hop 4: Synergy, where the VLAN has to exist three times

My third fix was the simplest: the VLAN wasn't defined on the Synergy side at all. In OneView, a VLAN has to exist in three places before it reaches a server's NIC:

1. As an **Ethernet network** with VLAN ID 2150.
2. In the **uplink set** that faces the leaves.
3. In the **network set**, or connection, of the server profiles for the hosts that run the Edge VMs. Include every host in the edge cluster, so the Edges can move between them.

Miss any one and the VLAN stops at the edge of the frame, with nothing in any log to say so. A VLAN missing on some host's uplinks can also surface as vSphere's distributed switch MTU health-check alert, as it did in [Nineteen days of unknown unicast](/articles/vxlan-unknown-unicast-two-nics-one-vlan/).

## Hop 5: the Edge VMs' trunk port groups

An Edge VM's data-path interfaces connect to trunk port groups on the host's distributed switch. Each trunk carries a list of allowed VLANs. Ours was restricted to the VLANs in use at the time, so frames tagged 2150 left the Edge VM and were dropped right there on the vSwitch.

Add the VLAN to the trunk of **both** Edge uplinks: vCenter → the distributed port group → Edit settings → VLAN → VLAN trunk range. Doing both means it works whichever uplink the segment's teaming policy picks, and after a failover.

## Hop 6: the NSX Edge

On the Edge node you can see the Tier-1's new interface and test from it directly:

```console
edge01> get logical-routers
edge01> vrf 5
edge01(tier1_sr)> get interfaces
edge01(tier1_sr)> ping 198.51.100.1
```

`get logical-routers` lists the Tier-1 service routers on that Edge with their VRF numbers; pick the tenant's. If the interface is there and the ping fails, the problem is somewhere between this Edge and the server, which is the next section.

## Follow the ARP

When the ping from the Edge fails, follow its ARP request outward and find the hop where it disappears:

| Where you look | What you should see | If it's missing |
|---|---|---|
| Edge node: `start capture interface <uuid>` | ARP request for 198.51.100.1 leaving | The interface or segment isn't realised on this Edge |
| ESXi host: `pktcap-uw --uplink vmnic2 --dir 2 --vlan 2150 -o - \| tcpdump-uw -enr -` | The same ARP on the physical uplink | The Edge VM's trunk port group doesn't allow the VLAN |
| Synergy leaves: `show mac address-table vlan 2150` | The Edge interface's MAC on the port-channel to Synergy | The VLAN is missing in OneView |
| Server leaves: `show l2route evpn mac evi 2150` | The Edge MAC as a remote EVPN route | VNI mapping or EVPN configuration |
| Server (Linux): `tcpdump -eni bond0 vlan 2150` | The ARP request arriving | Trunk to the server, or the bond itself |

The same table works in reverse from the server side. Run it once and the broken hop names itself.

## What comes next

With the interface up, the Edge Gateway has a connected route to 198.51.100.0/28 and the server can ping 198.51.100.10. To let the tenant's VMs reach the networks behind the server, you still need:

- a **static route** on the Edge Gateway to those networks via 198.51.100.1;
- **firewall rules** on the Edge Gateway allowing the traffic;
- a **return route** on the server to the tenant's organisation networks via 198.51.100.10, or SNAT on the Edge Gateway, so the server never needs to know them.

This design routes: the VMs reach the server's networks through the Edge. If a VM must sit in the VLAN itself, at layer 2, that's a different design. The VLAN then has to reach every host those VMs can run on, not just the edge cluster.

## Summary

| Symptom | Cause | Fix |
|---|---|---|
| The external network attaches to the Edge Gateway, no errors, but no traffic passes | It's backed by a vCenter port group, as on NSX-V | Back it with an NSX-T VLAN segment in the Edge's VLAN transport zone |
| ARP leaves the Edge but never reaches the host's physical uplink | The Edge VM's trunk port groups don't allow the VLAN | Add the VLAN to the trunk on both Edge uplinks |
| ARP leaves the host, but no leaf learns the Edge's MAC | The VLAN isn't defined in Synergy | Add it as a network, to the uplink set, and to the hosts' network set |

Three products, three teams' worth of configuration, one VLAN. When it doesn't work, don't stare at the Cloud Director screen: follow the ARP.

**Next week, part 2:** the same VLAN for many tenants. When several Edge Gateways need it, extending the VLAN to every edge host stops scaling. An overlay segment with an NSX Edge bridge does the job instead.
