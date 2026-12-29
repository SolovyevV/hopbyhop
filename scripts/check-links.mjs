#!/usr/bin/env node
// Checks every link in the Peering essentials and records the result in data/links.json.
// The build leaves a link off the page only when it is really gone (404, 410, or the
// site no longer resolves); a site that blocks robots (403) or is slow stays listed.
//
//   node scripts/check-links.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = process.env.LINKS_STORE || path.join(ROOT, 'data', 'links.json');
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'site.config.json'), 'utf8'));
const list = JSON.parse(fs.readFileSync(path.join(ROOT, 'content', 'peering', 'essentials.json'), 'utf8'));
const UA = `ITNetLab-linkcheck/1.0 (+${cfg.url.replace(/\/$/, '')}/peering/)`;
const urls = [...new Set(list.sections.flatMap((s) => s.links.map((l) => l.url)))];

async function check(url) {
  try {
    const res = await fetch(url, { headers: { 'user-agent': UA, accept: 'text/html,*/*;q=0.8' }, redirect: 'follow', signal: AbortSignal.timeout(20000) });
    res.body?.cancel();
    return { status: res.status, dead: res.status === 404 || res.status === 410, finalUrl: res.url !== url ? res.url : undefined };
  } catch (err) {
    const code = err.cause?.code || err.name;
    return { status: 0, error: code, dead: code === 'ENOTFOUND' || code === 'ECONNREFUSED' };
  }
}

const now = new Date().toISOString();
const results = {};
let i = 0;
await Promise.all(Array.from({ length: 6 }, async () => {
  while (i < urls.length) { const u = urls[i++]; results[u] = { ...(await check(u)), at: now }; }
}));
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, `${JSON.stringify(results, null, 1)}\n`);
for (const [u, r] of Object.entries(results)) console.log(`${r.dead ? 'DEAD' : r.status >= 200 && r.status < 400 ? 'ok  ' : 'warn'}  ${String(r.status || r.error).padEnd(9)} ${u}${r.finalUrl ? `  -> ${r.finalUrl}` : ''}`);
const dead = Object.values(results).filter((r) => r.dead).length;
console.log(`\n${urls.length} links checked, ${dead} dead.`);
