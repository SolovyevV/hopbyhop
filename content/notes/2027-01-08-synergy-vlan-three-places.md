---
title: "Synergy: a VLAN has to exist three times"
tags: [synergy, oneview, vlan]
---
In HPE OneView a VLAN reaches a server's NIC only if it exists in all three places:

1. An **Ethernet network** with the VLAN ID.
2. The **uplink set** that faces the leaves.
3. The **network set**, or connection, in the server profiles of every host that needs it. For an NSX edge cluster that means every host the Edges can move to.

Miss one and the VLAN stops at the edge of the frame, with nothing in any log to say so. The leaves simply never learn the MAC addresses behind it. It was the third of the three fixes in [One VLAN, seven hops](/articles/physical-vlan-to-cloud-director-edge/).
