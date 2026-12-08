---
title: The BGP session that dies every three minutes
summary: Established, then "hold timer expired", then Established again, all day. Why a 180-second flap almost always points at MTU, and why raising the timers or adding BFD won't fix it.
tags: [bgp, mtu, troubleshooting]
---

A new eBGP peering comes up. The session reaches Established, the first prefixes arrive, and then, about three minutes later, it drops with a hold timer expiry. It comes back, runs for another three minutes, drops again. The flap counter climbs all afternoon.

When the period is that regular, the timer is telling you something. This article is about reading it.

## The timers, briefly

BGP peers exchange KEEPALIVE messages so each side knows the other is alive. Each side proposes a hold time in its OPEN message and the session uses the **lower** of the two. If no KEEPALIVE or UPDATE arrives within the hold time, the session is torn down with a NOTIFICATION, error code 4, "Hold Timer Expired". Keepalives are normally sent at a third of the hold time.

| Platform | Keepalive | Hold time |
|---|---|---|
| Cisco IOS-XE | 60 s | 180 s |
| Arista EOS | 60 s | 180 s |
| Juniper Junos | 30 s | 90 s |
| FRR, traditional defaults | 60 s | 180 s |
| FRR, datacenter defaults | 3 s | 9 s |

So a session against an IOS-XE or EOS peer that dies "every three minutes" is dying after exactly one hold time. Something stops all messages from one side right after the session starts working.

## Why the first three minutes are fine

Look at what crosses the TCP session in order:

1. The TCP handshake: small packets.
2. OPEN messages: small.
3. KEEPALIVEs: 19 bytes each.
4. UPDATEs: as large as TCP allows. With a full table, every segment is full-size.

If full-size packets are being dropped somewhere on the path, steps 1 to 3 succeed and the session reaches Established. Then the first big UPDATE segment disappears. TCP retransmits it, and it disappears again.

Here is the part that turns a stuck UPDATE into a dead session: **KEEPALIVEs travel in the same TCP stream.** TCP delivers bytes in order, so the peer can't read the 19-byte KEEPALIVE queued behind the lost UPDATE. From the peer's point of view, nothing arrives at all. 180 seconds later its hold timer expires and it sends the NOTIFICATION.

## Proving it

First, the pattern. On IOS-XE, the neighbor detail shows the last reset reason, the negotiated timers and how long ago the last message was read:

```console
R1#show ip bgp neighbors 192.0.2.2 | include BGP state|Last read|Last reset|hold time
R1#show ip bgp neighbors 192.0.2.2 | include max data segment
```

On Junos:

```console
user@mx1> show bgp neighbor 192.0.2.2 | match "State|Last State|Holdtime|Last Error"
```

The giveaway is "last read" climbing towards the hold time on one side while "last write" stays fresh: it is sending, the other side isn't receiving.

Then test the path with don't-fragment pings at full size, from the same source address the session uses:

```console
R1#ping 192.0.2.2 source Loopback0 size 1500 df-bit
R1#ping 192.0.2.2 source Loopback0 size 1400 df-bit
```

If the big one fails and the small one works, you've found it. The [article on PMTUD black holes](/articles/mtu-mss-pmtud-black-hole/) explains the ping sizes on other platforms.

## The usual causes

**MTU mismatch on the link.** One side is configured for jumbo frames, the other for 1500. OSPF would refuse to form an adjacency here, getting stuck in EXSTART or EXCHANGE because it compares MTUs in its database description packets. BGP has no such check: it comes up happily and then chokes.

**A tunnel in the path with broken PMTUD.** Multihop eBGP across a VPN, or iBGP over GRE, where something filters the ICMP "Fragmentation needed" messages. See the [tunnel MTU calculator](/tools/mtu/) for how much a stack of encapsulations really costs.

**Control-plane policing.** A policer that's fine for keepalives but drops the burst of a full-table transfer. The symptom is similar but less regular, and the CoPP drop counters will show it.

## What doesn't fix it

**Raising the hold time.** The UPDATE is still stuck. You'll just wait longer before failing.

**Adding BFD.** BFD packets are small and carried outside the TCP session, so they keep flowing happily while the UPDATE is stuck. BFD makes link failures fast to detect; it can't see a session that is alive but wedged.

## What does

Make the MTU match on both ends of the link, and make the path carry what the endpoints think it can. Where a tunnel is involved, set the tunnel MTU properly and let the ICMP through. If you can't fix the path, lower the segment size the session uses: Junos has `tcp-mss` under the BGP group, and most platforms can do path MTU discovery for BGP sessions, which is on by default on modern IOS-XE.

Next time a session flaps on a schedule, check the timer table first. 180 seconds is rarely a BGP problem.
