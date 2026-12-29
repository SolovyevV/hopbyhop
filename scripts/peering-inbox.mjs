#!/usr/bin/env node
// Peering inbox: the week's candidate articles for the Peering picks, with their full text,
// for the Wednesday check-in to choose from and write up. Runs only in the private repository
// (.github/workflows/peering-inbox.yml): the article text is other people's work and is never
// published, only read to write our own description and take.
//
// Reads data/wire.json (the news collected by the public site) and content/wire/sources.json
// (sources marked "peering": true). Writes data/inbox.json and a readable data/inbox.md.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DAYS = 10;            // how far back to look
const MAX_FETCH = 40;       // articles fetched per run
const MIN_WORDS = 500;      // shorter than this is news, not a deep dive
const MAX_CHARS = 60000;    // text kept per article

const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'site.config.json'), 'utf8'));
const conf = JSON.parse(fs.readFileSync(path.join(ROOT, 'content', 'wire', 'sources.json'), 'utf8'));
const wire = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'wire.json'), 'utf8'));
const UA = `ITNetLab-peering/1.0 (+${cfg.url.replace(/\/$/, '')}/peering/)`;
const peeringSources = new Set(conf.sources.filter((s) => s.peering).map((s) => s.id));

// Links already picked (on main), so they aren't offered twice.
const pickedDir = path.join(ROOT, 'content', 'peering');
const picked = new Set(fs.existsSync(pickedDir) ? fs.readdirSync(pickedDir).filter((f) => f.endsWith('.md'))
  .map((f) => (fs.readFileSync(path.join(pickedDir, f), 'utf8').match(/^link:\s*"?([^"\n]+)"?/m) || [])[1]).filter(Boolean) : []);

const PODCAST = /^[A-Z]{1,5}\d{2,4}:|\bpodcast\b|\bepisode\b|\(sponsored\)|\bwebinar\b/i;
const since = Date.now() - DAYS * 864e5;
const candidates = wire.items
  .filter((x) => peeringSources.has(x.source) && ['industry', 'outage'].includes(x.kind))
  .filter((x) => Date.parse(x.date) >= since && !picked.has(x.url) && !PODCAST.test(`${x.title} ${x.summary}`))
  .slice(0, MAX_FETCH);

// ---------- HTML to readable text ----------
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”' };
const decode = (s) => s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (m, e) => {
  if (e[0] === '#') { const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1); return Number.isFinite(n) ? String.fromCodePoint(n) : m; }
  return ENT[e.toLowerCase()] ?? m;
});
const meta = (html, re) => decode((html.match(re) || [])[1] || '').trim();

function mainHtml(html) {
  const articles = [...html.matchAll(/<article\b[^>]*>([\s\S]*?)<\/article>/gi)].map((m) => m[1]).sort((a, b) => b.length - a.length);
  if (articles[0] && articles[0].length > 2000) return articles[0];
  const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  if (main) return main[1];
  return (html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i) || [, html])[1];
}

function toText(html) {
  let h = html
    .replace(/<(script|style|noscript|svg|nav|header|footer|aside|form|button|iframe|template)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ');
  h = h.replace(/<pre\b[^>]*>([\s\S]*?)<\/pre>/gi, (_, code) => `\n\n\`\`\`\n${decode(code.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ''))}\n\`\`\`\n\n`);
  h = h.replace(/<h([1-4])\b[^>]*>([\s\S]*?)<\/h\1>/gi, (_, n, t) => `\n\n${'#'.repeat(Math.max(2, +n))} ${t.replace(/<[^>]+>/g, '').trim()}\n\n`)
    .replace(/<li\b[^>]*>/gi, '\n- ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|section|ul|ol|table|tr|blockquote|figure)>/gi, '\n\n')
    .replace(/<\/t[dh]>/gi, ' | ')
    .replace(/<[^>]+>/g, '');
  // decode outside code blocks; inside them it was decoded already
  return h.split(/(```[\s\S]*?```)/).map((part, i) => (i % 2 ? part : decode(part).replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n'))).join('')
    .replace(/\n{3,}/g, '\n\n').trim();
}

async function grab(x) {
  try {
    const res = await fetch(x.url, { headers: { 'user-agent': UA, accept: 'text/html,*/*;q=0.8' }, redirect: 'follow', signal: AbortSignal.timeout(25000) });
    if (!res.ok) return { ...x, skip: `HTTP ${res.status}` };
    const html = await res.text();
    const text = toText(mainHtml(html));
    const words = text.split(/\s+/).filter(Boolean).length;
    const out = {
      id: x.id, title: x.title, url: res.url || x.url, source: x.source, sourceName: x.sourceName, date: x.date, summary: x.summary,
      site: meta(html, /<meta[^>]+property=["']og:site_name["'][^>]+content=["']([^"']+)/i) || x.sourceName,
      author: meta(html, /<meta[^>]+name=["']author["'][^>]+content=["']([^"']+)/i) || meta(html, /<meta[^>]+property=["']article:author["'][^>]+content=["']([^"']+)/i),
      published: (meta(html, /<meta[^>]+property=["']article:published_time["'][^>]+content=["']([^"']+)/i) || x.date).slice(0, 10),
      words, minutes: Math.max(1, Math.round(words / 230)),
      text: text.length > MAX_CHARS ? `${text.slice(0, MAX_CHARS)}\n\n[… cut at ${MAX_CHARS} characters]` : text,
    };
    return words < MIN_WORDS ? { ...out, text: undefined, skip: `only ${words} words` } : out;
  } catch (err) {
    return { ...x, skip: err.name === 'TimeoutError' ? 'timed out' : (err.cause?.code || err.message) };
  }
}

const results = [];
let i = 0;
await Promise.all(Array.from({ length: 5 }, async () => { while (i < candidates.length) { const x = candidates[i++]; results.push(await grab(x)); } }));
const keepers = results.filter((r) => !r.skip).sort((a, b) => b.date.localeCompare(a.date));
const skipped = results.filter((r) => r.skip).map(({ title, url, sourceName, skip }) => ({ title, url, sourceName, skip }));

fs.writeFileSync(path.join(ROOT, 'data', 'inbox.json'), `${JSON.stringify({ generated: new Date().toISOString(), days: DAYS, candidates: keepers, skipped }, null, 1)}\n`);
fs.writeFileSync(path.join(ROOT, 'data', 'inbox.md'), `# Peering inbox, ${new Date().toISOString().slice(0, 10)}

${keepers.length} candidate articles from the last ${DAYS} days (full text in inbox.json). ${skipped.length} skipped.

| Date | Source | Title | Words |
|---|---|---|---|
${keepers.map((k) => `| ${k.date.slice(0, 10)} | ${k.sourceName} | [${k.title.replace(/\|/g, '/')}](${k.url}) | ${k.words} |`).join('\n')}

## Skipped

${skipped.map((s) => `- ${s.sourceName}: ${s.title} (${s.skip})`).join('\n') || 'None.'}
`);
console.log(`${candidates.length} candidates from ${peeringSources.size} Peering sources; ${keepers.length} kept, ${skipped.length} skipped.`);
for (const k of keepers) console.log(`  ${String(k.words).padStart(5)} words  ${k.sourceName}: ${k.title}`);
for (const s of skipped) console.log(`  skipped (${s.skip})  ${s.sourceName}: ${s.title}`);
