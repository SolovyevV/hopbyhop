---
title: Ping from a tenant's Tier-1, on the NSX Edge itself
tags: [nsx-t, troubleshooting]
---
When a Cloud Director Edge Gateway can't reach something, test from the Edge node itself, inside the tenant's routing context:

```console
edge01> get logical-routers
edge01> vrf 5
edge01(tier1_sr)> get interfaces
edge01(tier1_sr)> ping 198.51.100.1
```

`get logical-routers` lists the Tier-1 service routers on that Edge with their VRF numbers; pick the tenant's. If the interface is there and the ping still fails, the problem is between this Edge and the target, not in Cloud Director. From [One VLAN, seven hops](/articles/physical-vlan-to-cloud-director-edge/).
