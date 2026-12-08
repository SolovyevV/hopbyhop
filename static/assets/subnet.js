// Subnet calculator: IPv4 and IPv6, all arithmetic in BigInt.
{
  const $ = (id) => document.getElementById(id);
  const inp = $('addr');
  const out = $('result');
  const split = $('split');
  const splitWrap = $('split-wrap');
  const KEY = 'hbh.subnet';
  const B = BigInt;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const num = (n) => n.toLocaleString('en-US');

  function p4(s) {
    const o = s.split('.');
    if (o.length !== 4) return null;
    let n = 0n;
    for (const x of o) {
      if (!/^\d{1,3}$/.test(x) || +x > 255) return null;
      n = (n << 8n) | B(+x);
    }
    return n;
  }
  const f4 = (n) => [24n, 16n, 8n, 0n].map((s) => String((n >> s) & 255n)).join('.');

  function p6(s) {
    s = s.toLowerCase();
    if (s.includes('.')) { // trailing dotted IPv4, e.g. ::ffff:192.0.2.1
      const i = s.lastIndexOf(':');
      const v4 = p4(s.slice(i + 1));
      if (v4 === null) return null;
      s = `${s.slice(0, i + 1)}${((v4 >> 16n) & 0xffffn).toString(16)}:${(v4 & 0xffffn).toString(16)}`;
    }
    const dbl = s.split('::');
    if (dbl.length > 2) return null;
    const head = dbl[0] ? dbl[0].split(':') : [];
    const tail = dbl.length === 2 && dbl[1] ? dbl[1].split(':') : [];
    if (dbl.length === 1 && head.length !== 8) return null;
    if (dbl.length === 2 && head.length + tail.length > 7) return null;
    const groups = [...head, ...Array(8 - head.length - tail.length).fill('0'), ...tail];
    let n = 0n;
    for (const g of groups) {
      if (!/^[0-9a-f]{1,4}$/.test(g)) return null;
      n = (n << 16n) | B(parseInt(g, 16));
    }
    return n;
  }
  const hextets = (n) => Array.from({ length: 8 }, (_, i) => Number((n >> B((7 - i) * 16)) & 0xffffn).toString(16));
  function f6(n) { // RFC 5952 compressed form
    const g = hextets(n);
    let bs = -1;
    let bl = 0;
    for (let i = 0; i < 8;) {
      if (g[i] === '0') {
        let j = i;
        while (j < 8 && g[j] === '0') j++;
        if (j - i > bl) { bs = i; bl = j - i; }
        i = j;
      } else i++;
    }
    if (bl < 2) return g.join(':');
    return `${g.slice(0, bs).join(':')}::${g.slice(bs + bl).join(':')}`;
  }
  const full6 = (n) => hextets(n).map((h) => h.padStart(4, '0')).join(':');

  const V4 = [
    ['255.255.255.255/32', 'Limited broadcast'], ['0.0.0.0/8', 'This network (RFC 791)'], ['10.0.0.0/8', 'Private (RFC 1918)'],
    ['100.64.0.0/10', 'Shared address space, CGNAT (RFC 6598)'], ['127.0.0.0/8', 'Loopback'], ['169.254.0.0/16', 'Link-local (RFC 3927)'],
    ['172.16.0.0/12', 'Private (RFC 1918)'], ['192.0.0.0/24', 'IETF protocol assignments'], ['192.0.2.0/24', 'Documentation, TEST-NET-1'],
    ['192.168.0.0/16', 'Private (RFC 1918)'], ['198.18.0.0/15', 'Benchmarking (RFC 2544)'], ['198.51.100.0/24', 'Documentation, TEST-NET-2'],
    ['203.0.113.0/24', 'Documentation, TEST-NET-3'], ['224.0.0.0/4', 'Multicast'], ['240.0.0.0/4', 'Reserved'],
  ];
  const V6 = [
    ['::/128', 'Unspecified'], ['::1/128', 'Loopback'], ['::ffff:0:0/96', 'IPv4-mapped'], ['64:ff9b::/96', 'NAT64 well-known prefix'],
    ['2001:db8::/32', 'Documentation (RFC 3849)'], ['2002::/16', '6to4'], ['fc00::/7', 'Unique local, ULA (RFC 4193)'],
    ['fe80::/10', 'Link-local'], ['ff00::/8', 'Multicast'], ['2000::/3', 'Global unicast'],
  ];
  const maskOf = (bits, p) => ((1n << B(bits)) - 1n) ^ ((1n << B(bits - p)) - 1n);
  const RANGES = { 4: V4, 6: V6 };
  const parsedRanges = {};
  for (const v of [4, 6]) {
    parsedRanges[v] = RANGES[v].map(([c, label]) => {
      const [a, p] = c.split('/');
      return { net: v === 4 ? p4(a) : p6(a), p: +p, label };
    });
  }
  function scope(v, bits, net, p) {
    if (p === 0) return 'Default route';
    let inside = false;
    for (const r of parsedRanges[v]) {
      if (p >= r.p && (net & maskOf(bits, r.p)) === r.net) return r.label;
      if (p < r.p && (r.net & maskOf(bits, p)) === net) inside = true;
    }
    if (inside) return 'Contains special-purpose ranges';
    return v === 4 ? 'Public unicast' : 'Unassigned';
  }

  function parse(raw) {
    const s = raw.trim().replace(/%[\w.-]+/, '');
    if (!s) return { err: 'Type an address, for example 192.0.2.10/24 or 2001:db8::/48.' };
    const parts = s.split(/\s*\/\s*|\s+/);
    if (parts.length > 2) return { err: 'Use one address and one prefix length or netmask.' };
    const [a, pre] = parts;
    const v = a.includes(':') ? 6 : 4;
    const bits = v === 4 ? 32 : 128;
    const ip = v === 4 ? p4(a) : p6(a);
    if (ip === null) return { err: `“${a}” isn’t a valid IPv${v} address.` };
    let p;
    let assumed = false;
    if (pre === undefined) { p = v === 4 ? 24 : 64; assumed = true; }
    else if (v === 4 && pre.includes('.')) {
      const m = p4(pre);
      if (m === null) return { err: `“${pre}” isn’t a valid netmask.` };
      const inv = 0xffffffffn ^ m;
      if ((inv & (inv + 1n)) !== 0n) return { err: `${pre} isn’t a contiguous netmask. (Wildcard masks go in ACLs, not here.)` };
      p = 32 - (inv + 1n).toString(2).length + 1;
    } else if (/^\d{1,3}$/.test(pre) && +pre <= bits) p = +pre;
    else return { err: `The prefix length must be between 0 and ${bits} for IPv${v}.` };
    return { v, bits, ip, p, assumed };
  }

  function bitsFigure(r) {
    const { v, bits, ip, p } = r;
    if (v === 4) {
      const groups = [0, 1, 2, 3].map((g) => {
        const cells = Array.from({ length: 8 }, (_, i) => {
          const pos = g * 8 + i;
          const bit = (ip >> B(31 - pos)) & 1n;
          return `<span class="bit${pos >= p ? ' h' : ''}">${bit}</span>`;
        }).join('');
        return `<div class="grp">${cells}<span class="grp-l">${(ip >> B(24 - g * 8)) & 255n}</span></div>`;
      });
      return `<div class="bits v4" role="img" aria-label="${p} network bits, ${bits - p} host bits">${groups.join('')}</div>`;
    }
    const groups = Array.from({ length: 8 }, (_, g) => {
      const cells = Array.from({ length: 4 }, (_, i) => {
        const pos = (g * 4 + i) * 4; // first bit of this nibble
        const nib = Number((ip >> B(124 - pos)) & 0xfn).toString(16);
        const netBits = Math.max(0, Math.min(4, p - pos));
        const style = netBits > 0 && netBits < 4 ? ` style="background:linear-gradient(90deg,var(--aqua) ${netBits * 25}%,var(--yellow) ${netBits * 25}%);color:#0e1417"` : '';
        return `<span class="bit${netBits === 0 ? ' h' : ''}"${style}>${nib}</span>`;
      }).join('');
      return `<div class="grp">${cells}<span class="grp-l">${hextets(ip)[g]}</span></div>`;
    });
    return `<div class="bits v6" role="img" aria-label="${p} network bits, ${bits - p} interface bits">${groups.join('')}</div>`;
  }

  const row = (k, val, copy = true) => `<div><dt>${esc(k)}</dt><dd>${esc(val)}</dd>${copy ? `<button class="cp" type="button" data-copy="${esc(val)}">Copy</button>` : '<span></span>'}</div>`;

  function fillSplit(r) {
    const max = Math.min(r.bits, r.p + (r.v === 4 ? 8 : 16));
    const opts = [];
    for (let n = r.p + 1; n <= max; n++) opts.push(n);
    if (r.v === 6 && r.p < 64 && !opts.includes(64)) opts.push(64);
    splitWrap.hidden = !opts.length;
    const want = +split.value;
    split.innerHTML = opts.map((n) => `<option value="${n}">/${n}: ${num(2n ** B(n - r.p))} subnets</option>`).join('');
    if (opts.includes(want) && split.dataset.for === `${r.v}/${r.p}`) split.value = String(want);
    else split.value = String(r.v === 6 && r.p < 64 && 64 - r.p <= 16 ? 64 : opts[Math.min(1, opts.length - 1)] ?? '');
    split.dataset.for = `${r.v}/${r.p}`;
  }

  function subnetsList(r, net) {
    if (splitWrap.hidden || !split.value) return '';
    const n = +split.value;
    const count = 2n ** B(n - r.p);
    const size = 1n << B(r.bits - n);
    const show = count < 16n ? Number(count) : 16;
    const items = [];
    for (let i = 0; i < show; i++) {
      const s = net + B(i) * size;
      const e = s + size - 1n;
      if (r.v === 4) {
        const range = n >= 31 ? `${f4(s)} – ${f4(e)}` : `${f4(s + 1n)} – ${f4(e - 1n)}`;
        items.push(`<li><span>${f4(s)}/${n}</span><span>${range}</span></li>`);
      } else items.push(`<li><span>${f6(s)}/${n}</span><span>to ${f6(e)}</span></li>`);
    }
    const rest = count - B(show);
    return `<h3>Split /${r.p} into /${n}</h3><ol class="subnets">${items.join('')}</ol>${rest > 0n ? `<p class="more">and ${num(rest)} more.</p>` : ''}`;
  }

  function render() {
    const r = parse(inp.value);
    document.querySelectorAll('.preset').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === inp.value.trim())));
    if (r.err) {
      out.innerHTML = `<div class="err"><b>Can’t read that.</b> ${esc(r.err)}</div>`;
      splitWrap.hidden = true;
      return;
    }
    try { localStorage.setItem(KEY, inp.value); } catch { /* private mode */ }
    const { v, bits, ip, p } = r;
    const host = (1n << B(bits - p)) - 1n;
    const mask = maskOf(bits, p);
    const net = ip & mask;
    const last = net | host;
    const total = 1n << B(bits - p);
    const sc = scope(v, bits, net, p);
    fillSplit(r);
    let rows = '';
    let headline;
    let pills;
    if (v === 4) {
      const usable = p === 32 ? 1n : p === 31 ? 2n : total - 2n;
      const first = p >= 31 ? net : net + 1n;
      const lastH = p >= 31 ? last : last - 1n;
      headline = `${f4(net)}/${p}`;
      pills = [`${num(usable)} usable host${usable === 1n ? '' : 's'}`, sc];
      rows += row('Netmask', f4(mask)) + row('Wildcard mask', f4(host));
      rows += row('First host', f4(first)) + row('Last host', f4(lastH));
      rows += row('Broadcast', p === 32 ? 'none, host route' : p === 31 ? 'none, point-to-point (RFC 3021)' : f4(last), p < 31);
      rows += row('Addresses in block', num(total), false);
      if (p === 8 || p === 16 || p === 24) {
        const oct = f4(net).split('.').slice(0, p / 8).reverse().join('.');
        rows += row('Reverse DNS zone', `${oct}.in-addr.arpa`);
      }
      rows += row('Hex', `0x${net.toString(16).padStart(8, '0')}`);
    } else {
      headline = `${f6(net)}/${p}`;
      const s64 = p <= 64 ? `${num(1n << B(64 - p))} /64 subnet${p === 64 ? '' : 's'}` : `smaller than a /64`;
      pills = [s64, sc];
      rows += row('Expanded', full6(net));
      rows += row('First address', f6(net)) + row('Last address', f6(last));
      rows += row('Addresses in block', bits - p > 32 ? `2^${bits - p} = ${num(total)}` : num(total), false);
      if (p % 4 === 0 && p > 0) {
        const nibs = full6(net).replaceAll(':', '').slice(0, p / 4).split('').reverse().join('.');
        rows += row('Reverse DNS zone', `${nibs}.ip6.arpa`);
      }
    }
    out.innerHTML = `
      <p class="res-label">Network</p>
      <p class="big">${esc(headline)}</p>
      <ul class="pills">${pills.map((x, i) => `<li class="pill${i === 1 && /Documentation|Private|Unique|CGNAT/.test(x) ? ' ok' : ''}">${esc(x)}</li>`).join('')}${r.assumed ? `<li class="pill warn">No prefix given, assumed /${p}</li>` : ''}</ul>
      ${bitsFigure(r)}
      <p class="legend"><span><i class="sw-n"></i>Network, ${p} bit${p === 1 ? '' : 's'}</span><span><i class="sw-h"></i>${v === 4 ? 'Host' : 'Interface'}, ${bits - p} bit${bits - p === 1 ? '' : 's'}</span><span class="muted">${v === 4 ? 'The address you typed, bit by bit' : 'The address you typed, one hex digit per cell'}</span></p>
      <dl class="kv">${row('Network', headline)}${rows}</dl>
      ${subnetsList(r, net)}`;
  }

  try { const saved = localStorage.getItem(KEY); if (saved) inp.value = saved; } catch { /* ignore */ }
  inp.addEventListener('input', render);
  split.addEventListener('change', render);
  document.querySelectorAll('.preset').forEach((b) => b.addEventListener('click', () => { inp.value = b.dataset.v; render(); inp.focus(); }));
  render();
}
