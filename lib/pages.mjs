// Page bodies. Each function returns the HTML that goes inside <main>.
import { esc, plural, wordmark } from './layout.mjs';
import { TOOLS } from './tools.mjs';
import { wireStrip } from './wire.mjs';

const tagList = (tags, linked = true) => tags.length
  ? `<ul class="tags">${tags.map((t) => linked
    ? `<li><a class="tag" href="/articles/#tag-${esc(t)}">${esc(t)}</a></li>`
    : `<li><span class="tag">${esc(t)}</span></li>`).join('')}</ul>`
  : '';

const postRow = (a) => `<li class="post" data-tags="${esc(a.tags.join(' '))}">
  <p class="when"><time datetime="${a.date}">${esc(a.dateShort)}</time><span class="wk">Week ${a.week}</span></p>
  <div>
    <h3><a href="${a.url}">${esc(a.title)}</a></h3>
    <p>${esc(a.summary)}</p>
    ${tagList(a.tags)}
  </div>
  <p class="rt">${a.mins} min read</p>
</li>`;

const noteCard = (n, headingLevel = 3) => `<article class="note" id="${esc(n.slug)}">
  <p class="when"><time datetime="${n.date}">${esc(n.dateLong)}</time></p>
  <h${headingLevel}><a href="/notes/#${esc(n.slug)}">${esc(n.title)}</a></h${headingLevel}>
  <div class="prose small">${n.html}</div>
</article>`;

const noteTeaser = (n) => {
  const first = (n.html.match(/<p>[\s\S]*?<\/p>/) || [''])[0];
  return `<article class="note teaser">
  <p class="when"><time datetime="${n.date}">${esc(n.dateLong)}</time></p>
  <h3><a href="/notes/#${esc(n.slug)}">${esc(n.title)}</a></h3>
  <div class="prose small">${first}</div>
</article>`;
};

const pageHead = (title, intro, extra = '') => `
<section class="band head">
  <div class="wrap">
    <h1>${title}</h1>
    ${intro ? `<p class="intro">${intro}</p>` : ''}
    ${extra}
  </div>
</section>`;

export function home(ctx) {
  const { cfg, articles, notes, sheets } = ctx;
  const a = articles[0];
  const sameWeek = a && a.weekKey === ctx.todayWeekKey;
  const hops = [
    { href: '/articles/', name: 'Articles', detail: plural(articles.length, 'deep dive'), icon: 'router' },
    { href: '/wire/', name: 'On the wire', detail: `${ctx.wire.weekCount} this week`, icon: 'router' },
    { href: '/notes/', name: 'Field notes', detail: plural(notes.length, 'short note'), icon: 'router' },
    { href: '/tools/', name: 'Tools', detail: plural(TOOLS.length, 'calculator'), icon: 'router' },
    { href: '/cheatsheets/', name: 'Cheat sheets', detail: plural(sheets.length, 'sheet'), icon: 'router' },
    { href: '/about/', name: 'About', detail: 'show version', icon: 'host' },
  ];
  const route = `<nav class="route" aria-label="Sections of the site" style="--hops: ${hops.length + 1}">
    <span class="wire" aria-hidden="true"><span class="pkt"></span></span>
    <ol>
      <li class="hop"><span class="in"><span class="node"><svg aria-hidden="true"><use href="#i-laptop"/></svg></span><span class="hl"><b>You</b><span>hop 0</span></span></span></li>
      ${hops.map((h, i) => `<li class="hop"><a href="${h.href}"><span class="node"><svg aria-hidden="true"><use href="#i-${h.icon}"/></svg><i class="n" aria-hidden="true">${i + 1}</i></span><span class="hl"><b>${h.name}</b><span>${h.detail}</span></span></a></li>`).join('')}
    </ol>
  </nav>`;

  return `
<section class="hero band">
  <div class="wrap">
    <div class="hero-grid">
      <div>
        <h1>${wordmark(cfg)}</h1>
        ${cfg.tagline ? `<p class="tagline">${esc(cfg.tagline)}</p>` : ''}
        <p class="lead">${esc(cfg.description)}</p>
        <p class="cadence">A new article every ${esc(cfg.publishDay)}. Field notes, tools and cheat sheets in between.</p>
      </div>
      ${a ? `<article class="week">
        <p class="week-top"><span>${sameWeek ? 'This week' : 'Latest article'}</span><span>${esc(a.dateLong)}</span></p>
        <h2><a href="${a.url}">${esc(a.title)}</a></h2>
        <p>${esc(a.summary)}</p>
        <p class="week-foot"><a class="btn" href="${a.url}">Read the article</a><span>${a.mins} min read</span></p>
      </article>` : ''}
    </div>
    ${route}
  </div>
</section>

<section class="band">
  <div class="wrap">
    <div class="sec-head"><h2>Recent articles</h2><a href="/articles/">All ${plural(articles.length, 'article')}</a></div>
    <ol class="posts">${articles.slice(0, 5).map(postRow).join('')}</ol>
  </div>
</section>

${wireStrip(ctx)}

<section class="band alt">
  <div class="wrap split">
    <div>
      <div class="sec-head"><h2>Tools</h2><a href="/tools/">All tools</a></div>
      <div class="tool-list">${TOOLS.map((t) => `<a class="tool-row" href="/tools/${t.slug}/"><span class="mini">${t.mini()}</span><span><b>${t.name}</b><span>${t.blurb}</span></span></a>`).join('')}</div>
    </div>
    <div>
      <div class="sec-head"><h2>Field notes</h2><a href="/notes/">All notes</a></div>
      ${notes.slice(0, 3).map(noteTeaser).join('')}
    </div>
  </div>
</section>

<section class="band sm">
  <div class="wrap">
    <div class="sec-head"><h2>Cheat sheets</h2><a href="/cheatsheets/">All sheets</a></div>
    <div class="sheets">${sheets.map((s) => `<a class="sheet" href="${s.url}"><b>${esc(s.title)}</b><span>${esc(s.summary)}</span></a>`).join('')}</div>
  </div>
</section>

${subscribe(ctx)}`;
}

export function subscribe(ctx) {
  const feed = `${ctx.cfg.url.replace(/\/$/, '')}/feed.xml`;
  return `<section class="band subscribe">
  <div class="wrap sub-grid">
    <div>
      <h2>Follow along</h2>
      <p>A new article lands every ${esc(ctx.cfg.publishDay)}. Add the feed to any RSS reader, such as NetNewsWire, Feedly or Miniflux.</p>
    </div>
    <div class="copyrow">
      <label class="sr" for="feed">Feed address</label>
      <input id="feed" readonly value="${esc(feed)}">
      <button class="btn" type="button" data-copy="${esc(feed)}">Copy</button>
      <a class="btn ghost" href="/feed.xml"><svg aria-hidden="true" width="18" height="18"><use href="#i-rss"/></svg>Open</a>
    </div>
  </div>
</section>`;
}

export function articleList(ctx) {
  const { articles } = ctx;
  const tags = [...new Set(articles.flatMap((a) => a.tags))].sort();
  const years = [...new Set(articles.map((a) => a.date.slice(0, 4)))];
  const chips = `<div class="chips" role="group" aria-label="Filter by tag">
    <button class="chip" type="button" data-filter="" aria-pressed="true">All</button>
    ${tags.map((t) => `<button class="chip" type="button" data-filter="${esc(t)}" aria-pressed="false">${esc(t)}</button>`).join('')}
  </div>`;
  return `${pageHead('Articles', `One deep dive every ${esc(ctx.cfg.publishDay)}: protocols, troubleshooting and the tools behind them. <span id="count">${plural(articles.length, 'article')}</span> so far.`, chips)}
<section class="band">
  <div class="wrap">
    ${years.map((y) => `<div class="year" data-year="${y}"><h2 class="yr">${y}</h2><ol class="posts">${articles.filter((a) => a.date.startsWith(y)).map(postRow).join('')}</ol></div>`).join('')}
  </div>
</section>
${subscribe(ctx)}`;
}

export function article(ctx, a, newer, older) {
  const toc = a.toc.length > 1 ? `<nav class="toc" aria-label="On this page"><p>On this page</p><ol>${a.toc.map((h) => `<li><a href="#${h.id}">${h.text}</a></li>`).join('')}</ol></nav>` : '<div></div>';
  return `<article>
<header class="band head art-head">
  <div class="wrap">
    <p class="crumb"><a href="/articles/">Articles</a></p>
    <h1>${esc(a.title)}</h1>
    <p class="intro">${esc(a.summary)}</p>
    <dl class="facts">
      <div><dt>Published</dt><dd><time datetime="${a.date}">${esc(a.dateLong)}</time></dd></div>
      <div><dt>Week</dt><dd>${a.week}, ${a.weekYear}</dd></div>
      <div><dt>Reading time</dt><dd>${a.mins} min</dd></div>
      ${a.tags.length ? `<div><dt>Tags</dt><dd>${a.tags.map((t) => `<a href="/articles/#tag-${esc(t)}">${esc(t)}</a>`).join(', ')}</dd></div>` : ''}
    </dl>
  </div>
</header>
<div class="band">
  <div class="wrap art">
    ${toc}
    <div class="prose">
      ${a.html}
      <p class="reply">Spotted a mistake, or solved this one differently? Write to <a href="mailto:${esc(ctx.cfg.email)}">${esc(ctx.cfg.email)}</a>.</p>
    </div>
  </div>
</div>
<nav class="band alt pn" aria-label="More articles">
  <div class="wrap pn-grid">
    ${older ? `<a class="pn-a" href="${older.url}"><span>Previous article</span><b>${esc(older.title)}</b></a>` : '<span></span>'}
    ${newer ? `<a class="pn-a next" href="${newer.url}"><span>Next article</span><b>${esc(newer.title)}</b></a>` : `<p class="pn-a next"><span>Next article</span><b>Due ${esc(ctx.nextDueLong)}</b></p>`}
  </div>
</nav>
</article>`;
}

export function notesPage(ctx) {
  return `${pageHead('Field notes', 'Short things worth keeping: a command, a filter, a gotcha. Smaller than an article, written when they come up.')}
<section class="band">
  <div class="wrap notes">${ctx.notes.map((n) => noteCard(n, 2)).join('')}</div>
</section>`;
}

export function toolsIndex() {
  return `${pageHead('Tools', 'Calculators for the sums that come up mid-change-window. They run in your browser and send nothing anywhere.')}
<section class="band">
  <div class="wrap tool-cards">${TOOLS.map((t) => `<a class="tool-card" href="/tools/${t.slug}/"><span class="mini big-mini">${t.mini()}</span><b>${t.name}</b><span>${t.blurb}</span><span class="go">Open the ${t.name.toLowerCase()}</span></a>`).join('')}</div>
</section>`;
}

export function sheetList(ctx) {
  return `${pageHead('Cheat sheets', 'Reference tables to keep open in a tab. Each one has a filter, so you can type “bgp” and see only the rows that matter.')}
<section class="band">
  <div class="wrap"><ol class="posts sheet-list">${ctx.sheets.map((s) => `<li class="post"><p class="when"><span class="wk">${plural(s.rows, 'row')}</span></p><div><h3><a href="${s.url}">${esc(s.title)}</a></h3><p>${esc(s.summary)}</p></div><p class="rt">Updated ${esc(s.dateShort)}</p></li>`).join('')}</ol></div>
</section>`;
}

export function sheet(ctx, s) {
  return `${pageHead(esc(s.title), esc(s.summary), '<p class="crumb after"><a href="/cheatsheets/">All cheat sheets</a></p>')}
<section class="band">
  <div class="wrap">
    <div class="filter">
      <label for="filter">Filter rows</label>
      <input id="filter" type="search" placeholder="bgp, ospf, mac…" autocomplete="off" spellcheck="false">
      <span id="filter-count" class="muted" aria-live="polite"></span>
    </div>
    <div class="prose wide">${s.html}</div>
  </div>
</section>`;
}

export function readingPage(ctx) {
  const { reading } = ctx;
  const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
  const total = reading.sections.reduce((n, s) => n + s.links.length, 0);
  return `${pageHead('Reading list', esc(reading.intro), `<div class="filter on-aqua">
    <label for="rq">Filter</label>
    <input id="rq" type="search" placeholder="bgp, evpn, lab…" autocomplete="off" spellcheck="false">
    <span id="rq-count" aria-live="polite">${plural(total, 'link')}</span>
  </div>`)}
<section class="band">
  <div class="wrap reading">
    ${reading.sections.map((s) => `<section class="rsec" id="${esc(s.id)}">
      <div class="rsec-head"><h2>${esc(s.title)}</h2>${s.intro ? `<p>${esc(s.intro)}</p>` : ''}</div>
      <ul class="rcards">${s.links.map((l) => `<li class="rcard"><a href="${esc(l.url)}" rel="noopener"><b>${esc(l.title)}</b><span class="rhost">${esc(host(l.url))}</span><span class="rdesc">${esc(l.desc)}</span></a></li>`).join('')}</ul>
    </section>`).join('')}
    <p id="rq-none" class="muted" hidden>Nothing matches that filter.</p>
    <p class="reply">Know a guide that belongs here? Write to <a href="mailto:${esc(ctx.cfg.email)}">${esc(ctx.cfg.email)}</a>.</p>
  </div>
</section>`;
}

export function about(ctx, page) {
  const { cfg, articles, notes, sheets } = ctx;
  const host = cfg.title.toLowerCase().replace(/[^a-z0-9]/g, '');
  const version = `<figure class="code"><figcaption><span>console</span></figcaption><pre><code><span class="pr">${host}#</span><span class="cmd">show version</span>
<span class="out">${esc(cfg.title)} Software, Version ${ctx.today.replaceAll('-', '.')}</span>
<span class="out">Compiled ${esc(ctx.compiled)} by build.mjs</span>
<span class="out"></span>
<span class="out">${host} uptime is ${esc(ctx.uptime)}</span>
<span class="out">${plural(articles.length, 'article')}, ${plural(notes.length, 'field note')}</span>
<span class="out">${plural(TOOLS.length, 'tool')}, ${plural(sheets.length, 'cheat sheet')}</span>
<span class="out">Next article due ${esc(ctx.nextDueLong)}</span>
<span class="out"></span>
<span class="out">Configuration register is 0x2102</span></code></pre></figure>`;
  return `${pageHead(esc(page.title), esc(page.summary))}
<section class="band">
  <div class="wrap about">
    <div class="prose">${page.html}
      <h2 id="contact">Contact</h2>
      <p>Email <a href="mailto:${esc(cfg.email)}">${esc(cfg.email)}</a>. Corrections, questions and “that’s not how it works on our gear” are all welcome.</p>
    </div>
    <aside>${version}</aside>
  </div>
</section>`;
}

export function notFound() {
  return `${pageHead('Page not found', '')}
<section class="band">
  <div class="wrap nf">
    <figure class="code"><figcaption><span>console</span></figcaption><pre><code><span class="pr">hop#</span><span class="cmd">show page <span id="badpath">/no-such-page</span></span>
<span class="out" id="caret">              ^</span>
<span class="out">% Invalid input detected at '^' marker.</span></code></pre></figure>
    <p>Nothing lives at that address. Try the <a href="/articles/">articles</a>, the <a href="/tools/">tools</a>, or start again from the <a href="/">home page</a>.</p>
  </div>
</section>`;
}
