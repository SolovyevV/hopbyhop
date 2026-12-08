---
title: Reading traceroute without fooling yourself
summary: Latency spikes that aren't real, stars that aren't loss, and the return path you can't see. Three rules that stop most traceroute misreadings.
tags: [troubleshooting, icmp, mpls]
---

Traceroute is the first tool most of us reach for when "the network is slow", and it is the one that gets misread most often. The output looks like a list of facts. It's really a list of replies from devices that were never designed to answer quickly, about a path that only goes one way.

Here are three rules that cover most of the mistakes, and what to run instead when traceroute isn't enough.

## How it works, in one paragraph

Traceroute sends probes with the IP TTL set to 1, then 2, then 3, and so on. Each router decrements the TTL; the one that takes it to zero drops the packet and sends back an ICMP Time Exceeded (type 11, code 0). The source address of that ICMP message is the hop you see. Linux `traceroute` sends UDP to ports starting at 33434 by default, Windows `tracert` sends ICMP Echo, and `traceroute -T` sends TCP SYNs. Three probes per hop, so three timings per line.

## Rule 1: latency only matters if it carries on to the end

```console
$ traceroute -n 198.51.100.20
traceroute to 198.51.100.20 (198.51.100.20), 30 hops max, 60 byte packets
 1  192.168.1.1  0.612 ms  0.580 ms  0.561 ms
 2  100.64.12.1  6.903 ms  7.114 ms  6.870 ms
 3  203.0.113.9  8.210 ms  8.004 ms  8.117 ms
 4  203.0.113.46  181.522 ms  176.903 ms  190.215 ms
 5  198.51.100.1  31.877 ms  32.104 ms  31.950 ms
 6  198.51.100.20  32.411 ms  32.390 ms  32.502 ms
```

Hop 4 looks terrible. It isn't. Routers forward packets in hardware, but they build ICMP Time Exceeded replies on the control-plane CPU, which rate-limits them and gives them the lowest priority. Hop 4 is slow to *answer*, not slow to *forward*: everything behind it comes back in 32 ms.

A real problem looks different: the latency jumps at one hop and every hop after it inherits the jump.

## Rule 2: stars are not packet loss

`* * *` means no reply arrived within the timeout. That can be a filter, an ICMP rate limit or a device configured not to send Time Exceeded at all. If later hops answer, packets went through the silent hop just fine.

Stars at the **end** are a different story. Often the destination, or a firewall in front of it, drops the UDP probes to high ports. Try a protocol it does accept:

```console
$ traceroute -T -p 443 -n 198.51.100.20
$ traceroute -I -n 198.51.100.20
```

The same goes for loss percentages in `mtr`: loss at an intermediate hop that doesn't continue to the last hop is ICMP rate limiting. Only loss that persists to the destination is loss your traffic sees.

## Rule 3: the return path is invisible

Each timing is a round trip: your probe goes out along the path traceroute shows you, and the ICMP reply comes back along whatever path the replying router picks. On the internet those are often different. A jump in latency between two hops might be on the return path of the second hop, nowhere near the link between them.

When it matters, look from the other end: ask the remote side for a traceroute back to you, or use a looking glass inside the far network.

## ECMP and the diamonds

Classic traceroute changes the destination port for every probe. Routers that load-balance per flow hash on those ports, so consecutive probes can take different equal-cost paths, and you get two or three different addresses at the same hop. Worse, you can get a path that doesn't exist: hop 3 from one branch and hop 4 from another.

Keep the flow identifiers fixed and the path stays put:

```console
$ traceroute -U -p 53 -n 198.51.100.20
$ mtr -rwzc 100 --tcp --port 443 198.51.100.20
```

`-U` on Linux `traceroute` uses one fixed UDP port instead of incrementing it. The `mtr` line runs 100 rounds in report mode (`-r`), wide output (`-w`), with AS numbers (`-z`), using TCP to port 443. This is the idea behind Paris traceroute, which pioneered the fix.

## MPLS hops all look the same

Inside an MPLS core you may see several hops with almost identical timings, all close to the timing of the far edge. That's not a coincidence. A P router that expires a labelled packet can't route the ICMP reply itself, so it sends it on down the LSP to the egress PE, which routes it back to you. Every core hop's reply makes the full trip.

If the provider propagates TTL into the label stack, you'll also see the labels, carried in ICMP extensions (RFC 4950); Linux `traceroute -e` prints them. If they don't (`no mpls ip propagate-ttl` on Cisco), the whole core collapses into a single hop.

## Cheat sheet

| What you see | What it usually means | What to do |
|---|---|---|
| High latency at one hop, normal after | Slow ICMP generation on that router | Ignore it |
| High latency from one hop onwards | Real delay on that link, or on the return path | Check the reverse path too |
| `* * *` mid-path, replies after | Filtered or rate-limited ICMP | Ignore it |
| `* * *` at the end | Destination drops your probe protocol | Use `-T -p 443` or `-I` |
| Several addresses at one hop | ECMP, probes taking different paths | Fix the ports with `-U` or `mtr --tcp` |
| Same RTT across several hops | MPLS core returning ICMP via the egress PE | Read the labels with `-e` |

Traceroute shows you which routers *answered*. Use it to find where to look, then confirm with something that measures your actual traffic.
