/* The things every room shares: sound (off until you turn it on), the ⌘K finder, the line under each room's title,
   ghosted empty rooms, quick actions on a phone, and showing the collection to someone else. */
(() => {
  const { e, $, $$ } = C;

  /* ---------- sound: synthesised, so nothing to download; off by default ---------- */
  let ctx = null, on = false;
  try { on = localStorage.getItem('collectionism:sound') === 'on'; } catch {}
  const noise = (len = 1) => { const b = ctx.createBuffer(1, ctx.sampleRate * len, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; };
  const env = (g, t, a, peak, dur) => { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + dur); };
  const SFX = {
    /* the needle finding the groove */
    crackle(t) {
      const len = 1.6, b = ctx.createBuffer(1, ctx.sampleRate * len, ctx.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() < .0016 ? (Math.random() - .5) * 1.6 : 0) + (Math.random() - .5) * .035;
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = b; f.type = 'bandpass'; f.frequency.value = 2400; f.Q.value = .5;
      env(g, t, .05, .55, len); s.connect(f).connect(g).connect(ctx.destination); s.start(t);
    },
    cork(t) {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(620, t); o.frequency.exponentialRampToValueAtTime(170, t + .07); env(g, t, .004, .5, .12); o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + .14);
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), h = ctx.createGain(); s.buffer = noise(.1); f.type = 'highpass'; f.frequency.value = 1800; env(h, t, .002, .25, .06); s.connect(f).connect(h).connect(ctx.destination); s.start(t);
    },
    page(t) {
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise(.4); f.type = 'bandpass'; f.Q.value = .8;
      f.frequency.setValueAtTime(700, t); f.frequency.exponentialRampToValueAtTime(3800, t + .28); env(g, t, .06, .32, .34); s.connect(f).connect(g).connect(ctx.destination); s.start(t);
    },
    scratch(t) {
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain();
      s.buffer = noise(.5); f.type = 'highpass'; f.frequency.value = 2600; lfo.frequency.value = 22; lg.gain.value = .12; lfo.connect(lg).connect(g.gain);
      env(g, t, .02, .18, .45); s.connect(f).connect(g).connect(ctx.destination); s.start(t); lfo.start(t); lfo.stop(t + .5);
    },
    clink(t) {
      [2300, 3420, 5150].forEach((fq, i) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = fq * (1 + (Math.random() - .5) * .01); env(g, t, .002, .16 / (i + 1), .7 - i * .15); o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + .8); });
    },
    flip(t) { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise(.12); f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 1.2; env(g, t, .004, .3, .09); s.connect(f).connect(g).connect(ctx.destination); s.start(t); },
    thud(t) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(60, t + .12); env(g, t, .004, .35, .18); o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + .2); },
  };
  C.sfx = name => {
    if (!on || !SFX[name]) return;
    try { ctx ||= new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume(); SFX[name](ctx.currentTime + .01); } catch {}
  };
  const side = $('#side');
  side.querySelector('.savenote').insertAdjacentHTML('beforebegin', `<div class="sidetools" role="group" aria-label="Settings">
    <button class="link" id="find" aria-keyshortcuts="Meta+K Control+K">Find anything <kbd>${/Mac|iP/.test(navigator.platform) ? '⌘' : 'Ctrl '}K</kbd></button>
    <button class="link" id="sound" aria-pressed="${on}">Sound ${on ? 'on' : 'off'}</button>
    <button class="link" id="share">Show it to someone</button></div>`);
  $('#sound').onclick = () => { on = !on; try { localStorage.setItem('collectionism:sound', on ? 'on' : 'off'); } catch {} $('#sound').textContent = `Sound ${on ? 'on' : 'off'}`; $('#sound').setAttribute('aria-pressed', String(on)); C.sfx('clink'); };

  /* ---------- the finder ---------- */
  const ROOMS = [['home', 'Living room'], ['whiskey', 'Whisky cabinet'], ['vinyl', 'Record rack'], ['books', 'Library'], ['atlas', 'Atlas'], ['wardrobe', 'Wardrobe'], ['milestones', 'Milestones'], ['ledgers', 'Ledgers']];
  const ACTIONS = [
    ['Add a bottle', 'whiskey', () => C.addWhiskey()], ['Add a record', 'vinyl', () => C.addVinyl()], ['Add a book', 'books', () => C.addBook()],
    ['Scan a book barcode', 'books', () => C.addBook({ scan: true })], ['Log a visit', 'atlas', () => C.logVisit?.()], ['Add a kit', 'wardrobe', () => C.addKit()],
    ['Year in review', 'ledgers', () => C.yearInReview?.()],
  ];
  function index() {
    const out = [];
    const push = (kind, view, id, title, sub, hay) => out.push({ kind, view, id, title, sub, hay: `${title} ${sub} ${hay || ''}`.toLowerCase() });
    C.list('whiskey').forEach(w => push('Bottle', 'whiskey', w.id, w.name, [w.line, C.sizeLabel?.(w)].filter(Boolean).join(' · '), w.edition));
    C.list('vinyl').forEach(v => push('Record', 'vinyl', v.id, v.title, [v.artist, v.year].filter(Boolean).join(' · '), `${v.label || ''} ${v.genre || ''}`));
    C.list('book').forEach(b => push('Book', 'books', b.id, b.title, [b.author, b.year].filter(Boolean).join(' · '), `${b.publisher || ''} ${b.series || ''} ${b.isbn || ''}`));
    C.list('kit').forEach(k => push('Kit', 'wardrobe', k.id, C.kitLabel?.(k) || k.team, k.season || '', `${k.player || ''}`));
    const seen = new Set();
    C.list('trip').forEach(t => { if (seen.has(t.country)) return; seen.add(t.country); push('Country', 'atlas', t.country, t.name, C.plural(C.list('trip').filter(x => x.country === t.country).length, 'visit')); });
    C.list('place').forEach(p => push(p.type === 'city' ? 'City' : 'Region', 'atlas', p.id, p.name, C.list('trip').find(t => t.country === p.country)?.name || ''));
    return out;
  }
  function score(it, q) {
    const t = it.title.toLowerCase();
    if (t === q) return 100; if (t.startsWith(q)) return 80; if (t.split(/\s+/).some(w => w.startsWith(q))) return 60;
    return q.split(/\s+/).every(w => it.hay.includes(w)) ? 30 : 0;
  }
  C.openItem = (view, id) => { if (C.view !== view) C.go(view); setTimeout(() => C.mod[view]?.open?.(id), C.view === view ? 0 : 320); };
  function finder() {
    const items = index();
    const b = C.open(`<div class="finder"><input id="fq" class="search" type="search" placeholder="A title, an artist, an author, a country…" aria-label="Find anything" autocomplete="off"><ul id="fr" role="listbox"></ul><p class="fine">↑ ↓ to move · Enter to open · Esc to close</p></div>`);
    b.closest('dialog').classList.add('top');
    const q = b.querySelector('#fq'), list = b.querySelector('#fr'); let sel = 0, rows = [];
    const draw = () => {
      const s = q.value.trim().toLowerCase();
      if (!s) rows = [...ROOMS.filter(([v]) => !C.onlyRoom || v === C.onlyRoom).map(([v, n]) => ({ kind: 'Room', title: n, go: v })), ...(C.readOnly ? [] : ACTIONS.map(([n, v, fn]) => ({ kind: 'Do', title: n, go: v, fn })))];
      else rows = [...ROOMS.filter(([, n]) => n.toLowerCase().includes(s)).map(([v, n]) => ({ kind: 'Room', title: n, go: v })), ...items.map(it => [it, score(it, s)]).filter(([, n]) => n).sort((a, b) => b[1] - a[1]).slice(0, 30).map(([it]) => it)];
      if (C.onlyRoom) rows = rows.filter(r => (r.view || r.go) === C.onlyRoom);
      sel = Math.min(sel, Math.max(0, rows.length - 1));
      list.innerHTML = rows.length ? rows.map((r, i) => `<li role="option" data-i="${i}" aria-selected="${i === sel}"><i>${e(r.kind)}</i><b>${e(r.title)}</b>${r.sub ? `<span>${e(r.sub)}</span>` : ''}</li>`).join('') : '<li class="none">Nothing by that name in the collection.</li>';
      list.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' });
    };
    const go = i => { const r = rows[i]; if (!r) return; C.close(); if (r.fn) { if (C.view !== r.go) C.go(r.go); setTimeout(r.fn, 300); } else if (r.go) C.go(r.go); else C.openItem(r.view, r.id); };
    q.addEventListener('input', () => { sel = 0; draw(); });
    q.addEventListener('keydown', ev => {
      if (ev.key === 'ArrowDown') { ev.preventDefault(); sel = Math.min(rows.length - 1, sel + 1); draw(); }
      else if (ev.key === 'ArrowUp') { ev.preventDefault(); sel = Math.max(0, sel - 1); draw(); }
      else if (ev.key === 'Enter') { ev.preventDefault(); go(sel); }
    });
    list.addEventListener('click', ev => { const li = ev.target.closest('[data-i]'); if (li) go(+li.dataset.i); });
    draw(); q.focus();
  }
  C.finder = finder;
  $('#find').onclick = finder;
  addEventListener('keydown', ev => { if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === 'k') { ev.preventDefault(); if (C.dlgOpen()) C.close(); finder(); } });
  $('#menu').insertAdjacentHTML('afterend', '<button class="findbtn" id="findm" aria-label="Find anything"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/></svg></button>');
  $('#findm').onclick = finder;

  /* ---------- a line under each title, drawn from what is in the room ---------- */
  const quip = (v, text) => { let el = $(`#q-${v}`); if (!el) { const h = $(`#v-${v} .vhead h1`); if (!h) return; h.insertAdjacentHTML('afterend', `<p class="quip" id="q-${v}"></p>`); el = $(`#q-${v}`); } el.textContent = text; el.hidden = !text; };
  const newest = list => list.filter(x => x.added).sort((a, b) => String(b.added).localeCompare(String(a.added)))[0];
  const LINES = {
    whiskey: () => { const w = newest(C.list('whiskey')); return w ? `Newest on the shelf: ${w.name}, ${C.ago(w.added)}.` : ''; },
    vinyl: () => {
      const all = C.list('vinyl'), np = C.get(C.meta().nowPlaying);
      if (np) return `On the turntable: ${np.title}, by ${np.artist}.`;
      const last = all.map(v => [v, (v.plays || []).at(-1)]).filter(x => x[1]).sort((a, b) => b[1].localeCompare(a[1]))[0];
      if (last) return `Last played: ${last[0].title}, ${C.ago(last[1])}.`;
      const v = newest(all); return v ? `Last added: ${v.title}, ${C.ago(v.added)}.` : '';
    },
    books: () => {
      const all = C.list('book'), now = all.filter(b => b.status === 'reading');
      if (now.length) { const b = now[0]; return `Reading now: ${b.title}${b.page && b.pages ? `, page ${b.page} of ${b.pages}` : ''}${now.length > 1 ? `, and ${C.plural(now.length - 1, 'other')}` : ''}.`; }
      const f = all.filter(b => b.finished).sort((a, b) => b.finished.localeCompare(a.finished))[0];
      if (f) return `Last finished: ${f.title}, ${C.ago(f.finished)}.`;
      const b = newest(all); return b ? `Last added: ${b.title}, ${C.ago(b.added)}.` : '';
    },
    atlas: () => { const t = C.list('trip').filter(t => !t.lived).sort((a, b) => String(b.date).localeCompare(String(a.date)))[0]; return t ? `Last away: ${t.name}, ${C.fmtMonth?.(t.date) || t.date}${t.note ? ` (${t.note.toLowerCase()})` : ''}.` : ''; },
    wardrobe: () => { const k = newest(C.list('kit')); return k ? `Last hung: ${C.kitLabel?.(k) || k.team}, ${C.ago(k.added)}.` : ''; },
  };
  C.afterRender = () => { const f = LINES[C.view]; if (f) quip(C.view, f()); };

  /* ---------- empty rooms: ghosted outlines of what could go there ---------- */
  C.ghost = (kind, text, label, fn) => {
    const shapes = {
      book: Array.from({ length: 14 }, (_, i) => `<i style="width:${18 + (i * 37 % 26)}px;height:${150 + (i * 53 % 50)}px"></i>`).join(''),
      vinyl: Array.from({ length: 4 }, () => '<i class="sq"></i>').join(''),
      whiskey: Array.from({ length: 5 }, (_, i) => `<i class="btl" style="height:${130 + (i * 31 % 50)}px"></i>`).join(''),
      kit: '<i class="shirt"></i><i class="shirt"></i><i class="shirt"></i>',
    }[kind] || '';
    const id = C.id('g');
    setTimeout(() => { const b = document.getElementById(id); if (b) b.onclick = fn; });
    return `<div class="ghostroom ${kind}"><div class="ghosts" aria-hidden="true">${shapes}</div><p>${text}</p>${C.readOnly ? '' : `<button class="btn" id="${id}">${e(label)}</button>`}</div>`;
  };

  /* ---------- quick actions on a phone ---------- */
  document.body.insertAdjacentHTML('beforeend', `<div class="fab" id="fab"><button class="fabbtn" aria-expanded="false" aria-label="Quick add">+</button><div class="fabmenu" hidden>
    <button data-q="scan">Scan a book</button><button data-q="visit">Log a visit</button><button data-q="record">Add a record</button><button data-q="bottle">Add a bottle</button><button data-q="kit">Add a kit</button></div></div>`);
  const fab = $('#fab'), fm = fab.querySelector('.fabmenu');
  fab.querySelector('.fabbtn').onclick = () => { fm.hidden = !fm.hidden; fab.querySelector('.fabbtn').setAttribute('aria-expanded', String(!fm.hidden)); };
  fm.onclick = ev => {
    const q = ev.target.closest('[data-q]')?.dataset.q; if (!q) return; fm.hidden = true;
    const [view, fn] = { scan: ['books', () => C.addBook({ scan: true })], visit: ['atlas', () => C.logVisit?.()], record: ['vinyl', () => C.addVinyl()], bottle: ['whiskey', () => C.addWhiskey()], kit: ['wardrobe', () => C.addKit()] }[q];
    if (C.view !== view) C.go(view); setTimeout(fn, 320);
  };

  /* ---------- showing it to someone ---------- */
  const NAMES = Object.fromEntries(ROOMS);
  $('#share').onclick = () => {
    const cur = C.meta().share?.room || '';
    const b = C.open(`${C.head('Show it to someone', 'Visitors look; only you can change anything.')}
      <p>Share this page from Claude's <b>Share</b> menu. Anyone you share it with sees your collection read-only: no add, edit or remove buttons, and nothing they do is saved.</p>
      <div class="field"><span>When a visitor opens it, they see</span><div class="visits" role="radiogroup">
        <label><input type="radio" name="sr" value=""${!cur ? ' checked' : ''}><span>The whole house</span></label>
        ${ROOMS.filter(([v]) => v !== 'home').map(([v, n]) => `<label><input type="radio" name="sr" value="${v}"${cur === v ? ' checked' : ''}><span>Only the ${e(n.toLowerCase())}</span></label>`).join('')}</div></div>
      <p class="fine">Showing one room hides the others from a visitor's view, but it is not a lock: the whole collection is still stored in this page, so share it only with people you would show the house to.</p>
      <div class="actions"><button class="btn" data-save>Save</button></div>`);
    b.querySelector('[data-save]').onclick = async () => { const room = b.querySelector('[name=sr]:checked').value; await C.save('meta', { ...C.meta(), kind: 'meta', share: room ? { room } : null }); C.close(); C.toast('Saved', room ? `Visitors will see only the ${NAMES[room].toLowerCase()}.` : 'Visitors will see the whole house.'); };
  };
  /* Who is looking: the owner, or a visitor the page was shared with. */
  (async () => {
    const user = window.claude?.use ? await window.claude.use('user').catch(() => null) : null;
    if (!user) return;
    const owner = await user.isOwner().catch(() => true);
    if (owner !== false) return;
    C.readOnly = true; document.body.classList.add('ro');
    const apply = () => { const r = C.meta().share?.room; C.onlyRoom = r && NAMES[r] ? r : null; document.body.classList.toggle('one', !!C.onlyRoom); $$('.nav a, .pnav a').forEach(a => { a.hidden = !!C.onlyRoom && a.dataset.go !== C.onlyRoom; }); C.route(); };
    const prev = C.afterLoad; C.afterLoad = () => { prev?.(); apply(); }; apply();
  })();
})();

/* The profile button at the foot of the sidebar: rank and xp, opening upward onto milestones, ledgers and settings. */
(() => {
  const btn = document.getElementById('pbtn'), menu = document.getElementById('pmenu');
  if (!btn || !menu) return;
  const set = open => {
    menu.hidden = !open; btn.setAttribute('aria-expanded', String(open));
    if (open) menu.querySelector('a:not([hidden]), button')?.focus();
  };
  C.profileMenu = set;
  btn.addEventListener('click', () => set(menu.hidden));
  document.addEventListener('click', ev => { if (!menu.hidden && !ev.target.closest?.('#profile')) set(false); });
  menu.addEventListener('keydown', ev => { if (ev.key === 'Escape') { ev.stopPropagation(); set(false); btn.focus(); } });
  /* Settings that open a dialog close the menu behind them. */
  menu.addEventListener('click', ev => { if (ev.target.closest('#find, #share')) set(false); });
})();
