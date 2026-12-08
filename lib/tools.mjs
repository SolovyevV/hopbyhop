// Tool pages. The markup lives here; the logic lives in static/assets/<slug>.js.
import { esc } from './layout.mjs';

const bitsMini = () => {
  const cells = Array.from({ length: 32 }, (_, i) => `<i class="${i < 22 ? 'n' : 'h'}"></i>`).join('');
  return `<span class="mini-bits" aria-hidden="true">${cells}</span>`;
};
const mtuMini = () =>
  `<span class="mini-mtu" aria-hidden="true"><i style="flex:8"></i><i style="flex:32"></i><i style="flex:24"></i><b style="flex:180"></b></span>`;
const bdpMini = () => `<span class="mini-bdp" aria-hidden="true"><b style="width:38%"></b></span>`;

export const TOOLS = [
  { slug: 'subnet', name: 'Subnet calculator', blurb: 'IPv4 and IPv6: network, range, masks, scope, reverse zone and splits.', mini: bitsMini },
  { slug: 'mtu', name: 'Tunnel MTU and MSS', blurb: 'Stack GRE, IPsec, VXLAN, WireGuard, PPPoE or MPLS and get the inner MTU and MSS to configure.', mini: mtuMini },
  { slug: 'bdp', name: 'Bandwidth-delay product', blurb: 'Why one TCP flow can’t fill a long fat pipe: window, latency and loss limits side by side.', mini: bdpMini },
];

const head = (title, intro) => `
<section class="band head">
  <div class="wrap">
    <p class="crumb"><a href="/tools/">Tools</a></p>
    <h1>${title}</h1>
    <p class="intro">${intro}</p>
  </div>
</section>`;

const presets = (list, attr = 'data-v') =>
  list.map(([v, label]) => `<button class="preset" type="button" ${attr}="${esc(v)}">${esc(label ?? v)}</button>`).join('');

const subnet = () => `${head('Subnet calculator', 'IPv4 and IPv6. Type an address with a prefix length or a netmask and everything below updates as you type.')}
<section class="band">
  <div class="wrap tool">
    <div class="panel ctrl">
      <div class="field">
        <label for="addr">Address and prefix</label>
        <input id="addr" value="10.20.30.40/22" autocomplete="off" spellcheck="false" autocapitalize="off">
        <p class="hint">Also takes <code>192.0.2.10 255.255.255.0</code> or <code>2001:db8::1/64</code>.</p>
      </div>
      <div class="field">
        <span class="lbl">Examples</span>
        <div class="presets">${presets([['10.20.30.40/22'], ['192.168.1.130/26'], ['100.64.0.1/10'], ['198.51.100.7/31'], ['2001:db8:abcd:12::1/56'], ['fe80::1/64']])}</div>
      </div>
      <div class="field" id="split-wrap">
        <label for="split">Split into smaller prefixes</label>
        <select id="split"></select>
      </div>
    </div>
    <div class="res" id="result" aria-live="polite"></div>
  </div>
</section>
<section class="band alt">
  <div class="wrap prose cols">
    <div>
      <h2>How it’s worked out</h2>
      <p>The prefix length sets how many leading bits belong to the network. The calculator masks those off the address you typed, so <code>10.20.30.40/22</code> becomes the network <code>10.20.28.0</code>, and the last address of the block is the network with every host bit set.</p>
    </div>
    <div>
      <h2>Edge cases it follows</h2>
      <p>A <code>/31</code> has two usable addresses and no broadcast (RFC 3021). A <code>/32</code> is a host route. IPv6 has no broadcast, so every address in the prefix counts. The reverse zone is shown when the prefix falls on an octet (IPv4) or nibble (IPv6) boundary.</p>
    </div>
  </div>
</section>`;

const LAYERS = [
  ['pppoe', 'PPPoE'], ['mpls', 'MPLS label'], ['gre4', 'GRE over IPv4'], ['gre4k', 'GRE over IPv4 with key'], ['gre6', 'GRE over IPv6'],
  ['ipip', 'IP-in-IP or 6in4'], ['vx4', 'VXLAN over IPv4'], ['vx6', 'VXLAN over IPv6'], ['gnv4', 'Geneve over IPv4, no options'],
  ['wg4', 'WireGuard over IPv4'], ['wg6', 'WireGuard over IPv6'], ['natt', 'NAT-T (UDP 4500)'],
  ['espgt', 'IPsec ESP tunnel, AES-GCM'], ['espgx', 'IPsec ESP transport, AES-GCM'],
  ['espct', 'IPsec ESP tunnel, AES-CBC + SHA-1'], ['espcx', 'IPsec ESP transport, AES-CBC + SHA-1'],
];

const mtu = () => `${head('Tunnel MTU and MSS', 'Start from the link MTU, stack the encapsulations the packet travels through, and read off the inner MTU and the TCP MSS to clamp.')}
<section class="band">
  <div class="wrap tool">
    <div class="panel ctrl">
      <div class="field">
        <label for="mtu">Link MTU in bytes</label>
        <input id="mtu" type="number" inputmode="numeric" min="68" max="65535" value="1500">
        <div class="presets">${presets([['1500', '1500 Ethernet'], ['9000', '9000 jumbo'], ['9216', '9216']], 'data-mtu')}</div>
      </div>
      <div class="field">
        <span class="lbl" id="layers-l">Encapsulations, outermost first</span>
        <ol class="layers" id="layers" aria-labelledby="layers-l"></ol>
        <div class="addrow">
          <label class="sr" for="add">Layer to add</label>
          <select id="add">${LAYERS.map(([v, n]) => `<option value="${v}">${esc(n)}</option>`).join('')}</select>
          <button class="btn" id="addbtn" type="button">Add</button>
        </div>
      </div>
      <div class="field">
        <span class="lbl">Scenarios</span>
        <div class="presets">${presets([
          ['dsl', 'GRE over IPsec on DSL'], ['vxlan', 'VXLAN on a 1500 underlay'], ['wg', 'WireGuard over PPPoE'],
          ['l3vpn', 'MPLS L3VPN, two labels'], ['natt', 'IPsec tunnel behind NAT'],
        ], 'data-scn')}</div>
      </div>
    </div>
    <div class="res" id="result" aria-live="polite"></div>
  </div>
  <div class="sumbar" id="sumbar" aria-hidden="true"></div>
</section>
<section class="band alt">
  <div class="wrap prose cols">
    <div>
      <h2>How it’s worked out</h2>
      <p>Each layer takes its header bytes out of whatever the layer outside it can carry. ESP is the odd one: the payload plus a 2-byte trailer is padded to the cipher’s block size (4 bytes for AES-GCM, 16 for AES-CBC), so the calculator finds the largest inner packet that still fits after padding.</p>
      <p>TCP MSS is the inner MTU minus 40 bytes for IPv4 (20 IP + 20 TCP) or 60 for IPv6.</p>
    </div>
    <div>
      <h2>What the numbers don’t cover</h2>
      <p>VXLAN and Geneve carry the inner Ethernet header, so their 50 bytes include 14 that never show up in an IP MTU. GRE keys, sequence numbers, IPv6 extension headers and Geneve options add more. When in doubt, round down to a multiple of 8 and test with a don’t-fragment ping, as in <a href="/articles/mtu-mss-pmtud-black-hole/">the article on PMTUD black holes</a>.</p>
    </div>
  </div>
</section>`;

const bdp = () => `${head('Bandwidth-delay product', 'How much data has to be in flight to fill a link, and what actually caps a single TCP flow: the link, the window or packet loss.')}
<section class="band">
  <div class="wrap tool">
    <div class="panel ctrl">
      <div class="field">
        <label for="bw">Link bandwidth</label>
        <div class="pair"><input id="bw" type="number" inputmode="decimal" min="0" step="any" value="1000"><label class="sr" for="bwu">Bandwidth unit</label><select id="bwu"><option value="1e6">Mbit/s</option><option value="1e9">Gbit/s</option></select></div>
      </div>
      <div class="field">
        <label for="rtt">Round-trip time, ms</label>
        <input id="rtt" type="number" inputmode="decimal" min="0" step="any" value="80">
      </div>
      <div class="field">
        <label for="win">TCP window</label>
        <div class="pair"><input id="win" type="number" inputmode="decimal" min="0" step="any" value="64"><label class="sr" for="winu">Window unit</label><select id="winu"><option value="1024">KiB</option><option value="1048576">MiB</option></select></div>
      </div>
      <div class="field two">
        <div><label for="loss">Packet loss, %</label><input id="loss" type="number" inputmode="decimal" min="0" max="100" step="any" value="0"></div>
        <div><label for="mss">MSS, bytes</label><input id="mss" type="number" inputmode="numeric" min="100" step="1" value="1460"></div>
      </div>
      <div class="field">
        <span class="lbl">Scenarios</span>
        <div class="presets">${presets([
          ['atl64', 'Transatlantic 1G, 64 KiB'], ['atl16', 'Same link, 16 MiB window'], ['metro', 'Metro 10G, 5 ms'],
          ['geo', 'GEO satellite, 0.1% loss'], ['wifi', 'Wi-Fi with 1% loss'],
        ], 'data-scn')}</div>
      </div>
    </div>
    <div class="res" id="result" aria-live="polite"></div>
  </div>
  <div class="sumbar" id="sumbar" aria-hidden="true"></div>
</section>
<section class="band alt">
  <div class="wrap prose cols">
    <div>
      <h2>How it’s worked out</h2>
      <p>Bandwidth-delay product = bandwidth × RTT ÷ 8, in bytes. A sender can only have one window of unacknowledged data in flight per round trip, so one flow tops out at window ÷ RTT.</p>
      <p>The loss limit uses the Mathis formula, MSS ÷ RTT × 1.22 ÷ √loss. It models Reno-style congestion control; CUBIC does somewhat better and BBR largely ignores random loss.</p>
    </div>
    <div>
      <h2>What to do with it</h2>
      <p>If the window is the limit, raise the socket buffers on both ends (on Linux, the third value of <code>net.ipv4.tcp_rmem</code> and <code>tcp_wmem</code>) or run parallel streams. If loss is the limit, no buffer will help: find the loss, or try a congestion control that tolerates it.</p>
    </div>
  </div>
</section>`;

export const toolBody = { subnet, mtu, bdp };
