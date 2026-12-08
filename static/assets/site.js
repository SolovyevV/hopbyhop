// Small enhancements shared by every page. The site works without them.
{
  const flash = (b, text) => {
    if (!b.dataset.label) b.dataset.label = b.textContent;
    b.textContent = text;
    clearTimeout(b._t);
    b._t = setTimeout(() => { b.textContent = b.dataset.label; }, 1400);
  };

  // Copy buttons: any element with data-copy.
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-copy]');
    if (!b) return;
    try {
      await navigator.clipboard.writeText(b.dataset.copy);
      flash(b, 'Copied');
    } catch {
      flash(b, 'Copy blocked');
    }
  });

  // Tables in prose become label/value cards on phones.
  for (const t of document.querySelectorAll('.prose table')) {
    const heads = [...t.querySelectorAll('thead th')].map((th) => th.textContent.trim());
    if (heads.length < 2) continue;
    t.classList.add('stk');
    for (const tr of t.querySelectorAll('tbody tr')) [...tr.cells].forEach((td, i) => { td.dataset.l = heads[i] || ''; });
  }

  // Tag filter on the article index.
  const chips = [...document.querySelectorAll('[data-filter]')];
  if (chips.length) {
    const items = [...document.querySelectorAll('.post[data-tags]')];
    const years = [...document.querySelectorAll('[data-year]')];
    const count = document.getElementById('count');
    const set = (tag) => {
      chips.forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.filter === tag)));
      items.forEach((i) => { i.hidden = !!tag && !i.dataset.tags.split(' ').includes(tag); });
      years.forEach((y) => { y.hidden = !y.querySelector('.post:not([hidden])'); });
      const n = items.filter((i) => !i.hidden).length;
      if (count) count.textContent = `${n} article${n === 1 ? '' : 's'}${tag ? ` tagged ${tag}` : ''}`;
    };
    chips.forEach((c) => c.addEventListener('click', () => {
      set(c.dataset.filter);
      try { history.replaceState(null, '', c.dataset.filter ? `#tag-${c.dataset.filter}` : location.pathname + location.search); } catch { /* sandboxed */ }
    }));
    const fromHash = () => {
      const m = location.hash.match(/^#tag-([\w-]+)$/);
      if (m && chips.some((c) => c.dataset.filter === m[1])) set(m[1]);
    };
    fromHash();
    addEventListener('hashchange', fromHash);
  }

  // Row filter on cheat sheets.
  const q = document.getElementById('filter');
  if (q) {
    const rows = [...document.querySelectorAll('.prose tbody tr')];
    const out = document.getElementById('filter-count');
    const run = () => {
      const terms = q.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
      let n = 0;
      rows.forEach((r) => {
        const text = r.textContent.toLowerCase();
        const hit = terms.every((t) => text.includes(t));
        r.hidden = !hit;
        if (hit) n++;
      });
      document.querySelectorAll('.prose .scroll').forEach((s) => { s.hidden = !s.querySelector('tbody tr:not([hidden])'); });
      out.textContent = terms.length ? `${n} of ${rows.length} rows` : `${rows.length} rows`;
    };
    q.addEventListener('input', run);
    run();
  }

  // 404: show the path that was asked for, with the caret under it.
  const bad = document.getElementById('badpath');
  if (bad && location.pathname && !/404\.html$/.test(location.pathname)) {
    bad.textContent = location.pathname;
  }
  const caret = document.getElementById('caret');
  if (caret) caret.textContent = `${' '.repeat('hop#show page '.length)}^`;
}
