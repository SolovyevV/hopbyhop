#!/usr/bin/env node
// Builds the site: Markdown in content/, static files in static/, HTML out to dist/.
//
//   node build.mjs             production build, root-absolute pretty URLs (/articles/foo/)
//   node build.mjs --preview   relative links ending in index.html, opens straight from disk
//   node build.mjs --drafts    also include drafts and future-dated posts
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Marked } from 'marked';
import { layout, esc } from './lib/layout.mjs';
import * as P from './lib/pages.mjs';
import * as W from './lib/wire.mjs';
import * as PE from './lib/peering.mjs';
import { TOOLS, toolBody } from './lib/tools.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(ROOT, 'dist');
const PREVIEW = process.argv.includes('--preview');
const DRAFTS = process.argv.includes('--drafts');
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'site.config.json'), 'utf8'));
const SITE = cfg.url.replace(/\/$/, '');

// ---------- dates ----------
const pad = (n) => String(n).padStart(2, '0');
const localDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = localDate(new Date());
const utc = (ds) => { const [y, m, d] = ds.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const fmt = (ds, opt) => new Intl.DateTimeFormat(cfg.locale || 'en-GB', { ...opt, timeZone: 'UTC' }).format(utc(ds));
const dateLong = (ds) => fmt(ds, { day: 'numeric', month: 'long', year: 'numeric' });
const dateShort = (ds) => fmt(ds, { day: 'numeric', month: 'short', year: 'numeric' });
function isoWeek(ds) {
  const t = utc(ds);
  t.setUTCDate(t.getUTCDate() + 3 - ((t.getUTCDay() + 6) % 7)); // Thursday of this week
  const y = t.getUTCFullYear();
  const week = Math.ceil(((t - Date.UTC(y, 0, 1)) / 864e5 + 1) / 7);
  return { week, year: y, key: `${y}-${week}` };
}
const addDays = (ds, n) => { const t = utc(ds); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// ---------- markdown ----------
const slugify = (s) => s.toLowerCase().replace(/<[^>]+>/g, '').replace(/&[#\w]+;/g, '')
  .replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-');
// A prompt at the start of a line in a ```console block: "$ ", "R1#", "R1(config-if)#", "user@mx1> ", "C:\>",
// and Linux shells: "root@host:~# ", "root@host [ ~ ]# ".
const PROMPT = /^(\$ |[\w.-]+@[\w.-]+(?::[~\w/.-]*| \[[^\]]*\])?[>#%$] ?|[\w.\-/:\\]{2,}(?:\([\w-]+\))?[#>] ?)(.*)$/;
const LANG = { console: 'console', sh: 'shell', bash: 'shell', ios: 'IOS-XE', junos: 'Junos', eos: 'EOS', yaml: 'YAML', json: 'JSON', python: 'Python', text: 'text' };

function codeBlock(text, lang) {
  const src = text.replace(/\n$/, '');
  let body = esc(src);
  let copy = src;
  if (lang === 'console') {
    const cmds = [];
    body = src.split('\n').map((line) => {
      const m = line.match(PROMPT);
      if (m) { cmds.push(m[2]); return `<span class="pr">${esc(m[1])}</span><span class="cmd">${esc(m[2])}</span>`; }
      return `<span class="out">${esc(line)}</span>`;
    }).join('\n');
    if (cmds.length) copy = cmds.join('\n');
  }
  return `<figure class="code"><figcaption><span>${esc(LANG[lang] || lang || 'text')}</span><button class="copy" type="button" data-copy="${esc(copy)}">Copy${lang === 'console' && copy !== src ? ' commands' : ''}</button></figcaption><pre><code>${body}</code></pre></figure>\n`;
}

let toc = [];
let ids = new Set();
const md = new Marked({
  gfm: true,
  renderer: {
    heading({ tokens, depth }) {
      const text = this.parser.parseInline(tokens);
      let id = slugify(text) || 'section';
      for (let i = 2; ids.has(id); i++) id = `${slugify(text)}-${i}`;
      ids.add(id);
      if (depth === 2) toc.push({ id, text });
      return `<h${depth} id="${id}">${text}<a class="anchor" href="#${id}" aria-label="Link to this section">#</a></h${depth}>\n`;
    },
    code({ text, lang }) { return codeBlock(text, (lang || '').trim().split(/\s/)[0]); },
  },
});
function render(src) {
  toc = []; ids = new Set();
  const html = md.parse(src)
    .replace(/<table>/g, '<div class="scroll"><table>')
    .replace(/<\/table>/g, '</table></div>');
  return { html, toc };
}

// ---------- content ----------
function frontMatter(src) {
  const m = src.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) return { data: {}, body: src };
  const unq = (s) => s.replace(/^(["'])(.*)\1$/, '$2');
  const data = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^([\w-]+):\s*(.*)$/);
    if (!kv) continue;
    let v = kv[2].trim();
    if (v.startsWith('[') && v.endsWith(']')) v = v.slice(1, -1).split(',').map((s) => unq(s.trim())).filter(Boolean);
    else if (v === 'true' || v === 'false') v = v === 'true';
    else v = unq(v);
    data[kv[1]] = v;
  }
  return { data, body: src.slice(m[0].length) };
}

function load(dir, base) {
  const full = path.join(ROOT, 'content', dir);
  if (!fs.existsSync(full)) return [];
  return fs.readdirSync(full).filter((f) => f.endsWith('.md')).map((f) => {
    const { data, body } = frontMatter(fs.readFileSync(path.join(full, f), 'utf8'));
    const m = f.match(/^(\d{4}-\d{2}-\d{2})-(.+)\.md$/);
    const slug = data.slug || (m ? m[2] : f.replace(/\.md$/, ''));
    const date = data.date || (m ? m[1] : today);
    const { html, toc: t } = render(body);
    const words = body.replace(/```[\s\S]*?```/g, (c) => c.split(/\s+/).slice(0, 40).join(' ')).split(/\s+/).filter(Boolean).length;
    const w = isoWeek(date);
    return {
      ...data, slug, date, html, toc: t, file: f,
      title: data.title || slug, summary: data.summary || '',
      tags: Array.isArray(data.tags) ? data.tags : data.tags ? [data.tags] : [],
      url: base ? `${base}${slug}/` : '',
      mins: Math.max(1, Math.round(words / 220)),
      week: w.week, weekYear: w.year, weekKey: w.key,
      dateLong: dateLong(date), dateShort: dateShort(date),
      rows: (html.match(/<tr>/g) || []).length - (html.match(/<thead>/g) || []).length,
    };
  })
    .filter((x) => DRAFTS || (!x.draft && x.date <= today))
    .map((x) => {
      // A published page must never show an empty screenshot slot: fail the build instead.
      if (!DRAFTS && x.html.includes('class="shot todo"')) throw new Error(`${dir}/${x.file} still has screenshot placeholders (class="shot todo").`);
      return x;
    })
    .sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));
}

const articles = load('articles', '/articles/');
const notes = load('notes', '');
const sheets = load('cheatsheets', '/cheatsheets/').sort((a, b) => (+a.order || 99) - (+b.order || 99));
const pages = Object.fromEntries(load('pages', '').map((p) => [p.slug, p]));

// ---------- On the wire ----------
// data/wire.json is written by scripts/wire.mjs (in CI it lives on the wire-data branch).
// Your pins, hides and own items come from content/wire/curation.json; roundups are content/wire/*.md.
const readJson = (f, fallback) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : fallback);
const store = readJson(process.env.WIRE_STORE || path.join(ROOT, 'data', 'wire.json'), { items: [], health: {}, updated: '' });
const wireConf = readJson(path.join(ROOT, 'content', 'wire', 'sources.json'), { sources: [] });
const curation = readJson(path.join(ROOT, 'content', 'wire', 'curation.json'), {});
const sameUrl = (u) => String(u || '').replace(/#.*$/, '').replace(/\/$/, '').toLowerCase();
const hidden = new Set((curation.hide || []).map(sameUrl));
const pins = new Map((curation.pin || []).filter((p) => p.url && (!p.until || p.until >= today)).map((p) => [sameUrl(p.url), p]));
const dayLong = (iso) => new Intl.DateTimeFormat(cfg.locale || 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(iso));
const own = (a, prefix) => ({ id: `${prefix}-${slugify(a.title || a.url)}`, vendors: [], kind: 'industry', sourceName: a.source || cfg.title, summary: '', ...a, date: new Date(a.date || today).toISOString() });
const wireRaw = [...store.items, ...(curation.add || []).map((a) => own(a, 'own'))];
for (const [u, p] of pins) if (p.title && !wireRaw.some((x) => sameUrl(x.url) === u)) wireRaw.push(own(p, 'pin'));
const wireItems = wireRaw
  .filter((x) => !hidden.has(sameUrl(x.url)))
  .map((x) => {
    const pin = pins.get(sameUrl(x.url));
    return { ...x, vendors: x.vendors || [], pinned: !!pin, note: pin?.note || '', dateShort: dateShort(x.date.slice(0, 10)), dayLong: dayLong(x.date) };
  })
  .sort((a, b) => b.date.localeCompare(a.date));
const roundups = load('wire', '/wire/').map((r) => ({ ...r, slug: r.date, url: `/wire/${r.date}/` }));
const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString();
const wire = {
  items: wireItems,
  pinned: wireItems.filter((x) => x.pinned),
  roundups,
  sources: wireConf.sources.map((s) => ({ ...s, ok: store.health?.[s.id]?.ok, count: wireItems.filter((x) => x.source === s.id).length })),
  updated: store.updated,
  updatedLong: store.updated ? `${dateLong(store.updated.slice(0, 10))}, ${store.updated.slice(11, 16)} UTC` : 'not yet',
  weekCount: wireItems.filter((x) => x.date >= weekAgo).length,
};

// ---------- Peering ----------
// Weekly picks are content/peering/*.md (front matter: title, link, site, author, published, minutes, level, tags, summary).
// The essentials are content/peering/essentials.json, minus links the weekly check (data/links.json) found gone.
const linkHealth = readJson(path.join(ROOT, 'data', 'links.json'), {});
const essentialsRaw = readJson(path.join(ROOT, 'content', 'peering', 'essentials.json'), { sections: [] });
const deadLinks = essentialsRaw.sections.flatMap((s) => s.links).filter((l) => linkHealth[l.url]?.dead);
if (deadLinks.length) console.warn(`Peering essentials: leaving out ${deadLinks.length} broken link(s): ${deadLinks.map((l) => l.url).join(', ')}`);
const essentials = { ...essentialsRaw, sections: essentialsRaw.sections.map((s) => ({ ...s, links: s.links.filter((l) => !linkHealth[l.url]?.dead) })).filter((s) => s.links.length) };
const picks = load('peering', '/peering/').map((p) => ({ ...p, publishedLong: p.published ? dateLong(p.published) : '' }));
for (const p of picks) if (!p.link) throw new Error(`content/peering/${p.file} has no link: in its front matter.`);

// When is the next article due?
const pubDay = Math.max(0, DAYS.indexOf(cfg.publishDay || 'Monday'));
let nextDue = today;
while (utc(nextDue).getUTCDay() !== pubDay || articles.some((a) => a.date === nextDue)) nextDue = addDays(nextDue, 1);

// Uptime since the site went live, Cisco style.
const days = Math.max(0, Math.round((utc(today) - utc(cfg.since || today)) / 864e5));
const parts = [[Math.floor(days / 365), 'year'], [Math.floor((days % 365) / 7), 'week'], [days % 365 % 7, 'day']]
  .filter(([n], i) => n || i === 2).map(([n, u]) => `${n} ${u}${n === 1 ? '' : 's'}`);
const t = utc(today);
const compiled = `${DAYS[t.getUTCDay()].slice(0, 3)} ${pad(t.getUTCDate())}-${t.toLocaleString('en', { month: 'short', timeZone: 'UTC' })}-${String(t.getUTCFullYear()).slice(2)}`;

const ctx = {
  cfg, articles, notes, sheets, today,
  todayWeekKey: isoWeek(today).key,
  nextDueLong: `${DAYS[pubDay]}, ${dateLong(nextDue)}`,
  uptime: parts.join(', '), compiled, wire, picks, essentials,
};

// ---------- output ----------
function href(from, to) {
  const [p, hash] = to.split('#');
  const h = hash !== undefined ? `#${hash}` : '';
  const isDir = p === '' || p.endsWith('/');
  let r = path.posix.relative(`/${from}`, `/${p}`);
  if (isDir) r = `${r ? `${r}/` : ''}index.html`;
  return (r || './') + h;
}
const written = [];
function write(p, html) {
  const isFile = /\.\w+$/.test(p);
  const file = isFile ? path.join(OUT, p) : path.join(OUT, p, 'index.html');
  if (PREVIEW && !isFile) {
    html = html.replace(/(href|src)="\/(?!\/)([^"]*)"/g, (_, a, target) => `${a}="${href(p, target)}"`);
  } else if (PREVIEW && p.endsWith('.html')) {
    html = html.replace(/(href|src)="\/(?!\/)([^"]*)"/g, (_, a, target) => `${a}="${href('', target)}"`);
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html);
  if (!isFile || p.endsWith('.html')) written.push(p);
}
const page = (p, opts) => write(p, layout(ctx, { path: p, ...opts }));

fs.rmSync(OUT, { recursive: true, force: true });
fs.cpSync(path.join(ROOT, 'static'), OUT, { recursive: true });

page('', { body: P.home(ctx) });
page('articles/', { title: 'Articles', active: 'articles', body: P.articleList(ctx) });
articles.forEach((a, i) => page(`articles/${a.slug}/`, {
  title: a.title, description: a.summary, active: 'articles', type: 'article',
  body: P.article(ctx, a, articles[i - 1], articles[i + 1]),
}));
page('wire/', { title: 'On the wire', description: 'Network news collected every 6 hours: security advisories, exploited vulnerabilities, releases, new RFCs and network blogs.', active: 'wire', body: W.wirePage(ctx) });
roundups.forEach((r, i) => page(`wire/${r.slug}/`, {
  title: r.title, description: r.summary, active: 'wire', type: 'article',
  body: W.roundupPage(ctx, r, roundups[i - 1], roundups[i + 1]),
}));
page('notes/', { title: 'Field notes', active: 'notes', body: P.notesPage(ctx) });
page('tools/', { title: 'Tools', active: 'tools', body: P.toolsIndex(ctx) });
for (const tool of TOOLS) {
  page(`tools/${tool.slug}/`, { title: tool.name, description: tool.blurb, active: 'tools', body: toolBody[tool.slug](), scripts: [`/assets/${tool.slug}.js`] });
}
page('cheatsheets/', { title: 'Cheat sheets', active: 'cheatsheets', body: P.sheetList(ctx) });
sheets.forEach((s) => page(`cheatsheets/${s.slug}/`, { title: s.title, description: s.summary, active: 'cheatsheets', body: P.sheet(ctx, s) }));
page('peering/', { title: 'Peering', description: 'The best technical writing from other networks: five picks a week with what each covers and our take, plus the essentials worth keeping.', active: 'peering', body: PE.peeringPage(ctx) });
picks.forEach((p, i) => page(`peering/${p.slug}/`, {
  title: p.title, description: p.summary, active: 'peering', type: 'article',
  body: PE.pickPage(ctx, p, picks[i - 1], picks[i + 1]),
}));
// The Reading list moved into Peering.
write('reading/', `<!DOCTYPE html><html lang="en"><meta charset="utf-8"><title>Moved to Peering</title><link rel="canonical" href="${SITE}/peering/"><meta http-equiv="refresh" content="0; url=/peering/"><meta name="robots" content="noindex"><p>The Reading list is now part of <a href="/peering/">Peering</a>.</p></html>`);
if (pages.about) page('about/', { title: 'About', description: pages.about.summary, active: 'about', body: P.about(ctx, pages.about) });
write('404.html', layout(ctx, { path: '404.html', title: 'Page not found', body: P.notFound(ctx) }));

// RSS: full content, absolute links.
const absolute = (html) => html.replace(/(href|src)="\/(?!\/)/g, `$1="${SITE}/`);
const cdata = (s) => `<![CDATA[${s.replace(/]]>/g, ']]]]><![CDATA[>')}]]>`;
const rfc822 = (ds) => utc(ds).toUTCString().replace('GMT', '+0000');
write('feed.xml', `<?xml version="1.0" encoding="utf-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/">
<channel>
<title>${esc(cfg.title)}</title>
<link>${SITE}/</link>
<description>${esc(cfg.description)}</description>
<language>${esc(cfg.locale || 'en')}</language>
<atom:link href="${SITE}/feed.xml" rel="self" type="application/rss+xml"/>
<lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
${articles.slice(0, 30).map((a) => `<item>
<title>${esc(a.title)}</title>
<link>${SITE}${a.url}</link>
<guid isPermaLink="true">${SITE}${a.url}</guid>
<pubDate>${rfc822(a.date)}</pubDate>
${a.tags.map((tg) => `<category>${esc(tg)}</category>`).join('')}
<description>${esc(a.summary)}</description>
<content:encoded>${cdata(absolute(a.html))}</content:encoded>
</item>`).join('\n')}
</channel>
</rss>
`);

// The wire has its own feed, so article subscribers are not flooded with headlines.
write('wire/feed.xml', `<?xml version="1.0" encoding="utf-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/">
<channel>
<title>${esc(cfg.title)}: On the wire</title>
<link>${SITE}/wire/</link>
<description>Network news collected every 6 hours: security advisories, exploited vulnerabilities, releases, new RFCs and network blogs.</description>
<language>${esc(cfg.locale || 'en')}</language>
<atom:link href="${SITE}/wire/feed.xml" rel="self" type="application/rss+xml"/>
<lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
${[
    ...roundups.slice(0, 10).map((r) => ({ d: `${r.date}T12:00:00.000Z`, x: `<item>
<title>${esc(r.title)}</title>
<link>${SITE}${r.url}</link>
<guid isPermaLink="true">${SITE}${r.url}</guid>
<pubDate>${rfc822(r.date)}</pubDate>
<category>Roundup</category>
<description>${esc(r.summary)}</description>
<content:encoded>${cdata(absolute(r.html))}</content:encoded>
</item>` })),
    ...wireItems.slice(0, 80).map((x) => ({ d: x.date, x: `<item>
<title>${esc(`[${W.kindLabel(x.kind)}] ${x.title}`)}</title>
<link>${esc(x.url)}</link>
<guid isPermaLink="false">${esc(x.id)}</guid>
<pubDate>${new Date(x.date).toUTCString().replace('GMT', '+0000')}</pubDate>
<category>${esc(W.kindLabel(x.kind))}</category>
<description>${esc([x.summary, `Source: ${x.sourceName}`].filter(Boolean).join(' '))}</description>
</item>` })),
  ].sort((a, b) => b.d.localeCompare(a.d)).map((i) => i.x).join('\n')}
</channel>
</rss>
`);

write('peering/feed.xml', `<?xml version="1.0" encoding="utf-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/">
<channel>
<title>${esc(cfg.title)}: Peering</title>
<link>${SITE}/peering/</link>
<description>The best technical writing from other networks: five picks a week, with what each covers and our take.</description>
<language>${esc(cfg.locale || 'en')}</language>
<atom:link href="${SITE}/peering/feed.xml" rel="self" type="application/rss+xml"/>
<lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
${picks.slice(0, 40).map((p) => `<item>
<title>${esc(p.title)}${p.site ? ` (${esc(p.site)})` : ''}</title>
<link>${SITE}${p.url}</link>
<guid isPermaLink="true">${SITE}${p.url}</guid>
<pubDate>${rfc822(p.date)}</pubDate>
${p.tags.map((tg) => `<category>${esc(tg)}</category>`).join('')}
<description>${esc(p.summary)}</description>
<content:encoded>${cdata(`<p><a href="${esc(p.link)}">Read the original on ${esc(p.site || p.link)}</a></p>${absolute(p.html)}`)}</content:encoded>
</item>`).join('\n')}
</channel>
</rss>
`);

write('sitemap.xml', `<?xml version="1.0" encoding="utf-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${written.filter((p) => p !== '404.html' && p !== 'reading/').map((p) => `<url><loc>${SITE}/${p}</loc></url>`).join('\n')}
</urlset>
`);
write('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${SITE}/sitemap.xml\n`);

console.log(`Built ${written.length} pages to dist/ (${articles.length} articles, ${notes.length} notes, ${sheets.length} cheat sheets, ${wireItems.length} wire items, ${roundups.length} roundups, ${picks.length} peering picks)${PREVIEW ? ' in preview mode' : ''}. Next article due ${ctx.nextDueLong}.`);
