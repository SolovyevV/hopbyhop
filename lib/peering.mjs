// Peering: exchanging reading with other networks. Weekly picks of technical writing from
// other sites, each with what it covers and our take (content/peering/*.md), plus the
// essentials worth keeping (content/peering/essentials.json).
import { esc, plural } from './layout.mjs';

export const LEVELS = { intro: 'Intro', intermediate: 'Intermediate', deep: 'Deep dive' };
const level = (l) => (l ? `<span class="lvl lvl-${esc(l)}">${esc(LEVELS[l] || l)}</span>` : '');
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };

function pickRow(p) {
  const meta = [esc(p.site || host(p.url)), p.author && esc(p.author), p.minutes && `${esc(p.minutes)} min read`].filter(Boolean).join(' · ');
  return `<li class="post pick" data-tags="${esc(p.tags.join(' '))}">
  <p class="when"><time datetime="${p.date}">${esc(p.dateShort)}</time><span class="wk">Week ${p.week}</span></p>
  <div>
    <h3><a href="${p.url}">${esc(p.title)}</a></h3>
    <p class="pm">${level(p.level)} ${meta}</p>
    <p>${esc(p.summary)}</p>
  </div>
  <p class="rt"><a href="${esc(p.link)}" rel="noopener">Original ↗</a></p>
</li>`;
}

export function peeringStrip(ctx) {
  const { picks } = ctx;
  if (!picks.length) return '';
  return `<section class="band peering-band">
  <div class="wrap">
    <div class="sec-head"><h2>Peering</h2><a href="/peering/">All ${plural(picks.length, 'pick')}</a></div>
    <p class="wire-sub">The best technical writing from other networks: five picks a week, with what each covers and our take.</p>
    <ol class="posts">${picks.slice(0, 3).map(pickRow).join('')}</ol>
  </div>
</section>`;
}

export function peeringPage(ctx) {
  const { picks, essentials } = ctx;
  const total = essentials.sections.reduce((n, s) => n + s.links.length, 0);
  return `<section class="band head">
  <div class="wrap">
    <h1>Peering</h1>
    <p class="intro">In BGP, peering is exchanging routes with other networks. Here it's exchanging reading: five picks a week of the best technical writing from other sites, packet walks, deep dives and post-mortems, each with what it covers and our take. Below them, the essentials worth keeping. <a href="/peering/feed.xml">RSS feed</a>.</p>
    <div class="filter on-aqua">
      <label for="rq">Filter</label>
      <input id="rq" type="search" placeholder="bgp, evpn, lab…" autocomplete="off" spellcheck="false">
      <span id="rq-count" aria-live="polite">${plural(picks.length + total, 'link')}</span>
    </div>
  </div>
</section>
${picks.length ? `<section class="band">
  <div class="wrap">
    <div class="sec-head"><h2>Latest picks</h2></div>
    <ol class="posts picks">${picks.map(pickRow).join('')}</ol>
  </div>
</section>` : ''}
<section class="band ${picks.length ? 'alt' : ''}">
  <div class="wrap reading">
    <div class="sec-head"><h2>The essentials</h2></div>
    <p class="wire-sub">${esc(essentials.intro)}</p>
    ${essentials.sections.map((s) => `<section class="rsec" id="${esc(s.id)}">
      <div class="rsec-head"><h3>${esc(s.title)}</h3>${s.intro ? `<p>${esc(s.intro)}</p>` : ''}</div>
      <ul class="rcards">${s.links.map((l) => `<li class="rcard"><a href="${esc(l.url)}" rel="noopener"><b>${esc(l.title)}</b><span class="rhost">${esc(host(l.url))}</span><span class="rdesc">${esc(l.desc)}</span></a></li>`).join('')}</ul>
    </section>`).join('')}
    <p id="rq-none" class="muted" hidden>Nothing matches that filter.</p>
    <p class="reply">Read something that belongs here? Write to <a href="mailto:${esc(ctx.cfg.email)}">${esc(ctx.cfg.email)}</a>.</p>
  </div>
</section>`;
}

export function pickPage(ctx, p, newer, older) {
  const toc = p.toc.length > 1 ? `<nav class="toc" aria-label="On this page"><p>On this page</p><ol>${p.toc.map((h) => `<li><a href="#${h.id}">${h.text}</a></li>`).join('')}</ol></nav>` : '<div></div>';
  return `<article>
<header class="band head art-head">
  <div class="wrap">
    <p class="crumb"><a href="/peering/">Peering</a></p>
    <h1>${esc(p.title)}</h1>
    ${p.summary ? `<p class="intro">${esc(p.summary)}</p>` : ''}
    <p class="orig"><a class="btn" href="${esc(p.link)}" rel="noopener">Read it on ${esc(p.site || host(p.link))} ↗</a></p>
    <dl class="facts">
      ${p.author ? `<div><dt>By</dt><dd>${esc(p.author)}</dd></div>` : ''}
      ${p.publishedLong ? `<div><dt>Published</dt><dd>${esc(p.publishedLong)}</dd></div>` : ''}
      ${p.minutes ? `<div><dt>Reading time</dt><dd>${esc(p.minutes)} min</dd></div>` : ''}
      ${p.level ? `<div><dt>Level</dt><dd>${esc(LEVELS[p.level] || p.level)}</dd></div>` : ''}
      <div><dt>Picked</dt><dd>Week ${p.week}, ${p.weekYear}</dd></div>
    </dl>
  </div>
</header>
<div class="band">
  <div class="wrap art">
    ${toc}
    <div class="prose">
      ${p.html}
      <p class="reply">Peering points to other people’s work: the article and everything in it belong to its author, so read the original. The take is ours. Disagree, or know a better piece on this? Write to <a href="mailto:${esc(ctx.cfg.email)}">${esc(ctx.cfg.email)}</a>.</p>
    </div>
  </div>
</div>
<nav class="band alt pn" aria-label="More picks">
  <div class="wrap pn-grid">
    ${older ? `<a class="pn-a" href="${older.url}"><span>Previous pick</span><b>${esc(older.title)}</b></a>` : '<span></span>'}
    ${newer ? `<a class="pn-a next" href="${newer.url}"><span>Next pick</span><b>${esc(newer.title)}</b></a>` : `<a class="pn-a next" href="/peering/"><span>Back to</span><b>Peering</b></a>`}
  </div>
</nav>
</article>`;
}
