---
title: "Junos: any config as set commands"
tags: [junos]
---
Pipe any part of the configuration through `display set` to get the exact commands that would recreate it, ready to paste into another box:

```console
user@mx1> show configuration protocols bgp | display set
```

And to see what the last commit changed, compare against the previous rollback:

```console
user@mx1> show configuration | compare rollback 1
```
