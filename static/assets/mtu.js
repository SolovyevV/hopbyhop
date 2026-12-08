// Tunnel MTU and MSS: subtract each encapsulation from the link MTU, outermost first.
{
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const KEY = 'hbh.mtu';

  const CAT = {
    pppoe: { name: 'PPPoE', short: 'PPPoE', b: 8, note: 'PPPoE 6 + PPP 2' },
    mpls: { name: 'MPLS label', short: 'MPLS', b: 4, note: 'one label stack entry' },
    gre4: { name: 'GRE over IPv4', short: 'GRE', b: 24, note: 'IPv4 20 + GRE 4' },
    gre4k: { name: 'GRE over IPv4 with key', short: 'GRE+key', b: 28, note: 'IPv4 20 + GRE 4 + key 4' },
    gre6: { name: 'GRE over IPv6', short: 'GRE/v6', b: 44, note: 'IPv6 40 + GRE 4' },
    ipip: { name: 'IP-in-IP or 6in4', short: 'IP-in-IP', b: 20, note: 'one extra IPv4 header' },
    vx4: { name: 'VXLAN over IPv4', short: 'VXLAN', b: 50, note: 'IPv4 20 + UDP 8 + VXLAN 8 + inner Ethernet 14' },
    vx6: { name: 'VXLAN over IPv6', short: 'VXLAN/v6', b: 70, note: 'IPv6 40 + UDP 8 + VXLAN 8 + inner Ethernet 14' },
    gnv4: { name: 'Geneve over IPv4, no options', short: 'Geneve', b: 50, note: 'IPv4 20 + UDP 8 + Geneve 8 + inner Ethernet 14' },
    wg4: { name: 'WireGuard over IPv4', short: 'WireGuard', b: 60, note: 'IPv4 20 + UDP 8 + WireGuard 32' },
    wg6: { name: 'WireGuard over IPv6', short: 'WG/v6', b: 80, note: 'IPv6 40 + UDP 8 + WireGuard 32' },
    natt: { name: 'NAT-T (UDP 4500)', short: 'NAT-T', b: 8, note: 'UDP 8, goes directly above ESP' },
    espgt: { name: 'IPsec ESP tunnel, AES-GCM', short: 'ESP tunnel', esp: { ip: 20, iv: 8, icv: 16, al: 4 }, note: 'IPv4 20 + ESP 8 + IV 8 + ICV 16 + pad + 2' },
    espgx: { name: 'IPsec ESP transport, AES-GCM', short: 'ESP', esp: { ip: 0, iv: 8, icv: 16, al: 4 }, note: 'ESP 8 + IV 8 + ICV 16 + pad + 2' },
    espct: { name: 'IPsec ESP tunnel, AES-CBC + SHA-1', short: 'ESP tunnel', esp: { ip: 20, iv: 16, icv: 12, al: 16 }, note: 'IPv4 20 + ESP 8 + IV 16 + ICV 12 + pad to 16 + 2' },
    espcx: { name: 'IPsec ESP transport, AES-CBC + SHA-1', short: 'ESP', esp: { ip: 0, iv: 16, icv: 12, al: 16 }, note: 'ESP 8 + IV 16 + ICV 12 + pad to 16 + 2' },
  };
  const SCN = {
    dsl: { mtu: 1500, stack: ['pppoe', 'espgx', 'gre4'] },
    vxlan: { mtu: 1500, stack: ['vx4'] },
    wg: { mtu: 1500, stack: ['pppoe', 'wg4'] },
    l3vpn: { mtu: 1500, stack: ['mpls', 'mpls'] },
    natt: { mtu: 1500, stack: ['natt', 'espct'] },
  };

  let state = { mtu: 1500, stack: [...SCN.dsl.stack] };
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (s && Number.isFinite(s.mtu) && Array.isArray(s.stack) && s.stack.every((id) => CAT[id])) state = s;
  } catch { /* ignore */ }

  const mtuIn = $('mtu');
  const list = $('layers');
  const out = $('result');
  const bar = $('sumbar');
  document.querySelector('.tool').classList.add('flip');

  function calc(mtu, stack) {
    let avail = mtu;
    const rows = [];
    for (const id of stack) {
      const L = CAT[id];
      let inner;
      if (L.esp) {
        const fixed = L.esp.ip + 8 + L.esp.iv + L.esp.icv;
        inner = Math.floor((avail - fixed) / L.esp.al) * L.esp.al - 2;
      } else inner = avail - L.b;
      rows.push({ id, L, used: avail - inner, after: inner });
      avail = inner;
    }
    return { inner: avail, rows };
  }

  function drawList() {
    list.innerHTML = state.stack.length ? state.stack.map((id, i) => {
      const L = CAT[id];
      return `<li><span>${esc(L.name)}<small>${esc(L.note)}</small></span>
        <button class="ib" type="button" data-act="up" data-i="${i}" aria-label="Move ${esc(L.name)} out" ${i === 0 ? 'disabled' : ''}>↑</button>
        <button class="ib" type="button" data-act="down" data-i="${i}" aria-label="Move ${esc(L.name)} in" ${i === state.stack.length - 1 ? 'disabled' : ''}>↓</button>
        <button class="ib" type="button" data-act="del" data-i="${i}" aria-label="Remove ${esc(L.name)}">×</button></li>`;
    }).join('') : '<li class="empty">No encapsulation: the inner MTU is the link MTU. Add a layer below.</li>';
  }

  function render(typing = false) {
    if (!typing) mtuIn.value = state.mtu;
    drawList();
    document.querySelectorAll('[data-mtu]').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.mtu === state.mtu)));
    document.querySelectorAll('[data-scn]').forEach((b) => {
      const s = SCN[b.dataset.scn];
      b.setAttribute('aria-pressed', String(s.mtu === state.mtu && s.stack.join() === state.stack.join()));
    });
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* ignore */ }

    if (!Number.isFinite(state.mtu) || state.mtu < 68 || state.mtu > 65535) {
      out.innerHTML = '<div class="err"><b>Check the link MTU.</b> IPv4 needs at least 68 bytes and nothing goes above 65,535.</div>';
      bar.textContent = '';
      return;
    }
    const { inner, rows } = calc(state.mtu, state.stack);
    if (inner < 68) {
      out.innerHTML = `<div class="err"><b>Nothing fits.</b> After ${rows.length} layers only ${Math.max(inner, 0)} bytes are left, below the 68-byte IPv4 minimum.</div>`;
      bar.textContent = '';
      return;
    }
    const mss4 = inner - 40;
    const mss6 = inner - 60;
    const overhead = state.mtu - inner;
    const warns = [];
    if (inner < 1280) warns.push(`At ${inner} bytes this tunnel is below the IPv6 minimum MTU of 1280, so IPv6 can’t run over it without fragmenting the outer packets.`);
    if (state.stack.includes('natt') && !state.stack.some((id) => CAT[id].esp)) warns.push('NAT-T only makes sense directly above an ESP layer.');
    const pkt = rows.map((r) => `<div class="hd"><b>${esc(r.L.short)}</b><span>${r.used} B</span></div>`).join('')
      + `<div class="pl"><b>Inner IP packet</b><span>up to ${inner} B</span></div>`;
    const prop = rows.map((r) => `<i style="flex:${r.used}" title="${esc(r.L.name)}: ${r.used} bytes"></i>`).join('') + `<b style="flex:${inner}"></b>`;
    const table = rows.length ? `<h3>Layer by layer</h3><div class="scroll"><table class="tbl"><thead><tr><th>Layer</th><th class="num">Takes</th><th class="num">Left inside</th></tr></thead><tbody>
      <tr><td>Link</td><td class="num"></td><td class="num">${state.mtu}</td></tr>
      ${rows.map((r) => `<tr><td>${esc(r.L.name)}</td><td class="num">${r.used}</td><td class="num">${r.after}</td></tr>`).join('')}
      </tbody></table></div>` : '';
    const ios = `interface Tunnel0\n ip mtu ${inner}\n ip tcp adjust-mss ${mss4}${inner >= 1280 ? `\n ipv6 mtu ${inner}\n ipv6 tcp adjust-mss ${mss6}` : ''}`;
    const linux = `ip link set dev tun0 mtu ${inner}\niptables -t mangle -A FORWARD -o tun0 -p tcp \\\n  --tcp-flags SYN,RST SYN -j TCPMSS --set-mss ${mss4}`;
    const block = (label, text) => `<figure class="code"><figcaption><span>${label}</span><button class="copy" type="button" data-copy="${esc(text)}">Copy</button></figcaption><pre><code>${esc(text)}</code></pre></figure>`;

    out.innerHTML = `
      <p class="res-label">Inner IP MTU</p>
      <p class="big">${inner}<small>bytes</small></p>
      <ul class="pills"><li class="pill">TCP MSS ${mss4} over IPv4</li><li class="pill">TCP MSS ${mss6} over IPv6</li><li class="pill${overhead ? ' warn' : ''}">${overhead} B of overhead</li></ul>
      <div class="packet" role="img" aria-label="Packet layout, outermost header first">${pkt}</div>
      <div class="prop" aria-hidden="true">${prop}</div>
      <div class="prop-l"><span>to scale: ${state.mtu} bytes on the wire</span><span>${((inner / state.mtu) * 100).toFixed(1)}% left for your packet</span></div>
      ${warns.map((w) => `<p class="note-warn">${esc(w)}</p>`).join('')}
      ${table}
      <h3>Config to match</h3>
      <div class="cfgs">${block('IOS-XE', ios)}${block('Linux', linux)}</div>`;
    bar.innerHTML = `<span>MTU ${inner}</span><span>MSS ${mss4} / ${mss6}</span>`;
  }

  mtuIn.addEventListener('input', () => { state.mtu = mtuIn.value === '' ? NaN : Math.round(+mtuIn.value); render(true); });
  list.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const i = +b.dataset.i;
    const s = state.stack;
    if (b.dataset.act === 'del') s.splice(i, 1);
    if (b.dataset.act === 'up' && i > 0) [s[i - 1], s[i]] = [s[i], s[i - 1]];
    if (b.dataset.act === 'down' && i < s.length - 1) [s[i + 1], s[i]] = [s[i], s[i + 1]];
    render();
    const again = list.querySelector(`[data-act="${b.dataset.act}"][data-i="${b.dataset.act === 'up' ? i - 1 : b.dataset.act === 'down' ? i + 1 : i}"]`) || $('add');
    again.focus();
  });
  $('addbtn').addEventListener('click', () => { if (state.stack.length < 8) { state.stack.push($('add').value); render(); } });
  document.querySelectorAll('[data-mtu]').forEach((b) => b.addEventListener('click', () => { state.mtu = +b.dataset.mtu; render(); }));
  document.querySelectorAll('[data-scn]').forEach((b) => b.addEventListener('click', () => {
    const s = SCN[b.dataset.scn];
    state = { mtu: s.mtu, stack: [...s.stack] };
    render();
  }));
  render();
}
