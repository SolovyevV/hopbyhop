---
title: Who's listening on TCP 179?
tags: [linux, bgp]
---
On a Linux box running FRR, BIRD or GoBGP, check which process owns the BGP port, and whether it bound to the address you expected:

```console
$ sudo ss -ltnp 'sport = :179'
```

No output means nothing is listening, so the peer's connection attempts get a TCP reset. Seeing `127.0.0.1:179` instead of `0.0.0.0:179` or the peering address explains a session stuck in Active.
