// Bandwidth-delay product: link, window and loss limits for a single TCP flow.
{
  const $ = (id) => document.getElementById(id);
  const KEY = 'hbh.bdp';
  const ids = ['bw', 'bwu', 'rtt', 'win', 'winu', 'loss', 'mss'];
  const SCN = {
    atl64: { bw: 1000, bwu: '1e6', rtt: 80, win: 64, winu: '1024', loss: 0, mss: 1460 },
    atl16: { bw: 1000, bwu: '1e6', rtt: 80, win: 16, winu: '1048576', loss: 0, mss: 1460 },
    metro: { bw: 10, bwu: '1e9', rtt: 5, win: 4, winu: '1048576', loss: 0, mss: 8960 },
    geo: { bw: 100, bwu: '1e6', rtt: 600, win: 4, winu: '1048576', loss: 0.1, mss: 1460 },
    wifi: { bw: 300, bwu: '1e6', rtt: 20, win: 4, winu: '1048576', loss: 1, mss: 1460 },
  };
  const out = $('result');
  const bar = $('sumbar');
  document.querySelector('.tool').classList.add('flip');

  const rate = (bps) => {
    if (!Number.isFinite(bps)) return 'no limit';
    if (bps >= 1e9) return `${(bps / 1e9).toFixed(bps >= 1e10 ? 1 : 2)} Gbit/s`;
    if (bps >= 1e6) return `${(bps / 1e6).toFixed(bps >= 1e8 ? 0 : 1)} Mbit/s`;
    if (bps >= 1e3) return `${(bps / 1e3).toFixed(0)} kbit/s`;
    return `${Math.round(bps)} bit/s`;
  };
  const bytes = (b) => {
    if (b >= 1073741824) return `${(b / 1073741824).toFixed(1)} GiB`;
    if (b >= 1048576) return `${(b / 1048576).toFixed(1)} MiB`;
    if (b >= 1024) return `${(b / 1024).toFixed(b >= 10240 ? 0 : 1)} KiB`;
    return `${Math.round(b)} B`;
  };
  const dur = (s) => {
    if (!Number.isFinite(s)) return '–';
    if (s < 1) return `${(s * 1000).toFixed(0)} ms`;
    if (s < 120) return `${s.toFixed(1)} s`;
    if (s < 7200) return `${(s / 60).toFixed(1)} min`;
    return `${(s / 3600).toFixed(1)} h`;
  };
  const read = () => Object.fromEntries(ids.map((id) => [id, $(id).value]));
  const write = (v) => ids.forEach((id) => { $(id).value = v[id]; });

  function render() {
    const v = read();
    try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* ignore */ }
    document.querySelectorAll('[data-scn]').forEach((b) => {
      const s = SCN[b.dataset.scn];
      b.setAttribute('aria-pressed', String(ids.every((id) => String(s[id]) === String(v[id]))));
    });
    const bps = +v.bw * +v.bwu;
    const rtt = +v.rtt / 1000;
    const win = +v.win * +v.winu;
    const loss = +v.loss / 100;
    const mss = +v.mss;
    if (!(bps > 0) || !(rtt > 0) || !(win > 0) || !(mss > 0) || loss < 0 || loss >= 1 || v.loss === '') {
      out.innerHTML = '<div class="err"><b>Need a few more numbers.</b> Bandwidth, round-trip time, window and MSS must be above zero, and loss between 0 and 100%.</div>';
      bar.textContent = '';
      return;
    }
    const bdp = (bps * rtt) / 8;
    const winLimit = (win * 8) / rtt;
    const lossLimit = loss > 0 ? ((mss * 8) / rtt) * (1.22 / Math.sqrt(loss)) : Infinity;
    const got = Math.min(bps, winLimit, lossLimit);
    const by = got === bps ? 'link' : got === winLimit ? 'window' : 'loss';
    const fill = Math.min(1, win / bdp);
    const verdict = {
      link: ['ok', 'Running at line rate: the window covers the pipe'],
      window: ['warn', 'Limited by the TCP window'],
      loss: ['warn', 'Limited by packet loss'],
    }[by];
    const finite = [bps, winLimit, lossLimit].filter(Number.isFinite);
    const top = Math.max(...finite);
    const barRow = (label, val, key) => `<div class="bar${by === key ? ' on' : ''} ${key}"><span>${label}</span><span class="track"><i style="width:${Number.isFinite(val) ? Math.max(0.6, (val / top) * 100) : 0}%"></i></span><span class="v">${rate(val)}</span></div>`;
    const need = Math.ceil((2 * bdp) / 1048576) * 1048576;
    const sys = `# let autotuning grow buffers to about 2 × BDP (${bytes(2 * bdp)})\nsysctl -w net.ipv4.tcp_rmem="4096 131072 ${need}"\nsysctl -w net.ipv4.tcp_wmem="4096 16384 ${need}"`;
    const gb = (8e9 / got);

    out.innerHTML = `
      <p class="res-label">One TCP flow gets about</p>
      <p class="big">${rate(got)}</p>
      <ul class="pills"><li class="pill ${verdict[0]}">${verdict[1]}</li><li class="pill">${((got / bps) * 100).toFixed(got / bps < 0.1 ? 1 : 0)}% of the link</li></ul>
      <div class="pipe" role="img" aria-label="The pipe holds ${bytes(bdp)}; the window keeps ${bytes(Math.min(win, bdp))} in flight"><b style="width:${(fill * 100).toFixed(2)}%"></b></div>
      <p class="pipe-l"><span>In flight per round trip: ${bytes(Math.min(win, bdp))}</span><span>The pipe holds ${bytes(bdp)}</span></p>
      <div class="bars">${barRow('Link rate', bps, 'link')}${barRow('Window limit', winLimit, 'window')}${barRow('Loss limit', lossLimit, 'loss')}</div>
      <dl class="kv">
        <div><dt>Bandwidth-delay product</dt><dd>${bytes(bdp)} (${Math.round(bdp).toLocaleString('en-US')} bytes)</dd><span></span></div>
        <div><dt>Window for line rate</dt><dd>at least ${bytes(bdp)}</dd><span></span></div>
        <div><dt>Segments in flight</dt><dd>${Math.ceil(bdp / mss).toLocaleString('en-US')} of ${mss} bytes</dd><span></span></div>
        <div><dt>Time to move 1 GB</dt><dd>${dur(gb)}</dd><span></span></div>
      </dl>
      ${by === 'window' ? `<h3>Linux buffers for this path</h3><figure class="code"><figcaption><span>shell</span><button class="copy" type="button" data-copy="${sys.replace(/"/g, '&quot;')}">Copy</button></figcaption><pre><code>${sys.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</code></pre></figure>` : ''}
      ${by === 'loss' ? '<p class="note-warn">Bigger buffers won’t help here. Find the loss first, or try BBR, which treats random loss far more gently than CUBIC or Reno.</p>' : ''}`;
    bar.innerHTML = `<span>${rate(got)}</span><span>BDP ${bytes(bdp)}</span>`;
  }

  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (s && ids.every((id) => id in s)) write(s);
  } catch { /* ignore */ }
  ids.forEach((id) => $(id).addEventListener('input', render));
  document.querySelectorAll('[data-scn]').forEach((b) => b.addEventListener('click', () => { write(SCN[b.dataset.scn]); render(); }));
  render();
}
