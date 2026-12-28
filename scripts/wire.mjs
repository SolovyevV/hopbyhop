#!/usr/bin/env node
// On the wire: reads the news sources in content/wire/sources.json and keeps a rolling
// store of matching items in data/wire.json. GitHub Actions runs it every 6 hours,
// keeps data/wire.json on the wire-data branch, then builds the site from it.
//
//   node scripts/wire.mjs              fetch every source, merge into data/wire.json
//   node scripts/wire.mjs --only frr   fetch one source (by id), print what it kept
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { XMLParser } from 'fast-xml-parser';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const STORE = process.env.WIRE_STORE || path.join(ROOT, 'data', 'wire.json');
const KEEP_DAYS = 45;          // items older than this drop off the page
const MAX_ITEMS = 600;         // hard cap on the store
const PER_SOURCE = 30;         // newest items taken from one feed per run
const TIMEOUT_MS = 25000;
const CONCURRENCY = 6;

const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'site.config.json'), 'utf8'));
const conf = JSON.parse(fs.readFileSync(process.env.WIRE_SOURCES || path.join(ROOT, 'content', 'wire', 'sources.json'), 'utf8'));
const UA = `ITNetLab-wire/1.0 (+${cfg.url.replace(/\/$/, '')}/wire/)`;
const only = (() => { const i = process.argv.indexOf('--only'); return i > 0 ? process.argv[i + 1] : ''; })();

const ACRO = new RegExp(conf.topicAcronyms, 'g');
const WORDS = new RegExp(conf.topicWords, 'gi');
const VENDORS = conf.vendors.map(([name, re]) => ({ name, re: new RegExp(re) }));
const OUTAGE = /\b(?:outages?|disruptions?|post-?mortem|incident report|went down|cable cuts?|route leaks?|BGP hijack\w*|hijacked)\b/i;
const SECURITY = /\bCVE-\d{4}-\d{4,}\b|\bvulnerabilit(?:y|ies)\b|\bzero-?day\b|\bexploit(?:ed|s|ation)?\b|\bpatch(?:es|ed)? (?:critical|flaw)/i;
const UNSTABLE = /(?:^|[-_. \d])(?:rc|beta|alpha|dev|pre|preview|snapshot|nightly|test)[-_. ]?\d*\b/i;
const RELEASE = /\bv?\d+\.\d+(?:\.\d+)?\b.*\b(?:released?|available|is out|LTS|update|fixes)\b|\b(?:release[sd]?|available)\b.*\bv?\d+\.\d+/i;

// ---------- text helpers ----------
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', bull: '•', middot: '·', copy: '©', reg: '®', trade: '™' };
const decode = (s) => s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (m, e) => {
  if (e[0] === '#') { const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1); return Number.isFinite(n) ? String.fromCodePoint(n) : m; }
  return ENT[e.toLowerCase()] ?? m;
});
const txt = (v) => {
  if (v == null) return '';
  if (Array.isArray(v)) return txt(v[0]);
  if (typeof v === 'object') return txt(v['#text'] ?? '');
  return String(v);
};
const plain = (html) => decode(decode(txt(html))
  .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
  .replace(/<br\s*\/?>|<\/p>|<\/li>|<\/h\d>/gi, ' ')
  .replace(/<[^>]+>/g, ' '))
  .replace(/\s+/g, ' ').trim();
const clip = (s, n = 280) => (s.length <= n ? s : `${s.slice(0, n).replace(/\s+\S*$/, '')}…`);
const normUrl = (u) => {
  try {
    const x = new URL(u);
    [...x.searchParams.keys()].filter((k) => /^utm_|^vs_|^(ref|source|mc_cid|mc_eid)$/i.test(k)).forEach((k) => x.searchParams.delete(k));
    x.hash = '';
    return x.toString().replace(/\/$/, '');
  } catch { return u; }
};
// The link as shown: tracking parameters and fragments removed. idOf also ignores a trailing slash.
const cleanUrl = (u) => { try { const x = new URL(normUrl(u)); return u.endsWith('/') && !x.pathname.endsWith('/') ? `${x}/` : x.toString(); } catch { return u; } };
const idOf = (u) => crypto.createHash('sha1').update(normUrl(u)).digest('hex').slice(0, 12);

// ---------- feed parsing ----------
const parser = new XMLParser({
  ignoreAttributes: false, attributeNamePrefix: '@', textNodeName: '#text',
  removeNSPrefix: true, trimValues: true, processEntities: true, htmlEntities: true,
  isArray: (name) => ['item', 'entry', 'link', 'category'].includes(name),
});

function linkOf(e) {
  const links = [].concat(e.link ?? []);
  for (const l of links) if (typeof l === 'string' && /^https?:/.test(l)) return l;
  const alt = links.find((l) => typeof l === 'object' && l['@href'] && (!l['@rel'] || l['@rel'] === 'alternate'));
  if (alt) return alt['@href'];
  const any = links.find((l) => typeof l === 'object' && l['@href']);
  if (any) return any['@href'];
  const g = txt(e.guid ?? e.id);
  return /^https?:/.test(g) ? g : '';
}

function entries(doc) {
  const root = doc.rss?.channel ?? doc.feed ?? doc.RDF ?? doc.channel ?? {};
  const list = root.item ?? root.entry ?? doc.RDF?.item ?? [];
  return list.map((e) => ({
    title: plain(e.title),
    url: linkOf(e),
    date: txt(e.pubDate ?? e.published ?? e.updated ?? e.date ?? e.issued ?? e.modified),
    summary: plain(e.description ?? e.summary ?? e.encoded ?? e.content ?? ''),
  }));
}

function kevEntries(json) {
  return (json.vulnerabilities ?? []).map((v) => ({
    title: `${v.cveID}: ${v.vulnerabilityName}`,
    url: `https://nvd.nist.gov/vuln/detail/${v.cveID}`,
    date: v.dateAdded,
    summary: `${v.shortDescription}${v.knownRansomwareCampaignUse === 'Known' ? ' Known to be used in ransomware campaigns.' : ''}`,
    match: `${v.vendorProject} ${v.product} ${v.vulnerabilityName}`,
  }));
}

// ---------- filtering and labels ----------
const vendorsIn = (s) => VENDORS.filter((v) => v.re.test(s)).map((v) => v.name);
const topicHits = (s) => new Set([...(s.match(ACRO) || []), ...(s.match(WORDS) || []).map((w) => w.toLowerCase())]).size;

// A blog naming its own company proves nothing: Cloudflare's blog always says "Cloudflare".
const ownName = (src, names) => names.filter((n) => !src.name.toLowerCase().includes(n.toLowerCase().split(' ')[0]));

function keep(src, e) {
  if (src.stable && UNSTABLE.test(e.title)) return false;
  if (src.titleMatch && !new RegExp(src.titleMatch, 'i').test(e.title)) return false;
  const vend = ownName(src, vendorsIn(e.match ?? e.title));
  if (src.filter === 'vendor') return vend.length > 0;
  if (src.filter === 'topic') return vend.length > 0 || topicHits(e.title) > 0 || topicHits(e.summary) >= 2;
  return true;
}

function label(src, e) {
  if (src.kind === 'industry' || src.kind === 'security') {
    if (OUTAGE.test(e.title)) return 'outage';
    if (src.kind === 'industry' && SECURITY.test(e.title)) return 'security';
    if (src.kind === 'industry' && src.vendor && RELEASE.test(e.title)) return 'release';
  }
  return src.kind;
}

// ---------- fetching ----------
async function get(url, json) {
  const res = await fetch(url, {
    headers: { 'user-agent': UA, accept: json ? 'application/json' : 'application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.8, */*;q=0.5' },
    redirect: 'follow', signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const body = await res.text();
  if (json) return { list: kevEntries(JSON.parse(body)), finalUrl: res.url };
  if (!/<(rss|feed|rdf:RDF|RDF)[\s>]/i.test(body.slice(0, 4000))) throw new Error(`not a feed (${(res.headers.get('content-type') || '?').split(';')[0]})`);
  return { list: entries(parser.parse(body)), finalUrl: res.url };
}

async function fetchSource(src) {
  const errors = [];
  for (const url of src.urls) {
    try {
      const { list, finalUrl } = await get(url, src.type === 'kev');
      return { src, url, finalUrl, list };
    } catch (err) {
      errors.push(`${url}: ${err.name === 'TimeoutError' ? 'timed out' : err.message}`);
    }
  }
  return { src, errors };
}

async function pool(items, n, fn) {
  const out = []; let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k]); }
  }));
  return out;
}

// ---------- run ----------
const now = new Date();
const cutoff = new Date(now - KEEP_DAYS * 864e5);
const prev = fs.existsSync(STORE) ? JSON.parse(fs.readFileSync(STORE, 'utf8')) : { items: [], health: {} };
const byId = new Map(prev.items.map((x) => [x.id, x]));
const health = { ...prev.health };
const sources = conf.sources.filter((s) => !only || s.id === only);
if (!sources.length) { console.error(`No source with id "${only}".`); process.exit(1); }

const results = await pool(sources, CONCURRENCY, fetchSource);
const rows = [];
for (const r of results) {
  const { src } = r;
  const h = { name: src.name, site: src.site, kind: src.kind, at: now.toISOString(), lastOk: health[src.id]?.lastOk || '' };
  if (r.errors) {
    Object.assign(h, { ok: false, error: r.errors.join(' | '), fetched: 0, kept: 0 });
    health[src.id] = h; rows.push([src.id, 'FAIL', 0, 0, r.errors.join(' | ')]); continue;
  }
  let kept = 0;
  const fresh = r.list
    .filter((e) => e.title && e.url)
    .map((e) => ({ ...e, when: Date.parse(e.date) }))
    .sort((a, b) => (b.when || 0) - (a.when || 0))
    .slice(0, src.type === 'kev' ? 1000 : PER_SOURCE);
  for (const e of fresh) {
    const id = idOf(e.url);
    const old = byId.get(id);
    let when = Number.isFinite(e.when) ? new Date(Math.min(e.when, +now)) : new Date(old?.firstSeen || now);
    // The feed still lists it but today's rules reject it (a filter changed): drop the stored copy too.
    if (when < cutoff || !keep(src, e)) { if (old?.source === src.id) byId.delete(id); continue; }
    let title = e.title;
    if (src.titlePrefix && !title.toLowerCase().includes(src.titlePrefix.toLowerCase())) title = `${src.titlePrefix} ${title}`;
    const vendors = [...new Set([...(src.vendor ? [src.vendor] : []), ...vendorsIn(e.match ?? `${e.title} ${e.summary.slice(0, 400)}`)])];
    byId.set(id, {
      ...old, id, title, url: cleanUrl(e.url), source: src.id, sourceName: src.name, kind: label(src, e), vendors,
      date: when.toISOString(), summary: clip(e.summary), firstSeen: old?.firstSeen || now.toISOString(),
    });
    kept++;
  }
  Object.assign(h, { ok: true, url: r.url, finalUrl: r.finalUrl !== r.url ? r.finalUrl : undefined, fetched: r.list.length, kept, lastOk: now.toISOString(), error: undefined });
  health[src.id] = h; rows.push([src.id, 'ok', r.list.length, kept, r.url === src.urls[0] ? '' : `used ${r.url}`]);
}

const items = [...byId.values()]
  .filter((x) => new Date(x.date) >= cutoff && conf.sources.some((s) => s.id === x.source))
  .sort((a, b) => b.date.localeCompare(a.date))
  .slice(0, MAX_ITEMS);
for (const id of Object.keys(health)) if (!conf.sources.some((s) => s.id === id)) delete health[id];

if (only) {
  console.log(rows.map((r) => r.join('  ')).join('\n'));
  console.log(items.filter((x) => x.source === only).slice(0, 15).map((x) => `${x.date.slice(0, 10)} [${x.kind}] ${x.title}${x.vendors.length ? `  {${x.vendors.join(', ')}}` : ''}`).join('\n'));
} else {
  fs.mkdirSync(path.dirname(STORE), { recursive: true });
  fs.writeFileSync(STORE, `${JSON.stringify({ version: 1, updated: now.toISOString(), items, health }, null, 1)}\n`);
  const w = Math.max(...rows.map((r) => r[0].length));
  console.log(rows.map(([id, st, f, k, note]) => `${id.padEnd(w)}  ${st.padEnd(4)}  ${String(f).padStart(4)} read  ${String(k).padStart(3)} kept  ${note}`).join('\n'));
  const ok = rows.filter((r) => r[1] === 'ok').length;
  console.log(`\n${ok}/${rows.length} sources answered. ${items.length} items on the wire (last ${KEEP_DAYS} days).`);
}
