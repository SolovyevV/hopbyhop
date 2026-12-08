#!/usr/bin/env node
// Start a new post.
//   npm run new -- "Why OSPF is stuck in EXSTART"   article, dated the next publish day
//   npm run new -- --note "Junos: commit confirmed"   field note, dated today
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'site.config.json'), 'utf8'));
const args = process.argv.slice(2);
const note = args.includes('--note');
const title = args.filter((a) => a !== '--note').join(' ').trim();
if (!title) {
  console.error('Usage: npm run new -- [--note] "Title of the post"');
  process.exit(1);
}
const pad = (n) => String(n).padStart(2, '0');
const d = new Date();
if (!note) {
  const want = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].indexOf(cfg.publishDay || 'Monday');
  while (d.getDay() !== want) d.setDate(d.getDate() + 1);
}
const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const slug = title.toLowerCase().replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-');
const dir = path.join(ROOT, 'content', note ? 'notes' : 'articles');
const file = path.join(dir, `${date}-${slug}.md`);
if (fs.existsSync(file)) {
  console.error(`Already exists: ${path.relative(ROOT, file)}`);
  process.exit(1);
}
const q = JSON.stringify(title);
const body = note
  ? `---\ntitle: ${q}\ntags: []\n---\nOne short paragraph, then the command.\n\n\`\`\`console\n$ \n\`\`\`\n`
  : `---\ntitle: ${q}\nsummary: One or two sentences: the problem and what the reader will be able to do afterwards.\ntags: []\ndraft: true\n---\nOpen with the symptom, the way it shows up in a ticket.\n\n## How it works\n\n## How to prove it\n\n\`\`\`console\nR1#show \n\`\`\`\n\n## The fix\n\n## Cheat sheet\n\n| What you see | What it means | What to do |\n|---|---|---|\n|  |  |  |\n`;
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(file, body);
console.log(`Created ${path.relative(ROOT, file)}${note ? '' : ` for ${cfg.publishDay} ${date} (draft: remove "draft: true" when it's ready)`}`);
