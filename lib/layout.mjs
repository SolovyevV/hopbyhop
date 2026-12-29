// Page shell: <head>, header with navigation, footer, and the SVG icon sprite.
// Every internal link is written root-absolute ("/articles/"); build.mjs rewrites
// them to relative paths for the --preview build.

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// The site name with its marked part (site.config.json "titleMark") wrapped for colour: ITNet<span class="mark">Lab</span>.
export const wordmark = (cfg) => {
  const t = cfg.title, m = cfg.titleMark;
  return m && t !== m && t.endsWith(m) ? `${esc(t.slice(0, -m.length))}<span class="mark">${esc(m)}</span>` : esc(t);
};
export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

const NAV = [
  ['/articles/', 'Articles', 'articles'],
  ['/wire/', 'Wire', 'wire'],
  ['/peering/', 'Peering', 'peering'],
  ['/notes/', 'Notes', 'notes'],
  ['/tools/', 'Tools', 'tools'],
  ['/cheatsheets/', 'Cheat sheets', 'cheatsheets'],
  ['/about/', 'About', 'about'],
];

// Icons drawn for this site: a router (the classic cylinder with four arrows),
// a laptop for "you", a server for the destination, the logo mark and an RSS glyph.
const SPRITE = `<svg class="sprite" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">
<symbol id="i-mark" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="var(--aqua-ink)"/><path d="M7 22 16 10l9 12" fill="none" stroke="var(--aqua)" stroke-width="2.6" stroke-linejoin="round"/><circle cx="7" cy="22" r="3.4" fill="var(--aqua)"/><circle cx="16" cy="10" r="3.4" fill="var(--aqua)"/><circle cx="25" cy="22" r="3.6" fill="#ffd23f"/></symbol>
<symbol id="i-router" viewBox="0 0 64 48"><ellipse cx="34" cy="41" rx="27" ry="5" fill="var(--r-shadow)"/><path d="M6 16v14a26 9 0 0 0 52 0V16z" fill="var(--r-body)"/><path d="M6 25v5a26 9 0 0 0 52 0v-5a26 9 0 0 1-52 0z" fill="var(--r-shade)"/><ellipse cx="32" cy="16" rx="26" ry="9" fill="var(--r-top)"/><g stroke="var(--r-arrow)" stroke-width="2.2" stroke-linecap="round"><path d="M36.2 14.5 41.4 12.7M27.8 17.5l-5.2 1.8M17.9 11.05l5.15 1.8M46.1 20.95l-5.1-1.8"/></g><g fill="var(--r-arrow)"><path d="M46.1 11.05 42.4 15.5 40.4 9.9zM17.9 20.95l5.7 1.15-2-5.6zM27.76 14.52l-5.7 1.17 2-5.66zM36.24 17.48l5.72-1.17-2 5.66z"/></g></symbol>
<symbol id="i-laptop" viewBox="0 0 64 48"><ellipse cx="33" cy="42" rx="28" ry="4" fill="var(--r-shadow)"/><rect x="13" y="6" width="38" height="27" rx="3" fill="var(--r-body)"/><rect x="16.5" y="9.5" width="31" height="20" rx="1.5" fill="var(--r-top)"/><path d="m21 15 4 3-4 3M27.5 22H34" fill="none" stroke="var(--r-arrow)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M5 35h54l-4 5.5H9z" fill="var(--r-body)"/></symbol>
<symbol id="i-host" viewBox="0 0 64 48"><ellipse cx="34" cy="44" rx="20" ry="3.5" fill="var(--r-shadow)"/><rect x="19" y="2" width="26" height="42" rx="3" fill="var(--r-body)"/><rect x="23" y="7" width="18" height="4" rx="1" fill="var(--r-top)"/><rect x="23" y="14" width="18" height="4" rx="1" fill="var(--r-top)"/><rect x="23" y="21" width="18" height="4" rx="1" fill="var(--r-top)"/><circle cx="27" cy="37" r="2.4" fill="#ffd23f"/><circle cx="34" cy="37" r="2.4" fill="var(--r-top)"/></symbol>
<symbol id="i-rss" viewBox="0 0 24 24"><circle cx="5" cy="19" r="2.2" fill="currentColor"/><path d="M4 11a9 9 0 0 1 9 9M4 4a16 16 0 0 1 16 16" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></symbol>
</svg>`;

export function layout(ctx, { path = '', title = '', description = '', body = '', active = '', scripts = [], type = 'website' }) {
  const { cfg } = ctx;
  const full = title ? `${title} – ${cfg.title}` : cfg.tagline ? `${cfg.title} – ${cfg.tagline.replace(/\.$/, '')}` : cfg.title;
  const desc = description || cfg.description;
  const canonical = `${cfg.url.replace(/\/$/, '')}/${path}`;
  const nav = NAV.map(([href, label, key]) =>
    `<a href="${href}"${key === active ? ' aria-current="page"' : ''}>${label}</a>`).join('');
  const links = Object.entries(cfg.links || {}).filter(([, u]) => u);
  const year = ctx.today.slice(0, 4);

  return `<!DOCTYPE html>
<html lang="${esc((cfg.locale || 'en').split('-')[0])}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(full)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${esc(canonical)}">
<meta property="og:type" content="${type}">
<meta property="og:site_name" content="${esc(cfg.title)}">
<meta property="og:title" content="${esc(title || cfg.title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(canonical)}">
<link rel="alternate" type="application/rss+xml" title="${esc(cfg.title)}: articles" href="/feed.xml">
<link rel="alternate" type="application/rss+xml" title="${esc(cfg.title)}: On the wire" href="/wire/feed.xml">
<link rel="alternate" type="application/rss+xml" title="${esc(cfg.title)}: Peering" href="/peering/feed.xml">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;600&family=IBM+Plex+Sans+Condensed:wght@600;700&family=IBM+Plex+Sans:ital,wght@0,400;0,600;1,400&display=swap">
<link rel="stylesheet" href="/assets/site.css">
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
${SPRITE}
<header class="top">
  <div class="wrap">
    <a class="brand" href="/"><svg aria-hidden="true"><use href="#i-mark"/></svg><span>${wordmark(cfg)}</span></a>
    <nav aria-label="Main">${nav}</nav>
  </div>
</header>
<main id="main">
${body}
</main>
<footer class="foot band">
  <div class="wrap">
    <div class="foot-grid">
      <div>
        <a class="brand" href="/"><svg aria-hidden="true"><use href="#i-mark"/></svg><span>${wordmark(cfg)}</span></a>
        <p>${esc(cfg.description)}</p>
      </div>
      <div><h2>Read</h2><ul><li><a href="/articles/">Articles</a></li><li><a href="/wire/">On the wire</a></li><li><a href="/peering/">Peering</a></li><li><a href="/notes/">Field notes</a></li></ul><h2 class="h2b">Feeds</h2><ul><li><a href="/feed.xml">Articles</a></li><li><a href="/wire/feed.xml">On the wire</a></li><li><a href="/peering/feed.xml">Peering</a></li></ul></div>
      <div><h2>Reference</h2><ul><li><a href="/tools/">Tools</a></li><li><a href="/cheatsheets/">Cheat sheets</a></li><li><a href="/about/">About</a></li></ul></div>
      <div><h2>Contact</h2><ul><li><a href="mailto:${esc(cfg.email)}">${esc(cfg.email)}</a></li>${links.map(([n, u]) => `<li><a href="${esc(u)}" rel="me">${esc(n)}</a></li>`).join('')}</ul></div>
    </div>
    <div class="fine">
      <span>© ${year} ${esc(cfg.title)}. Static HTML, no trackers, no cookies.</span>
      ${cfg.sampleNotice ? '<span>Starter content: the articles, notes and about text are samples to replace.</span>' : ''}
    </div>
  </div>
</footer>
<script src="/assets/site.js" defer></script>
${scripts.map((s) => `<script src="${s}" defer></script>`).join('\n')}
</body>
</html>
`;
}
