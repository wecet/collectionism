/* Bundled catalogues: real product shots of Johnnie Walker and Jack Daniel's, album covers, and football shirts.
   Pictures live in sprite sheets inside the artifact; an item points at its picture with a short ref such as "a:1234".
   Also: the type-ahead used by every "add" dialog. */
(() => {
  const { e } = C;
  /* Sheet geometry per kind. Covers have a big sheet for display and a small one for type-ahead rows. */
  const SHEETS = {
    a: { cw: 150, ch: 150, cols: 10, rows: 10, dir: 'img/a/' },
    at: { cw: 48, ch: 48, cols: 32, rows: 32, dir: 'img/at/' },
    w: { cw: 120, ch: 300, cols: 10, rows: 4, dir: 'img/w/' },
    kf: { cw: 160, ch: 180, cols: 10, rows: 10, dir: 'img/kf/' },
    kb: { cw: 160, ch: 180, cols: 10, rows: 10, dir: 'img/kb/' },
    b: { cw: 120, ch: 180, cols: 10, rows: 10, dir: 'img/b/' },
    bt: { cw: 40, ch: 60, cols: 25, rows: 20, dir: 'img/bt/' },
  };
  const where = (kind, x) => {
    const s = SHEETS[kind], per = s.cols * s.rows, sheet = Math.floor(x / per), cell = x % per;
    return { s, url: `${s.dir}${sheet}.webp`, col: cell % s.cols, row: Math.floor(cell / s.cols) };
  };
  /* A sheet that is not there (a copy of the app without the catalogue pictures) counts as no picture,
     so everything falls back to its drawn bottle, sleeve, cover or shirt. */
  const missing = new Set();
  Object.keys(SHEETS).forEach(k => { const im = new Image(); im.onerror = () => { missing.add(k); C.renderSoon?.(); C.mod?.home?.dirty?.(); }; im.src = `${SHEETS[k].dir}0.webp`; });
  const parse = ref => { const m = /^(a|at|w|kf|kb|b|bt):(\d+)$/.exec(String(ref || '')); return m && !missing.has(m[1]) ? [m[1], +m[2]] : null; };
  C.spriteOk = ref => !!parse(ref);

  /* HTML: a box filled with one cell of a sheet. The box keeps the cell's shape. */
  C.sprite = (ref, cls = '', style = '') => {
    const p = parse(ref); if (!p) return '';
    const { s, url, col, row } = where(...p);
    const bx = s.cols > 1 ? col / (s.cols - 1) * 100 : 0, by = s.rows > 1 ? row / (s.rows - 1) * 100 : 0;
    return `<span class="spr ${cls}" style="background-image:url('${url}');background-size:${s.cols * 100}% ${s.rows * 100}%;background-position:${bx.toFixed(4)}% ${by.toFixed(4)}%;aspect-ratio:${s.cw}/${s.ch};${style}" aria-hidden="true"></span>`;
  };
  /* SVG: a nested viewport cropped to one cell, sitting in the box x,y,w,h, bottom-centred. */
  C.spriteSvg = (ref, x, y, w, h, align = 'xMidYMax') => {
    const p = parse(ref); if (!p) return '';
    const { s, url, col, row } = where(...p);
    return `<svg x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" viewBox="${col * s.cw} ${row * s.ch} ${s.cw} ${s.ch}" preserveAspectRatio="${align} meet"><image href="${url}" width="${s.cols * s.cw}" height="${s.rows * s.ch}"/></svg>`;
  };
  C.albumThumb = x => C.sprite(`at:${x}`, 'thumb');
  C.bookThumb = x => C.sprite(`bt:${x}`, 'bthumb');

  /* ---------- loading ---------- */
  const cat = { whisky: null, albums: null, kits: null, books: null };
  const loading = {};
  C.cat = cat;
  C.loadCat = name => loading[name] ||= fetch(`data/${name}.json`).then(r => r.ok ? r.json() : []).catch(() => []).then(data => {
    const list = Array.isArray(data) ? data : data.kits || [];
    if (name === 'whisky') list.forEach(it => { it.r = it.x == null ? '' : `w:${it.x}`; });
    if (data.teams) cat.teams = data.teams.map(t => ({ t, _s: norm(t) }));
    cat[name] = list; index(name, list); return list;
  });
  /* "2020-21" → "20/21", "1999-01" → "99/01"; single years stay as they are. */
  C.shortSeason = s => { const m = /^(\d{4})-(\d{2})$/.exec(s || ''); return m ? `${m[1].slice(2)}/${m[2]}` : s || ''; };

  /* ---------- matching ---------- */
  const norm = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/&/g, ' and ').replace(/\b(the|a|an)\b/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
  C.norm = norm;
  const idx = {};
  function index(name, list) {
    if (name === 'albums') {
      const byKey = new Map(), byDiscogs = new Map();
      list.forEach(it => { it._k = `${norm(it.a)}|${norm(it.t)}`; it._s = `${norm(it.a)} ${norm(it.t)}`; byKey.set(it._k, it); if (it.d) byDiscogs.set(String(it.d), it); });
      idx.albums = { byKey, byDiscogs };
    } else if (name === 'whisky') {
      list.forEach(it => { it._s = norm(`${it.n} ${it.l || ''} ${it.e || ''} ${it.s || ''} ${it.set || ''} ${it.f || ''} ${it.br || ''} ${it.y || ''}`); });
    } else if (name === 'books') {
      const byKey = new Map();
      list.forEach(it => { it._s = norm(`${it.t} ${it.a}`); byKey.set(`${bookKey(it.t)}|${norm(it.a).split(' ').pop()}`, it); if (!byKey.has(bookKey(it.t))) byKey.set(bookKey(it.t), it); });
      idx.books = { byKey };
    } else if (name === 'kits') {
      list.forEach(it => { it._s = norm(`${it.t} ${it.s} ${it.v} ${it.m || ''} ${seasonWords(it.s)}`); });
    }
  }
  /* "2020-21" is also searchable as "20/21" and "2020/21". */
  function seasonWords(s) { const m = /^(\d{4})-(\d{2})$/.exec(s || ''); return m ? `${m[1].slice(2)} ${m[2]} ${m[1]} ${m[1].slice(2)}${m[2]}` : ''; }

  /* Score a list against a query: every query word must start a word in the item (prefix match). */
  C.searchCat = (list, q, n = 8) => {
    const words = norm(q).split(' ').filter(Boolean); if (!words.length || !list) return [];
    const out = [];
    for (const it of list) {
      const s = ` ${it._s} `; let score = 0, ok = true;
      for (const w of words) { const i = s.indexOf(` ${w}`); if (i < 0) { ok = false; break; } score += i === 0 ? 3 : 1; if (s.includes(` ${w} `)) score += 1; }
      if (ok) out.push([score - (it.p || 0) * 1e-6 - s.length * .002, it]);
      if (out.length > 4000) break;
    }
    return out.sort((a, b) => b[0] - a[0]).slice(0, n).map(x => x[1]);
  };
  /* Books match on the title without its subtitle or series, plus the author's surname. */
  const bookKey = t => norm(String(t || '').replace(/\s*[:(\[].*$/, ''));
  C.bookKey = bookKey;
  C.bookFor = (title, author) => {
    const ix = idx.books; if (!ix || !title) return null;
    const sur = norm(author).split(' ').pop();
    return ix.byKey.get(`${bookKey(title)}|${sur}`) || (sur ? null : ix.byKey.get(bookKey(title))) || null;
  };
  /* Editions of each catalogue book: {x: [[publisher, year, format, pages, isbn13], ...]}, loaded only when adding a book. */
  let editions = null, byIsbn = null;
  C.isbn13 = s => {
    const d = String(s || '').replace(/[^\dXx]/g, '').toUpperCase();
    if (d.length === 13) return d;
    if (d.length !== 10) return '';
    const b = `978${d.slice(0, 9)}`;
    const sum = [...b].reduce((t, c, i) => t + (+c) * (i % 2 ? 3 : 1), 0);
    return b + ((10 - sum % 10) % 10);
  };
  C.loadEditions = () => editions ? Promise.resolve(editions) : fetch('data/editions.json').then(r => r.ok ? r.json() : {}).catch(() => ({})).then(d => {
    editions = d; byIsbn = new Map();
    for (const [x, list] of Object.entries(d)) list.forEach(ed => { if (ed[4]) byIsbn.set(ed[4], [+x, ed]); });
    return d;
  });
  C.editionsFor = x => (editions && editions[x]) || [];
  C.findIsbn = code => { const k = C.isbn13(code); return (k && byIsbn?.get(k)) || null; };
  C.albumFor = (artist, title, discogs) => {
    const ix = idx.albums; if (!ix) return null;
    if (discogs && ix.byDiscogs.get(String(discogs))) return ix.byDiscogs.get(String(discogs));
    return ix.byKey.get(`${norm(artist)}|${norm(title)}`) || null;
  };
  /* Best catalogue picture for a bottle the owner typed in by hand. */
  C.whiskyFor = it => {
    if (!cat.whisky) return null;
    const STOP = ['johnnie', 'walker', 'jack', 'daniel', 'daniels', 's', 'whisky', 'whiskey', 'tennessee', 'blended', 'scotch', 'and', 'x', 'john', 'sons'];
    const words = [...new Set(norm(`${it.name || ''} ${it.line || ''} ${it.edition || ''}`).split(' ').filter(w => w.length > 1 && !STOP.includes(w)))];
    const brand = C.brandOf(it);
    let best = null, bs = 0;
    for (const c of cat.whisky) {
      if (brand !== 'other' && c.b !== brand) continue;
      if (!c.r) continue;
      const s = ` ${c._s} `; let sc = 0;
      for (const w of words) if (s.includes(` ${w} `)) sc += w.length > 3 ? 2 : 1;
      if (sc < 2) continue;
      /* Words in the catalogue name that the bottle doesn't have mean a different edition. */
      const extra = norm(c.n).split(' ').filter(w => w.length > 1 && !STOP.includes(w) && !words.includes(w)).length;
      sc -= extra * .5;
      if (/can|cocktail/.test(it.format || '') === /can|cocktail/.test(c.f || '')) sc += .5;
      if ((it.size || '') === (c.s || '')) sc += .1;
      if (sc > bs) { bs = sc; best = c; }
    }
    return bs >= 1.5 ? best : null;
  };

  /* The photographed catalogue shirt for a kit typed in by name (same team, season and kit). */
  C.kitFor = k => {
    if (!cat.kits || !k.team) return null;
    const t = norm(k.team), s = C.shortSeason(k.season), v = String(k.variant || 'Home').toLowerCase();
    return cat.kits.find(c => norm(c.t) === t && C.shortSeason(c.s) === s && c.v.toLowerCase() === v) || null;
  };
  /* A catalogue bottle as the add form expects it. */
  C.fromWhiskyCat = c => {
    const brand = c.b === 'jd' ? "Jack Daniel's" : c.b === 'jw' ? 'Johnnie Walker' : 'Other';
    const line = String(c.l || c.n).replace(/^(johnnie walker|jack daniel'?s)\s*/i, '').trim();
    return { brand, line, name: c.n, size: c.s || '', ml: C.ml({ size: c.s }), format: c.f || 'bottle', edition: c.e || '', series: c.set || null, year: c.y || null, abv: c.a ?? null, art: c.r, labelColor: c.lc || '', accentColor: c.ac || '', maker: c.br || '', confidence: 1 };
  };

  /* Kit suggestions: photographed shirts from the catalogue first, then "Team Season Variant" built from the team list. */
  C.kitSuggest = q => {
    const words = String(q).toLowerCase().split(/\s+/).filter(Boolean);
    let season = '', variant = '';
    const rest = [];
    for (const w of words) {
      let m;
      if ((m = /^(\d{2})\/(\d{2})$/.exec(w))) season = `${m[1]}/${m[2]}`;
      else if ((m = /^(\d{4})[-/](\d{2,4})$/.exec(w))) season = `${m[1].slice(2)}/${m[2].slice(-2)}`;
      else if ((m = /^(19|20)\d{2}$/.exec(w))) season = w;
      else if (/^(home|away|third|gk|goalkeeper|keeper|fourth|special|training)$/.test(w)) variant = { gk: 'Goalkeeper', keeper: 'Goalkeeper' }[w] || w[0].toUpperCase() + w.slice(1);
      else rest.push(w);
    }
    const fromCat = C.searchCat(cat.kits, q, 5).map(k => ({ ...k, s: C.shortSeason(k.s), cat: true }));
    const out = [...fromCat];
    if (rest.length && cat.teams) {
      const teams = C.searchCat(cat.teams, rest.join(' '), 3);
      for (const t of teams) for (const v of variant ? [variant] : ['Home', 'Away', 'Third']) {
        if (out.length >= 9) break;
        if (out.some(o => o.t === t.t && o.v === v && (!season || o.s === season))) continue;
        out.push({ t: t.t, s: season, v, gen: true });
      }
    }
    return out.slice(0, 9);
  };

  /* ---------- type-ahead ---------- */
  /* Attach to an <input>. source(q) returns items (sync or async); row(item) returns markup; pick(item) is called on choice. */
  C.typeahead = (input, { source, row, pick, empty = '' }) => {
    const box = document.createElement('div');
    box.className = 'ta'; box.setAttribute('role', 'listbox'); box.id = `ta${Math.random().toString(36).slice(2, 8)}`;
    input.setAttribute('role', 'combobox'); input.setAttribute('aria-autocomplete', 'list'); input.setAttribute('aria-expanded', 'false'); input.setAttribute('aria-controls', box.id);
    input.closest('.ta-wrap')?.append(box) || input.after(box);
    let items = [], active = -1, seq = 0;
    const close = () => { box.innerHTML = ''; box.hidden = true; input.setAttribute('aria-expanded', 'false'); active = -1; };
    const paint = () => {
      box.hidden = !items.length && !empty;
      box.innerHTML = items.length ? items.map((it, i) => `<button type="button" role="option" class="ta-row" data-i="${i}" aria-selected="${i === active}">${row(it)}</button>`).join('') : (input.value.trim() && empty ? `<div class="ta-empty">${empty}</div>` : '');
      if (!input.value.trim()) box.hidden = true;
      input.setAttribute('aria-expanded', String(!box.hidden));
      box.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
    };
    const run = async () => {
      const q = input.value.trim(), my = ++seq;
      if (!q) { items = []; close(); return; }
      const r = await source(q); if (my !== seq) return;
      items = r || []; active = items.length ? 0 : -1; paint();
    };
    let t; input.addEventListener('input', () => { clearTimeout(t); t = setTimeout(run, 90); });
    input.addEventListener('focus', () => { if (input.value.trim()) run(); });
    input.addEventListener('keydown', ev => {
      if (box.hidden) return;
      if (ev.key === 'ArrowDown') { ev.preventDefault(); active = Math.min(items.length - 1, active + 1); paint(); }
      else if (ev.key === 'ArrowUp') { ev.preventDefault(); active = Math.max(0, active - 1); paint(); }
      else if (ev.key === 'Enter' && active >= 0 && items[active]) { ev.preventDefault(); const it = items[active]; close(); pick(it); }
      else if (ev.key === 'Escape') { ev.stopPropagation(); close(); }
    });
    box.addEventListener('mousedown', ev => ev.preventDefault());
    box.addEventListener('click', ev => { const b = ev.target.closest('.ta-row'); if (!b) return; const it = items[+b.dataset.i]; close(); pick(it); });
    input.addEventListener('blur', () => setTimeout(close, 150));
    close();
    return { close, refresh: run };
  };
})();
