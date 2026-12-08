---
title: MTU, MSS and the PMTUD black hole
summary: Ping works, SSH logs in, then the web page hangs halfway. Why big packets vanish when ICMP is filtered, how to prove it in two pings, and the fixes in the order to apply them.
tags: [mtu, tcp, tunnels, troubleshooting]
---

The ticket usually reads like this: the VPN is up, ping works, SSH logs in fine, but `git clone` stalls, some websites load half a page, and file transfers start and then freeze. Small things work, big things don't.

That pattern almost always means large packets are being dropped somewhere and nobody is telling the sender. This is a path MTU discovery black hole.

## Two numbers: MTU and MSS

**MTU** is the largest IP packet a link can carry. On Ethernet that's 1500 bytes. Tunnels lower it, because each one wraps your packet in extra headers.

**MSS** is the largest chunk of TCP payload a host will accept in one segment. Each side announces its own in the SYN, normally its interface MTU minus 40 bytes for IPv4 (20 IP + 20 TCP) or minus 60 for IPv6. On plain Ethernet that's 1460.

The catch: each host only knows its *own* MTU. A server on a 1500-byte LAN happily sends 1500-byte packets toward you, even when a 1400-byte tunnel sits in the middle.

## How PMTUD is supposed to work

Most stacks send TCP with the Don't Fragment (DF) bit set. When a router can't forward a packet because it's too big for the next link, it drops it and sends back an ICMP "Fragmentation needed" message (type 3, code 4) with the MTU it can handle (RFC 1191). The sender lowers its packet size for that destination and retransmits. IPv6 routers never fragment at all; they send ICMPv6 type 2, "Packet Too Big" (RFC 8201).

## How it breaks

Somebody, at some point, decided ICMP is dangerous and blocked all of it. Now the router still drops the big packet, but its ICMP message never reaches the sender. The sender waits, retransmits the same full-size segment, waits again. The TCP handshake worked because SYNs are small. The first full-size data segment disappears forever.

That's why SSH logs in (small packets) and then hangs when you `cat` a large file, and why a TLS handshake stalls when the server sends a certificate chain that fills a full-size packet.

## Prove it with two pings

Send a ping that exactly fills a 1500-byte packet with DF set, then a smaller one. 1472 bytes of payload + 8 bytes ICMP header + 20 bytes IP header = 1500.

```console
$ ping -M do -s 1472 -c 2 192.0.2.10
PING 192.0.2.10 (192.0.2.10) 1472(1500) bytes of data.

--- 192.0.2.10 ping statistics ---
2 packets transmitted, 0 received, 100% packet loss, time 1013ms

$ ping -M do -s 1372 -c 2 192.0.2.10
PING 192.0.2.10 (192.0.2.10) 1372(1400) bytes of data.
1380 bytes from 192.0.2.10: icmp_seq=1 ttl=57 time=21.4 ms
1380 bytes from 192.0.2.10: icmp_seq=2 ttl=57 time=21.2 ms
```

Big pings vanish without an error, small ones work: that's the black hole. If PMTUD were working you'd see `Frag needed and DF set (mtu = 1400)` from the router instead of silence. Move the size up and down to find the exact limit.

The same test on other platforms:

| Platform | Don't-fragment ping that fills 1500 bytes |
|---|---|
| Linux | `ping -M do -s 1472 192.0.2.10` |
| macOS | `ping -D -s 1472 192.0.2.10` |
| Windows | `ping -f -l 1472 192.0.2.10` |
| Cisco IOS-XE | `ping 192.0.2.10 size 1500 df-bit` |
| Junos | `ping 192.0.2.10 size 1472 do-not-fragment` |

Note that IOS-XE counts the whole IP packet in `size`, while the others count only the ICMP payload.

## Where the bytes go

Every encapsulation takes its share of the 1500. A few common ones:

| Encapsulation | Overhead | Inner MTU on a 1500 link |
|---|---|---|
| PPPoE | 8 | 1492 |
| GRE over IPv4 | 24 | 1476 |
| VXLAN over IPv4 | 50 | 1450 |
| WireGuard over IPv4 | 60 | 1440 |
| WireGuard over IPv6 | 80 | 1420 |
| IPsec ESP, AES-GCM, tunnel mode | 54 and up | about 1446 |

Stack two of them and the overheads add up. The [tunnel MTU calculator](/tools/mtu/) does the arithmetic, including the ESP padding that makes IPsec awkward.

## Fixes, in the order to apply them

**1. Let the ICMP through.** Permit ICMP type 3 code 4 and ICMPv6 type 2 on every firewall in the path. Breaking PMTUD breaks the network; it doesn't secure it.

**2. Set the tunnel MTU correctly.** Configure the tunnel interface with the MTU it can really carry, so the router sends a proper "Fragmentation needed" back to the sender instead of something further along dropping the packet silently.

**3. Clamp the MSS at the tunnel edge.** The router rewrites the MSS in passing SYNs so both ends agree to send smaller segments from the start. It works even when ICMP is broken somewhere you don't control.

```ios
interface Tunnel0
 ip mtu 1400
 ip tcp adjust-mss 1360
```

```sh
# Linux router: clamp forwarded SYNs to the route's MTU
iptables -t mangle -A FORWARD -p tcp --tcp-flags SYN,RST SYN \
  -j TCPMSS --clamp-mss-to-pmtu
```

**4. Turn on black hole detection on hosts you control.** Packetization-layer PMTUD (RFC 4821) lets TCP find the path MTU by probing instead of trusting ICMP. On Linux, `net.ipv4.tcp_mtu_probing = 1` enables it once a black hole is suspected.

## MSS clamping only fixes TCP

UDP has no MSS to rewrite. QUIC, DNS with large responses, and VPNs that run over UDP still depend on PMTUD or on their own probing. QUIC starts conservatively at 1200 bytes and probes upwards for exactly this reason.

So clamp the MSS to make the tickets stop today, then go and find whoever is dropping your ICMP.
