---
title: "Nineteen days of unknown unicast: the VM with two NICs in one VLAN"
summary: Outbound "multicast" on nve1 jumped fivefold on one VTEP and stayed there. It wasn't multicast, and the fabric wasn't broken. After a reboot, vCenter had learned the wrong MAC address for a vCloud Director cell. How per-VNI counters, some arithmetic and a SPAN on the vPC peer-link found it.
tags: [vxlan, evpn, nexus, vmware, troubleshooting]
---

The graph that started it: outbound multicast on `nve1` of one VTEP, about 8 Kpps all day with spikes to 30–40 Kpps every ten minutes. Its vPC peer, carrying the same VLANs, sat at 1.5 Kpps. Nothing was down and nobody had complained.

It took a few wrong turns to find. The answer was a single VM with its second NIC in the wrong VLAN. Here's the whole hunt, dead ends included, because the dead ends are where the lessons are.

## The fabric

- A vPC pair of Nexus 9000 switches, `core1` and `core2`, on NX-OS 9.3(16), acting as one anycast VTEP.
- VXLAN EVPN with **ingress replication** (BGP), no multicast underlay, and ARP suppression on.
- About 150 layer-2 VNIs, VLAN *N* mapped to VNI 10000+*N*, and about 16 remote VTEPs.
- No SVIs: the routing happens elsewhere, so the fabric is pure layer 2 here.
- HPE Synergy frames below. Each frame has two Virtual Connect modules, and each module has its **own** LACP port-channel to the vPC pair, with ESXi on top.
- Zabbix polls "Inbound/Outbound multicast packets on interface nve1" over SNMP.

## What "multicast" on nve1 actually counts

This is the key to the whole story. With ingress replication the underlay carries only unicast VXLAN packets. NX-OS still counts every **flooded** copy on `nve1`, and in `show nve vni counters`, as multicast. Flooded means **BUM**: broadcast, unknown unicast and multicast.

The trap is the **unknown unicast**. It enters the switch on a host port as ordinary unicast, so it never shows in that port's broadcast or multicast counters. Only `nve1` counts it, after the switch has decided to flood it.

## The investigation

### Step 1: read the graph

On the day it was noticed, the hourly view showed core1's outbound averaging **9.29 Kpps** and peaking at **38.88 Kpps**, against **1.49 Kpps** on core2. Inbound was similar on both switches, so the rest of the fabric wasn't sending anything unusual. The flood entered on core1's own ports. And with ingress replication each flooded frame leaves once per remote VTEP, so 30–40 Kpps might be only a few thousand original frames.

The spikes came every ten minutes, almost exactly. That looked like a scheduled job. First hypotheses, most likely first:

1. An ARP sweep or discovery scan of mostly empty address space. ARP suppression can't answer for addresses nobody has, so those requests flood.
2. Unknown unicast caused by asymmetric paths.
3. A chatty local multicast source.

### Step 2: counters, twice

`show interface counters` on core1, run twice about a minute apart. The snapshots carry no timestamps, but **idle port-channels with `lacp rate fast` gained 65–68 inbound multicast packets each**. That's one LACP PDU per second, so the interval was about 66 seconds. A useful trick when somebody pastes two outputs without times.

| Over about 66 seconds | Value |
|---|---|
| nve1 outbound multicast | 338,019, about **5.1 Kpps** (between spikes) |
| BUM entering from all host port-channels | about 225 pps, LACP included |
| Plus BUM arriving over the vPC peer-link | about 110 pps |
| Ratio of nve1 out to local BUM in | about **15×** |

Then the ARP suppression statistics, run twice the same way. The second snapshot happened to land in a spike:

```console
core1# show ip arp suppression-cache statistics
```

| Counter | Change |
|---|---|
| Received layer-2 requests | +13,447 |
| Requests from the fabric ("request on core port") | +10,344 |
| Suppressed locally | +3,067 |
| Left over | **36** |

About 99% of the local ARP requests were answered by suppression. A spike adds well over a million packets, and nothing like that shows up in ARP. **Hypothesis 1, the ARP sweep, was out.**

### Step 3: a wrong turn worth knowing about

The same counters showed something odd: the vPC peer-link, `Po1`, received about **420 Kpps** of unicast from core2 and sent back almost nothing.

That led to a real find. One Synergy frame was connected only to core1; core2's ports to it had never passed a packet. The spines spread traffic for the anycast VTEP roughly 50/50 between the two switches, so everything that landed on core2 for that frame crossed the peer-link. That was a genuine redundancy gap, and it got fixed.

**The flood didn't change.** The peer-link oddity was real, but it was a different problem.

### Step 4: zoom out

The graph had only ever been looked at in one-hour windows. Twelve days of history changed the whole picture:

<figure class="shot"><img src="/images/vxlan-unknown-unicast/nve1-bum-19-days.webp" alt="Zabbix graph of nve1 multicast packets over 12 days: core1 outbound (blue) steps from about 2 Kpps to about 8 Kpps around noon on 21 November and stays there, while core1 inbound and both core2 lines stay near 2 Kpps" width="1243" height="396" loading="lazy"><figcaption>Twelve days of nve1 counters. Core1's outbound (blue) steps up around noon on 21 November and never comes back down.</figcaption></figure>

Until **21 November, around noon**, both switches sent about 1.7–2 Kpps. Then core1 stepped up to about 8 Kpps and stayed there. Something specific happened at a specific moment. That's an event to find, not a design to argue about.

### Step 5: the arithmetic that points at unknown unicast

Broadcast and multicast entering core1's host ports added up to about **210 pps**. Even replicated to ten remote VTEPs, that's about **2 Kpps**. The switch was sending 5–9 Kpps between spikes.

The rest had to be frames the host-port counters can't show: **unicast to MAC addresses the fabric didn't know**.

### Step 6: per-VNI counters find the VNI

`show nve vni <vni> counters` splits the flood by VNI. Two transit VNIs I had suspected first showed one and zero flooded packets in the interval. VNI 10120, the management VLAN:

```console
core1# show nve vni 10120 counters
VNI: 10120
TX
        1964330350857 unicast packets 3021849555106149 unicast bytes
        10991865409 multicast packets 14752835961529 multicast bytes
RX
        330252584149 unicast packets 229532445106270 unicast bytes
        221010831 multicast packets 41639014592 multicast bytes

core1# show nve vni 10120 counters
VNI: 10120
TX
        1964330359440 unicast packets 3021849560416146 unicast bytes
        10991870251 multicast packets 14752843031003 multicast bytes
RX
        330252596503 unicast packets 229532451671245 unicast bytes
        221010888 multicast packets 41639029630 multicast bytes
```

Three things in those two outputs:

- **Flooded TX grew by 4,842 packets and 7,069,474 bytes: exactly 1,460 bytes per packet.** ARP and discovery traffic averages 60–300 bytes. Full-size frames mean a **data flow** was being flooded.
- **36% of everything this VNI sent was being flooded** (4,842 flooded against 8,583 unicast). Over the switch's lifetime the figure is 0.56%.
- **The lifetime counter matches the step.** 10,991,865,409 flooded packets divided by the 1,635,480 seconds since 21 November at 13:00 gives **6,721 pps**, the size of the step on the graph. So nearly all of this VNI's flooding, in the switch's whole life, happened after that afternoon. In bytes it's about 9 MB/s, or **72 Mbit/s of flood copies**, roughly 14.75 TB in 19 days.

A bulk flow in VLAN 120, addressed to a MAC the fabric didn't know, starting on 21 November.

### Step 7: catch the frames on the peer-link

How do you capture traffic that's being flooded? The vPC peer-link turned out to be a natural tap. vPC sends flooded traffic, unknown unicast included, across the peer-link. And core2 had no single-attached hosts, so almost nothing legitimate needed to cross in that direction.

First attempt: on **core1**, mirror the peer-link's **transmit** side, filtered to VLAN 120, to the CPU, and read it with `ethanalyzer`. Nothing came through, even during a spike. Mirroring a port-channel's transmit side to the CPU with a VLAN filter isn't reliable on every platform and release.

Second attempt: the same frames from the other end, the peer-link's **receive** side on **core2**. That worked:

```console
core2# conf t
core2(config)# monitor session 2
core2(config-monitor)# source interface port-channel1 rx
core2(config-monitor)# filter vlan 120
core2(config-monitor)# destination interface sup-eth0
core2(config-monitor)# no shut
core2(config-monitor)# end
core2# ethanalyzer local interface inband mirror limit-captured-frames 50
Capturing on inband
12:09:53.194303  192.0.2.42 -> 192.0.2.45  TLSv1.2 Application Data
12:09:53.964531  192.0.2.42 -> 192.0.2.45  TLSv1.2 Server Hello, Change Cipher Spec, Hello Request, Hello Request
12:09:53.966075  192.0.2.42 -> 192.0.2.45  TLSv1.2 Application Data
12:09:53.966227  192.0.2.42 -> 192.0.2.45  TCP [TCP segment of a reassembled PDU]
12:09:53.966232  192.0.2.42 -> 192.0.2.45  TCP [TCP segment of a reassembled PDU]
12:09:54.525551  192.0.2.42 -> 192.0.2.45  TLSv1.2 [TCP Previous segment lost] Application Data
12:09:54.667553  192.0.2.42 -> 192.0.2.45  TLSv1.2 Application Data
```

One flow in one direction only: **192.0.2.42 port 443 → 192.0.2.45**, full-size TLS segments. Nothing ever came back from .45 to .42. The "previous segment lost" lines are the CPU's rate limiter dropping mirrored frames, not real loss. The rest of the capture was ordinary background: SSDP, IPv6 multicast listener reports, gratuitous ARPs.

There was a spanning-tree BPDU in the capture too, with root `32768/16/00:23:04:ee:be:65`. It looked like a foreign switch on VLAN 120 at first. It isn't: `00:23:04:ee:be:xx` is the vPC system MAC, with the vPC domain number as the last byte. These were the pair's own BPDUs, as expected with `peer-switch`.

Remember to remove the session afterwards: `no monitor session 2`.

### Step 8: both MACs are known, so what's being flooded?

.42 was **vCenter**, behind `Po15`. .45 was a **vCloud Director cell**, behind `Po14`. They sit in the same Synergy frame but behind different Virtual Connect modules, which are independent LACP systems, so their traffic goes up to the core switches and back down. It should be plain known unicast.

My next theory was that vCD's MAC was ageing out of the MAC table. The MAC table disagreed:

```console
core1# show mac address-table address 0050.56aa.4501
   VLAN     MAC Address      Type      age     Secure NTFY Ports
---------+-----------------+--------+---------+------+----+------------------
+  120     0050.56aa.4501   dynamic  0         F      F    Po14
core1# show mac address-table address 0050.56aa.0042
   VLAN     MAC Address      Type      age     Secure NTFY Ports
---------+-----------------+--------+---------+------+----+------------------
+  120     0050.56aa.0042   dynamic  0         F      F    Po15
```

Both MACs were present, fresh (age 0), and the same on core2. So the flooded frames had to be going to some **other** destination MAC. One more capture, with `detail`, to see the Ethernet headers:

```console
core2# ethanalyzer local interface inband mirror limit-captured-frames 30 detail | grep "Ethernet II"
Ethernet II, Src: 00:50:56:aa:00:42 (00:50:56:aa:00:42), Dst: 00:50:56:aa:45:02 (00:50:56:aa:45:02)
Ethernet II, Src: 00:50:56:aa:00:42 (00:50:56:aa:00:42), Dst: 00:50:56:aa:45:02 (00:50:56:aa:45:02)
Ethernet II, Src: 00:50:56:aa:00:42 (00:50:56:aa:00:42), Dst: 00:50:56:aa:45:02 (00:50:56:aa:45:02)
core2# show mac address-table address 0050.56aa.4502
core2# show l2route mac-ip all | include 0050.56aa.4502
core2#
```

vCenter was sending vCD's traffic to **`0050.56aa.4502`**, a MAC that was in neither the MAC table nor the MAC/IP table. Unknown unicast, confirmed.

A small gotcha on the way: `show l2route evpn mac all | include <IP address>` finds nothing, because that table has no IP column. Use `show l2route evpn mac-ip all` for IP lookups.

### Step 9: who owns 4502?

<figure class="shot"><img src="/images/vxlan-unknown-unicast/vcd-cell-before.webp" alt="vSphere VM hardware summary of the vCloud Director cell: network adapter 1 with MAC 00:50:56:aa:45:01 and network adapter 2 with MAC 00:50:56:aa:45:02, both connected to port group vm_core" width="684" height="368" loading="lazy"><figcaption>The vCD cell: two network adapters, both on the same port group.</figcaption></figure>

The vCloud Director cell's **second network adapter**: same port group, same VLAN 120, but configured with an address from a different subnet, 198.51.100.1.

The cell itself confirmed the rest. Its neighbour table on eth1, the NIC with the 198.51.100.0/24 address, was full of 192.0.2.0/24 hosts:

```console
root@vcd-cell1 [ ~ ]# ip ad
2: eth0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc mq state UP group default qlen 1000
    link/ether 00:50:56:aa:45:01 brd ff:ff:ff:ff:ff:ff
    inet 192.0.2.45/24 brd 192.0.2.255 scope global eth0
3: eth1: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc mq state UP group default qlen 1000
    link/ether 00:50:56:aa:45:02 brd ff:ff:ff:ff:ff:ff
    inet 198.51.100.1/24 brd 198.51.100.255 scope global eth1
root@vcd-cell1 [ ~ ]# arp -a | grep eth1
dc1.example.net (192.0.2.11) at 00:0c:29:aa:00:11 [ether] on eth1
vcenter.example.net (192.0.2.42) at 00:50:56:aa:00:42 [ether] on eth1
esxi-07.example.net (192.0.2.79) at 08:f1:ea:aa:00:79 [ether] on eth1
esxi-06.example.net (192.0.2.78) at 5c:ba:2c:aa:00:78 [ether] on eth1
dhcp.example.net (192.0.2.13) at 00:50:56:aa:00:13 [ether] on eth1
esxi-02.example.net (192.0.2.74) at 5c:ba:2c:aa:00:74 [ether] on eth1
esxi-05.example.net (192.0.2.77) at 5c:ed:8c:aa:00:77 [ether] on eth1
? (192.0.2.210) at 00:50:56:aa:02:10 [ether] on eth1
? (192.0.2.1) at 00:50:56:aa:00:01 [ether] on eth1
```

The domain controller, vCenter, ESXi hosts, the DHCP server, other services, even the default gateway, all on the wrong NIC. Linux adds a neighbour entry for the sender whenever it answers an ARP request on an interface. So this list is everyone who had asked for 192.0.2.45 and got their answer from eth1. Any of them could have cached the wrong MAC. vCenter was simply the one whose traffic to the cell was busy enough to show up on a graph.

## Why it happened

A different subnet doesn't mean a different broadcast domain. Both NICs sat in VLAN 120, so both heard every ARP request in it. The rest is default Linux behaviour.

1. **Linux answers ARP for any local address on any interface** (`arp_ignore=0`, the default). It treats addresses as belonging to the host, not to one interface. So eth1 (4502) can answer "who has 192.0.2.45?" with its own MAC.
2. **vCenter cached 192.0.2.45 → 4502.**
3. **Everything still worked,** so nobody noticed:
   - frames to 4502 were flooded, reached eth1, and Linux accepted them because .45 is a local address;
   - vCD's replies left through eth0, because that's where its route to vCenter points, so they carried 4501, a MAC the fabric knows.
4. **vCenter never asked again.** Linux keeps a neighbour entry valid while TCP to that address keeps making progress. The replies arrived from the right IP, and which MAC they came from doesn't matter.
5. **The switches never learned 4502.** eth1 sends almost nothing in VLAN 120, and NX-OS ages MAC entries out after 1,800 seconds by default.
6. **So every vCenter → vCD frame was unknown unicast:**
   - flooded to every VTEP in VNI 10120 and every local port in VLAN 120;
   - visible on core1, because the LACP hash put vCenter's flow on core1;
   - spiking every ten minutes, most likely vCD's regular inventory sync with vCenter: bursts of large API responses, all of them flooded.

```text
vCenter 192.0.2.42 (0042)              ARP cache: 192.0.2.45 -> 0050.56aa.4502  (vCD eth1!)
   |  Po15 -> core1
   |         dst 4502 not in the MAC table -> UNKNOWN UNICAST
   |         +- copied to every VTEP with VNI 10120  (6.7 Kpps of copies, 72 Mbit/s)
   |         +- flooded out every local VLAN 120 port, Po14 included -> vCD eth1 accepts .45
   v
vCD cell  eth0 192.0.2.45   (4501)  --replies via eth0-->  vCenter   (known MAC, normal unicast)
          eth1 198.51.100.1 (4502)  silent in VLAN 120 -> never kept in the MAC table
```

**The trigger** was maintenance on 21 November: the vCD cell was powered off and on for a certificate renewal.

1. While it was off, its MAC aged out of the switches, and its entry in the ARP suppression cache went with it.
2. When it came back, vCenter had to resolve 192.0.2.45 from scratch. With nothing in the suppression cache, the request reached the VM, and **both NICs answered**.
3. Linux keeps the first reply and ignores conflicting ones for about a second. That day, eth1's reply arrived first.
4. The sessions between vCenter and vCD never went idle, so the wrong entry lived for nineteen days.

Every reboot of that cell was a coin flip. Earlier ones had simply landed the right way up.

## The fix

The cell's second adapter moved to its own port group and VLAN, `vcd-ha`. eth1 no longer hears ARP for 192.0.2.45, so a reboot can't flip the coin again.

<figure class="shot"><img src="/images/vxlan-unknown-unicast/vcd-cell-after.webp" alt="vSphere VM hardware summary after the fix: network adapter 1 still on vm_core, network adapter 2 now connected to port group vcd-ha" width="685" height="367" loading="lazy"><figcaption>After: the second adapter on its own port group.</figcaption></figure>

<figure class="shot"><img src="/images/vxlan-unknown-unicast/nve1-bum-after-fix.webp" alt="Zabbix graph of nve1 multicast packets on the day of the fix: core1 outbound spikes to 20-30 Kpps every ten minutes until about 16:00, then stays flat near 2 Kpps" width="1280" height="294" loading="lazy"><figcaption>The day of the fix: the ten-minute spikes stop at about 16:00, and core1's outbound settles at 1.8 Kpps, level with core2.</figcaption></figure>

The same capture on core2 after the change shows the proof. Not one frame from vCenter crosses the peer-link any more, only broadcasts, a little multicast and the switch's own internal frames:

```console
core2# ethanalyzer local interface inband mirror limit-captured-frames 30 detail | grep "Ethernet II"
Capturing on inband
Ethernet II, Src: 38:0e:4d:00:5e:0d (38:0e:4d:00:5e:0d), Dst: 00:00:de:ad:be:ef (00:00:de:ad:be:ef)
Ethernet II, Src: 00:50:56:aa:10:01 (00:50:56:aa:10:01), Dst: ff:ff:ff:ff:ff:ff (ff:ff:ff:ff:ff:ff)
Ethernet II, Src: b8:3f:d2:aa:10:02 (b8:3f:d2:aa:10:02), Dst: ff:ff:ff:ff:ff:ff (ff:ff:ff:ff:ff:ff)
Ethernet II, Src: 38:0e:4d:00:5e:4c (38:0e:4d:00:5e:4c), Dst: 01:00:0c:cc:cc:cd (01:00:0c:cc:cc:cd)
Ethernet II, Src: b8:3f:d2:aa:10:02 (b8:3f:d2:aa:10:02), Dst: 01:00:5e:00:00:fc (01:00:5e:00:00:fc)
Ethernet II, Src: 00:50:56:aa:00:13 (00:50:56:aa:00:13), Dst: ff:ff:ff:ff:ff:ff (ff:ff:ff:ff:ff:ff)
Ethernet II, Src: e0:07:1b:aa:10:03 (e0:07:1b:aa:10:03), Dst: 33:33:00:01:00:02 (33:33:00:01:00:02)
```

ARP broadcasts, PVST+ BPDUs (`01:00:0c:cc:cc:cd`), LLMNR (`01:00:5e:00:00:fc`) and DHCPv6 (`33:33:00:01:00:02`). The frames to `00:00:de:ad:be:ef` come from the switch's own MAC range to an internal NX-OS placeholder address; they're the switch talking to itself, so ignore them.

Other ways to fix it, if moving the NIC isn't possible:

- **Make Linux answer ARP only for an interface's own addresses,** and announce only those:
  ```sh
  # /etc/sysctl.d/90-arp.conf, then: sysctl --system
  net.ipv4.conf.all.arp_ignore = 1
  net.ipv4.conf.all.arp_announce = 2
  ```
- **Refresh vCenter's entry** once the real fix is in: `ip neigh show 192.0.2.45`, then `ip neigh del 192.0.2.45 dev <interface>`.
- **Don't** pin the MAC statically on the switches. The VM moves between port-channels on failover and vMotion, and a static entry would black-hole it.

## Aftermath: a new VLAN has to exist everywhere

Minutes after the change, Zabbix raised vSphere's distributed switch **MTU health check** alert on one host, and it cleared about 40 minutes later. The health check probes every VLAN of the distributed switch across a host's uplinks. A new VLAN that isn't yet allowed end to end on every uplink shows up exactly like this.

So `vcd-ha` has to exist everywhere a cell can run: in the Synergy uplink sets, on the switch trunks, and in the fabric as a VNI if the cells span frames. Otherwise a cell that DRS or HA moves to a host without it quietly loses its second NIC. A VLAN has to exist at every hop.

## What it wasn't

| Hypothesis | What ruled it out |
|---|---|
| An ARP sweep or discovery scan | 99% of local ARP was suppressed, and the flooded frames averaged 1,460 bytes |
| Flooded traffic from the peer-link, re-replicated | Only about 110 pps crossed it, at most 1.8 Kpps even replicated to every VTEP |
| The single-attached Synergy frame | Fixed; the flood didn't change |
| A structural asymmetry between the vPC peers | The long graph showed a single step on one afternoon |
| Two transit VNIs suspected first | One and zero flooded packets in the interval |
| vCD's MAC ageing out | Both MACs present, age 0, on both switches |
| A foreign switch sending BPDUs | The root ID was the pair's own vPC system MAC |

## Takeaways

1. **"Multicast" on `nve1` means BUM, including unknown unicast.** If nve1's outbound flood is far above local broadcast and multicast in, multiplied by the number of remote VTEPs, suspect unknown unicast.
2. **Per-VNI counters find the VNI fast,** and **bytes per flooded packet tell you what it is.** Around 1,400 bytes or more means a data flow; 60–300 bytes means ARP, ND or discovery.
3. **Divide a lifetime counter by the time since a step change** to check whether one VNI explains the whole jump.
4. **Graph a long window first.** One hour suggested a design problem; nineteen days showed an event with a timestamp.
5. **The vPC peer-link is a free tap for flooded traffic.** Mirroring its receive side on the peer worked where the transmit side on the source switch didn't.
6. **Two NICs of one Linux host in one VLAN cause ARP flux,** even with different subnets. Separate the VLANs, or set `arp_ignore=1` and `arp_announce=2`.
7. **A wrong ARP entry survives as long as TCP works,** and **ARP suppression can't help when nobody asks.**
8. **A Linux host's neighbour table shows which NIC has been answering ARP.** Entries on an interface for a subnet it doesn't have mean that NIC has been answering for addresses it shouldn't.
9. **A reboot can silently flip which MAC wins.** That's why floods like this seem to appear at random after maintenance.
10. **Alert on asymmetry between vPC peers.** A Zabbix trigger for nve1 outbound differing by more than three times for 30 minutes would have caught this on 21 November.

## Commands used

```text
# NX-OS: what is being flooded, and where
show interface counters                      # twice, a minute apart; compare per port
show interface nve1 counters
show nve vni <vni> counters                  # twice; TX multicast = flooded BUM for that VNI
show nve peers                               # the replication factor with ingress replication
show ip arp suppression-cache statistics
show mac address-table address <mac>
show l2route evpn mac all | include <mac>
show l2route evpn mac-ip all | include <ip>  # IP lookups need mac-ip
show vpc brief
show accounting log start-time <yyyy> <mon> <dd> <hh:mm:ss> end-time <...>

# NX-OS: capture flooded frames on the vPC peer (receive side of the peer-link)
monitor session 2
  source interface port-channel1 rx
  filter vlan <vlan>
  destination interface sup-eth0
  no shut
ethanalyzer local interface inband mirror limit-captured-frames 50
ethanalyzer local interface inband mirror limit-captured-frames 30 detail | grep "Ethernet II"
no monitor session 2

# Linux appliances (vCenter, vCD)
ip neigh show <ip>                           # which MAC is cached
ip neigh show dev eth1                       # who this NIC has been answering ARP for
ip -br addr ; ip -br link                    # which NIC owns which address and MAC
sysctl net.ipv4.conf.all.arp_ignore net.ipv4.conf.all.arp_announce

# PowerCLI: find the VM that owns a MAC
Get-VM | Get-NetworkAdapter | Where-Object MacAddress -eq '00:50:56:aa:45:02'
```

Names, addresses, MAC addresses and VLAN numbers are changed; counter values and timings are real.
