// On the wire: the news page, the home-page strip and the weekly roundups.
// Items come from data/wire.json (scripts/wire.mjs), with your pins, hides and
// additions from content/wire/curation.json applied in build.mjs.
import { esc, plural } from './layout.mjs';

const RECENT_DAYS = 14; // days shown before "Show older days"

export const KINDS = [
  ['exploited', 'Exploited', 'Known to be exploited: CISA’s catalogue of vulnerabilities attackers are using'],
  ['security', 'Security', 'Vendor security advisories and security news about network gear'],
  ['outage', 'Outage', 'Outages, route leaks and incident write-ups'],
  ['release', 'Release', 'New versions of network operating systems and tools'],
  ['standards', 'Standards', 'New RFCs and IETF news'],
  ['industry', 'Industry', 'Posts from network operators, vendors and the trade press'],
];
const KIND = Object.fromEntries(KINDS.map(([k, l]) => [k, l]));
export const kindLabel = (k) => KIND[k] || k;

const time = (iso) => (iso.slice(11, 16) === '00:00' ? '' : `${iso.slice(11, 16)} UTC`);

function item(x, { compact = false } = {}) {
  const meta = [esc(x.sourceName), ...x.vendors.filter((v) => !x.sourceName.includes(v.split(' ')[0])).map(esc)];
  if (compact) meta.push(esc(x.dateShort));
  else if (time(x.date)) meta.push(time(x.date));
  return `<li class="wi" data-kind="${esc(x.kind)}">
  <span class="lbl k-${esc(x.kind)}">${esc(kindLabel(x.kind))}</span>
  <div>
    <h3><a href="${esc(x.url)}" rel="noopener">${esc(x.title)}</a></h3>
    <p class="wm">${meta.join(' · ')}</p>
    ${x.pinned ? `<p class="pin-note"><b>Pinned</b>${x.note ? ` ${esc(x.note)}` : ''}</p>` : ''}
    ${!compact && x.summary ? `<p class="ws">${esc(x.summary)}</p>` : ''}
    ${!compact && x.ai ? `<p class="ws ai"><span>AI summary</span> ${esc(x.ai)}</p>` : ''}
  </div>
</li>`;
}

function roundupCard(r, latest = true) {
  return `<article class="week roundup">
    <p class="week-top"><span>${latest ? 'This week on the wire' : 'Latest roundup'}</span><span>${esc(r.dateLong)}</span></p>
    <h2><a href="${r.url}">${esc(r.title)}</a></h2>
    ${r.summary ? `<p>${esc(r.summary)}</p>` : ''}
    <p class="week-foot"><a class="btn" href="${r.url}">Read the roundup</a></p>
  </article>`;
}

export function wireStrip(ctx) {
  const { wire } = ctx;
  if (!wire.items.length) return '';
  // Pins first, then the newest items, one per source so a busy feed can't fill the strip.
  const seen = new Set();
  const top = [...wire.pinned, ...wire.items.filter((x) => !x.pinned && !seen.has(x.source) && seen.add(x.source))].slice(0, 5);
  return `<section class="band wire-band">
  <div class="wrap">
    <div class="sec-head"><h2>On the wire</h2><a href="/wire/">All the news</a></div>
    <p class="wire-sub">Network news from ${plural(wire.sources.length, 'source')}, collected every 6 hours. Last updated ${esc(wire.updatedLong)}.</p>
    <ol class="wl compact">${top.map((x) => item(x, { compact: true })).join('')}</ol>
  </div>
</section>`;
}

export function wirePage(ctx) {
  const { wire } = ctx;
  const counts = Object.fromEntries(KINDS.map(([k]) => [k, wire.items.filter((x) => x.kind === k).length]));
  const days = [];
  for (const x of wire.items) {
    if (!days.length || days[days.length - 1].day !== x.date.slice(0, 10)) days.push({ day: x.date.slice(0, 10), long: x.dayLong, items: [] });
    days[days.length - 1].items.push(x);
  }
  const latest = wire.roundups[0];
  const chips = `<div class="chips" role="group" aria-label="Show only">
    <button class="chip" type="button" data-kind="" aria-pressed="true">All</button>
    ${KINDS.filter(([k]) => counts[k]).map(([k, l, d]) => `<button class="chip" type="button" data-kind="${k}" aria-pressed="false" title="${esc(d)}">${l} <span class="cn">${counts[k]}</span></button>`).join('')}
  </div>
  <div class="filter on-aqua">
    <label for="wq">Filter</label>
    <input id="wq" type="search" placeholder="cisco, bgp, cve…" autocomplete="off" spellcheck="false">
    <span id="wq-count" aria-live="polite">${plural(wire.items.length, 'item')}</span>
  </div>`;

  return `<section class="band head">
  <div class="wrap">
    <h1>On the wire</h1>
    <p class="intro">Network news, collected automatically every 6 hours from ${plural(wire.sources.length, 'source')}: security advisories, exploited vulnerabilities, releases, new RFCs and the best of the network blogs. Each headline links to the original. Last updated ${esc(wire.updatedLong)}. <a href="/wire/feed.xml">RSS feed</a>.</p>
    ${chips}
  </div>
</section>
${latest || wire.pinned.length ? `<section class="band wire-top">
  <div class="wrap ${latest && wire.pinned.length ? 'split' : ''}">
    ${latest ? roundupCard(latest, latest.weekKey === ctx.todayWeekKey) : ''}
    ${wire.pinned.length ? `<div><h2 class="yr">Pinned</h2><ol class="wl">${wire.pinned.map((x) => item(x)).join('')}</ol></div>` : ''}
  </div>
</section>` : ''}
<section class="band">
  <div class="wrap wire-days">
    ${days.length ? days.map((d, i) => `<section class="wday" data-day="${d.day}"${i >= RECENT_DAYS ? ' data-old hidden' : ''}><h2 class="yr">${esc(d.long)}</h2><ol class="wl">${d.items.map((x) => item(x)).join('')}</ol></section>`).join('') : '<p>Nothing on the wire yet: the first collection runs within 6 hours.</p>'}
    <p id="wq-none" class="muted" hidden>Nothing matches that filter.</p>
    ${days.length > RECENT_DAYS ? `<p class="more"><button class="btn ghost" type="button" id="wire-more">Show ${days.length - RECENT_DAYS} older days</button></p>` : ''}
  </div>
</section>
<section class="band alt">
  <div class="wrap wire-meta">
    <div>
      <h2>Where this comes from</h2>
      <p>${plural(wire.sources.length, 'source')}, read every 6 hours. Headlines and summaries are the publishers’ own, shortened, and link back to them. Items stay for 45 days. Security advisories come straight from the vendors; “Exploited” items are network-vendor entries from <a href="https://www.cisa.gov/known-exploited-vulnerabilities-catalog" rel="noopener">CISA’s Known Exploited Vulnerabilities catalogue</a>.</p>
      ${wire.roundups.length ? `<h3>Weekly roundups</h3><ul class="rlist">${wire.roundups.map((r) => `<li><a href="${r.url}">${esc(r.title)}</a> <span class="muted">${esc(r.dateShort)}</span></li>`).join('')}</ul>` : ''}
    </div>
    <ul class="srcs">${wire.sources.map((s) => `<li><span class="lbl k-${esc(s.kind)}">${esc(kindLabel(s.kind))}</span><a href="${esc(s.site)}" rel="noopener">${esc(s.name)}</a><span class="muted">${s.ok === false ? 'not answering' : plural(s.count, 'item')}</span></li>`).join('')}</ul>
  </div>
</section>`;
}

export function roundupPage(ctx, r, newer, older) {
  return `<article>
<header class="band head art-head">
  <div class="wrap">
    <p class="crumb"><a href="/wire/">On the wire</a></p>
    <h1>${esc(r.title)}</h1>
    ${r.summary ? `<p class="intro">${esc(r.summary)}</p>` : ''}
    <dl class="facts"><div><dt>Week of</dt><dd><time datetime="${r.date}">${esc(r.dateLong)}</time></dd></div><div><dt>Week</dt><dd>${r.week}, ${r.weekYear}</dd></div></dl>
  </div>
</header>
<div class="band">
  <div class="wrap"><div class="prose">${r.html}</div></div>
</div>
<nav class="band alt pn" aria-label="More roundups">
  <div class="wrap pn-grid">
    ${older ? `<a class="pn-a" href="${older.url}"><span>Previous roundup</span><b>${esc(older.title)}</b></a>` : '<span></span>'}
    ${newer ? `<a class="pn-a next" href="${newer.url}"><span>Next roundup</span><b>${esc(newer.title)}</b></a>` : `<a class="pn-a next" href="/wire/"><span>Back to</span><b>On the wire</b></a>`}
  </div>
</nav>
</article>`;
}
