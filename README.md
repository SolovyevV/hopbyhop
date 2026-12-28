# ITNetLab

*Networks, hop by hop.* Published at https://itnetlab.com.

A personal site for a network engineer: a weekly article, short field notes, browser tools and cheat sheets. Markdown in, plain static HTML out. One small build script (`build.mjs`) and one dependency (`marked`).

## The concept

The site is a path you walk hop by hop, like a traceroute. The home page draws it that way: you → articles → notes → tools → cheat sheets → about.

| Section | What goes there | Cadence |
|---|---|---|
| **Articles** | One topic explained properly, with commands, output and configs. The thing people subscribe for. | Every Monday |
| **Field notes** | Small things worth keeping: a filter, a flag, a gotcha. Fill the gaps between articles without a deadline. | Whenever |
| **Tools** | Browser calculators: subnet (IPv4/IPv6), tunnel MTU/MSS, bandwidth-delay product. They bring people back and tie into articles. | Grows slowly |
| **Cheat sheets** | Reference tables with a filter: vendor commands, route preference, ports. | Updated as you learn |
| **About** | Who you are, what you write about, contact. Has a `show version` box built from the site's real numbers. | Rarely |

Article ideas that tend to work: a troubleshooting story told as symptom → proof → fix; "X explained for people who know Y"; a protocol detail with a capture; a lab you can reproduce; a review of a public outage.

## Writing

```sh
npm install                                   # once
npm run new -- "Why OSPF gets stuck in EXSTART"   # article, dated next Monday, starts as a draft
npm run new -- --note "Junos: commit confirmed"   # field note, dated today
npm run dev                                   # http://localhost:4321, rebuilds on save, shows drafts
```

Posts are Markdown files in `content/`. The file name sets the date and URL: `content/articles/2026-12-07-why-ospf-gets-stuck.md` becomes `/articles/why-ospf-gets-stuck/`.

```markdown
---
title: Why OSPF gets stuck in EXSTART
summary: One or two sentences shown in lists, the feed and link previews.
tags: [ospf, mtu]
draft: true
---
```

- Remove `draft: true` when it's ready.
- **Future-dated posts stay hidden** until a build runs on or after their date, so you can write ahead and schedule. The GitHub workflow rebuilds every Monday morning for exactly this.
- Use ` ```console ` for terminal sessions: prompts (`$ `, `R1#`, `user@mx1> `) are styled and the Copy button copies only the commands.
- Tables turn into cards on phones automatically.
- Link between pages with root paths like `/tools/mtu/`.
- Use documentation addresses (192.0.2.0/24, 198.51.100.0/24, 203.0.113.0/24, 2001:db8::/32) in examples.

## Make it yours

1. Edit `site.config.json`: site title, description, your domain in `url`, your email, the date the site went live in `since`, and your GitHub, LinkedIn or Mastodon links.
2. Set `"sampleNotice": false` once the starter content is replaced.
3. Rewrite `content/pages/about.md`, and replace or delete the sample articles, notes and cheat sheets.

## On the wire (news)

`/wire/` is network news collected automatically every 6 hours by the deploy workflow.

- **Sources** are in `content/wire/sources.json`: vendor security advisories, CISA's exploited-vulnerabilities list (network vendors only), releases, network blogs, new RFCs. Each source has a `kind` (its label) and a `filter`: `all`, `topic` (only networking items) or `vendor` (only items naming a vendor in the `vendors` list). Add or remove a source there.
- **Your controls** are in `content/wire/curation.json`: `pin` (shown at the top with your note, optionally `until` a date), `hide` (links never to show) and `add` (items of your own).
- **Weekly roundups** are Markdown files in `content/wire/`, named `YYYY-MM-DD-roundup.md`, published like articles: future dates stay hidden until the day.
- **AI summaries** are optional. Add a repository secret `ANTHROPIC_API_KEY` (Settings → Secrets and variables → Actions) and new items get a one-sentence summary, labelled "AI summary", written only from the publisher's own text. A repository variable `WIRE_AI_MODEL` picks the model (default `claude-opus-5-6`). Without the secret the step does nothing.
- `scripts/wire.mjs` does the collecting and keeps 45 days of items in `data/wire.json`, which the workflow stores on the `wire-data` branch between runs. `node scripts/wire.mjs --only <source id>` tests one source.
- The wire has its own feed, `/wire/feed.xml`, so article subscribers aren't flooded with headlines.

## Reading list

`/reading/` is curated links to guides, references, labs and Internet data on other sites, kept in `content/reading.json`. Every Monday `scripts/check-links.mjs` checks them; a link that is gone (404, 410, site no longer exists) is left off the page until fixed.

## Deploying

`npm run build` writes the finished site to `dist/`. Any static host works.

- **GitHub Pages** (free for public repositories): push to a repository, then Settings → Pages → Source: GitHub Actions. The included workflow builds on every push, every 6 hours (for On the wire) and every Monday.
  For your own domain, enter it under Settings → Pages → Custom domain (with an Actions workflow a `CNAME` file is ignored), add a DNS record `CNAME <subdomain> → <your-github-username>.github.io`, wait for the certificate, then tick Enforce HTTPS. Set the same address as `url` in `site.config.json`.
  A Pages site has one custom domain. To make a second name an alias, redirect it (301) to the main one at your DNS provider, for example with a Cloudflare redirect rule.
- **Cloudflare Pages or Netlify**: connect the repository, build command `npm run build`, output directory `dist`. Add a weekly scheduled build (a deploy hook called from a cron) if you want scheduled posts.

`npm run preview` builds with relative links so `dist/index.html` opens straight from disk.

## Files

```
build.mjs              the whole build: Markdown, pages, RSS, sitemap
lib/layout.mjs         page shell, header, footer, icons
lib/pages.mjs          home, lists, article, notes, cheat sheets, reading list, about, 404
lib/wire.mjs           On the wire: news page, home strip, roundups
lib/tools.mjs          tool page markup
static/assets/         site.css, site.js and one script per tool
content/               articles, notes, cheat sheets, pages, reading.json
content/wire/          news sources, your pins and hides, weekly roundups
scripts/wire.mjs       collects the news (every 6 hours in CI)
scripts/wire-ai.mjs    optional AI summaries for new items
scripts/check-links.mjs  checks the Reading list links
scripts/new.mjs        scaffolds a post
scripts/serve.mjs      local preview server
```

## Next ideas

- **Labs**: a section where each post ships a containerlab topology and configs to reproduce it.
- **Email newsletter**: point an RSS-to-email service (Buttondown, for example) at `/feed.xml`.
- **Search**: a small client-side index built from titles and tags once there are 30+ posts.
- **Talks and resume** pages, and a **homelab** page with a topology diagram.
- Self-host the IBM Plex fonts if you'd rather not load them from Google.
