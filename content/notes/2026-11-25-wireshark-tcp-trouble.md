---
title: "Wireshark: show only TCP trouble"
tags: [wireshark, tcp]
---
This display filter hides everything except the packets Wireshark's TCP analysis flagged: retransmissions, duplicate ACKs, zero windows, out-of-order segments. Window updates are excluded because they're usually noise.

```text
tcp.analysis.flags && !tcp.analysis.window_update
```

For a single question, narrow it: `tcp.analysis.retransmission` or `tcp.analysis.zero_window`.
