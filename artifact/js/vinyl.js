/* The record rack: wooden crates, one per divider, that you flip through like a record shop. The record at the front
   stands tall; the ones behind show their top edges; flipped ones fall forward out of sight. Plays wear the sleeves. */
(() => {
  const { e, $, $$ } = C;
  let sort = 'artist', picking = false;
  const picked = new Set(), at = new Map();
  try { sort = localStorage.getItem('collectionism:vsort') || 'artist'; } catch {}
  const clean = s => String(s || '').replace(/^the\s+/i, '').trim();
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const SORTS = {
    artist: [(a, b) => clean(a.artist).localeCompare(clean(b.artist)) || (a.year || 0) - (b.year || 0), v => (clean(v.artist)[0] || '#').toUpperCase().replace(/[^A-Z]/, '#')],
    title: [(a, b) => clean(a.title).localeCompare(clean(b.title)), v => (clean(v.title)[0] || '#').toUpperCase().replace(/[^A-Z]/, '#')],
    old: [(a, b) => (a.year || 9999) - (b.year || 9999), v => v.year ? `${Math.floor(v.year / 10) * 10}s` : 'Undated'],
    new: [(a, b) => (b.year || 0) - (a.year || 0), v => v.year ? `${Math.floor(v.year / 10) * 10}s` : 'Undated'],
    added: [(a, b) => String(b.added).localeCompare(String(a.added)), v => { const [y, m] = String(v.added || '').split('-'); return y ? `${MONTHS[+m - 1].slice(0, 3)} ${y}` : 'Earlier'; }],
    genre: [(a, b) => String(a.genre || '~').localeCompare(String(b.genre || '~')) || clean(a.artist).localeCompare(clean(b.artist)), v => v.genre || 'Unfiled'],
    played: [(a, b) => (b.plays?.length || 0) - (a.plays?.length || 0) || clean(a.artist).localeCompare(clean(b.artist)), v => { const n = v.plays?.length || 0; return n >= 10 ? 'Worn in' : n >= 3 ? 'Regulars' : n ? 'Played' : 'Unplayed'; }],
  };
  const wear = v => Math.min(3, Math.floor((v.plays?.length || 0) / 4));
  const lab = v => C.safeColor(v.colors?.[1] || v.colors?.[0], '#a8383a');
  const BEHIND = 9;

  function groupsOf(list) {
    const [, key] = SORTS[sort] || SORTS.artist, groups = [];
    list.forEach(v => { const k = key(v); const g = groups.at(-1); if (g && g.k === k) g.items.push(v); else groups.push({ k, items: [v] }); });
    /* Small dividers share a crate ("A–C"); a big one fills several. */
    const cap = Math.max(6, Math.min(30, Math.ceil(list.length / 4))), out = [];
    for (const g of groups) {
      for (let i = 0; i < g.items.length; i += cap) {
        const part = g.items.slice(i, i + cap), last = out.at(-1);
        if (i === 0 && last && !last.split && last.items.length + part.length <= cap) { last.items.push(...part); last.keys.push(g.k); }
        else out.push({ keys: [g.k], items: part, split: g.items.length > cap, cont: i > 0 });
      }
    }
    return out.map(c => ({ k: c.keys.length > 1 ? `${c.keys[0]}–${c.keys.at(-1)}` : c.keys[0] + (c.cont ? ' cont.' : ''), items: c.items }));
  }
  function crate(g) {
    const n = g.items.length, np = C.meta().nowPlaying;
    return `<section class="crate2" data-g="${e(g.k)}" tabindex="0" aria-label="Crate ${e(g.k)}, ${C.plural(n, 'record')}. Arrow keys flip through it.">
      <div class="dig">${g.items.map((v, i) => `<button class="rec2${v.id === np ? ' playing' : ''}" data-v="${e(v.id)}" data-i="${i}" data-wear="${wear(v)}" style="--lab:${lab(v)}" aria-label="${e(v.artist)}, ${e(v.title)}" tabindex="-1"><span class="sleeve">${C.cover(v)}</span>${v.id === np ? '<em>On the turntable</em>' : ''}</button>`).join('')}
      <div class="box" aria-hidden="true"><span class="tab">${e(g.k)}</span></div></div>
      <div class="flipbar"><button data-step="-1" aria-label="Flip back">‹</button><p></p><button data-step="1" aria-label="Flip forward">›</button></div></section>`;
  }
  /* Where every record in a crate sits, given which one is at the front. */
  function pose(sec, cur, sound) {
    const recs = [...sec.querySelectorAll('.rec2')], n = recs.length;
    cur = Math.max(0, Math.min(n - 1, cur)); at.set(sec.dataset.g, cur);
    recs.forEach((r, i) => {
      const d = i - cur;
      r.classList.remove('front', 'behind', 'gone', 'over');
      r.tabIndex = d === 0 ? 0 : -1;
      if (d === 0) { r.classList.add('front'); r.style.zIndex = n + 5; }
      else if (d > 0 && d <= BEHIND) { r.classList.add('behind'); r.style.setProperty('--d', d); r.style.zIndex = n - d; }
      else if (d < 0 && d >= -3) { r.classList.add('over'); r.style.setProperty('--d', -d); r.style.zIndex = n + 5 + d; }
      else r.classList.add('gone');
    });
    const v = C.get(recs[cur]?.dataset.v);
    sec.querySelector('.flipbar p').innerHTML = v ? `<b>${e(v.title)}</b><span>${e(v.artist)}${v.year ? ` · ${e(v.year)}` : ''} · ${cur + 1} of ${n}</span>` : '';
    sec.querySelector('[data-step="-1"]').disabled = cur === 0; sec.querySelector('[data-step="1"]').disabled = cur === n - 1;
    if (sound) C.sfx('flip');
  }

  function render() {
    const all = C.list('vinyl'), q = $('#vi-q').value.trim().toLowerCase();
    $('#vi-sort').value = sort;
    const decades = new Set(all.filter(v => v.year).map(v => Math.floor(v.year / 10))).size, plays = all.reduce((n, v) => n + (v.plays?.length || 0), 0);
    $('#vi-sub').textContent = [C.plural(all.length, 'record'), decades && `${C.plural(decades, 'decade')}`, plays && C.plural(plays, 'play')].filter(Boolean).join(' · ');
    $('#vi-pick').hidden = !all.length || C.readOnly; $('#vi-pick').textContent = picking ? 'Done' : 'Select'; $('#vi-pick').setAttribute('aria-pressed', String(picking));
    const rack = $('#rack');
    if (!all.length) { rack.innerHTML = C.ghost('vinyl', 'The crates are empty. Photograph a sleeve, scan its barcode, search by name or bring in your Discogs collection.', 'Add your first record', () => C.addVinyl()); bar(); return; }
    const [cmp] = SORTS[sort] || SORTS.artist;
    const list = all.filter(v => !q || `${v.artist} ${v.title} ${v.label} ${v.genre} ${v.year} ${v.catno || ''}`.toLowerCase().includes(q)).sort(cmp);
    if (!list.length) { rack.innerHTML = '<p class="empty">No record matches that search.</p>'; bar(); return; }
    if (picking) {
      rack.innerHTML = `<div class="pickgrid">${list.map(v => `<button class="pickrec${picked.has(v.id) ? ' on' : ''}" data-v="${e(v.id)}" aria-pressed="${picked.has(v.id)}"><span class="sleeve">${C.cover(v)}</span><b>${e(v.title)}</b><small>${e(v.artist)}</small></button>`).join('')}</div>`;
      bar(); return;
    }
    rack.innerHTML = `<div class="crates">${groupsOf(list).map(crate).join('')}</div>`;
    rack.querySelectorAll('.crate2').forEach(sec => pose(sec, at.get(sec.dataset.g) || 0));
    bar();
  }

  /* ---------- picking several at once ---------- */
  function bar() {
    let b = $('#vi-bar');
    if (!picking) { b?.remove(); return; }
    if (!b) { $('#v-vinyl').insertAdjacentHTML('beforeend', '<div class="bulkbar" id="vi-bar" role="toolbar" aria-label="Selected records"></div>'); b = $('#vi-bar'); }
    const n = picked.size, genres = [...new Set(C.list('vinyl').map(v => v.genre).filter(Boolean))].sort();
    b.innerHTML = `<p><b>${n}</b> selected</p><button class="link" data-all>Select all</button>${n ? `<label class="sel"><span>Genre</span><select data-genre><option value="">Set genre…</option>${genres.map(g => `<option>${e(g)}</option>`).join('')}<option value="+">A new genre…</option></select></label>
      <button class="btn small ghost" data-played>Played today</button><button class="btn small danger" data-del>Remove</button>` : ''}`;
    b.querySelector('[data-all]').onclick = () => { $$('#rack .pickrec').forEach(r => picked.add(r.dataset.v)); render(); };
    b.querySelector('[data-genre]')?.addEventListener('change', async ev => {
      let g = ev.target.value; if (g === '+') g = (prompt('Genre') || '').trim(); if (!g) return;
      const n = picked.size; await C.saveMany([...picked].map(id => [id, { ...C.get(id), genre: g }])); C.toast('Filed', `${C.plural(n, 'record')} under ${g}.`);
    });
    b.querySelector('[data-played]')?.addEventListener('click', async () => { const n = picked.size; await C.saveMany([...picked].map(id => { const v = C.get(id); return [id, { ...v, plays: [...(v.plays || []), C.today()] }]; })); C.toast('Logged', `${C.plural(n, 'play')} today.`); });
    b.querySelector('[data-del]')?.addEventListener('click', () => { const ids = [...picked]; picked.clear(); C.removeMany(ids, 'Records removed', C.plural(ids.length, 'record') + ' left the rack.'); });
  }

  /* ---------- one record ---------- */
  function detail(id) {
    const v = C.get(id); if (!v) return;
    const plays = v.plays || [], np = C.meta().nowPlaying === id;
    const tracks = Array.isArray(v.tracks) && v.tracks.length ? v.tracks : null;
    const b = C.open(`${C.head(`<span class="label">${e(v.artist)}</span>`)}
      <div class="detail"><div class="pic" style="padding:24px 40px 24px 16px"><span class="rec${np ? ' playing' : ''}" data-wear="${wear(v)}" style="--lab:${lab(v)};width:100%;display:block;pointer-events:none"><span class="disc" style="transform:translateX(30%) rotate(60deg)"></span><span class="sleeve">${C.cover(v)}</span></span></div>
      <div><h2>${e(v.title)}</h2><dl class="kv">
        ${v.year ? `<dt>Year</dt><dd>${e(v.year)}</dd>` : ''}${v.label ? `<dt>Label</dt><dd>${e(v.label)}${v.catno ? ` <span class="mono">${e(v.catno)}</span>` : ''}</dd>` : ''}${v.pressing ? `<dt>Pressing</dt><dd>${e(v.pressing)}</dd>` : ''}${v.genre ? `<dt>Genre</dt><dd>${e(v.genre)}</dd>` : ''}
        <dt>Format</dt><dd>${e(v.format || 'LP')}</dd>${v.barcode ? `<dt>Barcode</dt><dd>${e(v.barcode)}</dd>` : ''}<dt>Added</dt><dd>${e(C.fmtDate(v.added))}</dd>
        <dt>Played</dt><dd>${plays.length ? `${C.plural(plays.length, 'time')}, last ${e(C.ago(plays.at(-1)))}` : 'Not yet'}</dd>${v.notes ? `<dt>Notes</dt><dd>${e(v.notes)}</dd>` : ''}</dl>
        <div class="tracks">${tracks ? `<h3>Tracklist</h3><ol>${tracks.map(t => `<li><i>${e(t.pos || '')}</i><span>${e(t.title)}</span><small>${e(t.dur || '')}</small></li>`).join('')}</ol>` : C.readOnly ? '' : '<button class="link" data-tracks>Get the tracklist</button>'}</div></div></div>
      ${C.readOnly ? '' : `<div class="actions"><button class="btn ghost" data-edit>Edit</button><button class="btn ghost" data-play>Played it today</button><button class="btn" data-on>${np ? 'Take it off' : 'Put it on'}</button></div>`}`);
    if (C.readOnly) return;
    b.querySelector('[data-edit]').onclick = () => C.addVinyl({ edit: v });
    b.querySelector('[data-play]').onclick = async () => { await C.save(id, { ...v, plays: [...plays, C.today()] }); C.toast('Logged a play', `${v.title}, ${C.plural(plays.length + 1, 'play')} so far.`); detail(id); };
    b.querySelector('[data-on]').onclick = async () => {
      if (!np) { C.sfx('crackle'); await C.save(id, { ...v, plays: [...plays, C.today()] }); }
      await C.save('meta', { ...C.meta(), kind: 'meta', nowPlaying: np ? null : id }); C.close();
      C.toast(np ? 'Off the turntable' : 'On the turntable', np ? v.title : `${v.title}, by ${v.artist}. It is spinning in the living room.`);
    };
    b.querySelector('[data-tracks]')?.addEventListener('click', async ev => {
      const t = ev.target, box = b.querySelector('.tracks'); t.disabled = true; t.innerHTML = '<span class="spin"></span>Asking Claude…';
      try {
        const r = await C.ask(`List the tracks of the vinyl release "${String(v.title).replace(/"/g, "'")}" by ${v.artist}${v.year ? ` (${v.year})` : ''}${v.label ? ` on ${v.label}` : ''}${v.format ? `, ${v.format}` : ''}. Return {"tracks":[{"pos":"A1","title":"","dur":"m:ss or empty"}]} with vinyl side positions (A1, A2, B1…). If you do not know this record, return {"tracks":[]}.`);
        const list = (r?.tracks || []).filter(x => x && x.title).slice(0, 60).map(x => ({ pos: String(x.pos || '').slice(0, 6), title: String(x.title).slice(0, 120), dur: String(x.dur || '').slice(0, 8) }));
        if (!list.length) { box.innerHTML = '<p class="sub">Claude does not know this record\'s tracks. Add them to the notes if you like.</p>'; return; }
        await C.save(id, { ...C.get(id), tracks: list }); detail(id);
      } catch (err) { box.innerHTML = `<p class="sub">${e(C.askError(err))}</p>`; }
    });
  }

  $('#rack').addEventListener('click', ev => {
    const pr = ev.target.closest('.pickrec');
    if (pr) { const id = pr.dataset.v; picked.has(id) ? picked.delete(id) : picked.add(id); pr.classList.toggle('on'); pr.setAttribute('aria-pressed', String(picked.has(id))); bar(); return; }
    const sec = ev.target.closest('.crate2'); if (!sec) return;
    const st = ev.target.closest('[data-step]'); if (st) { pose(sec, (at.get(sec.dataset.g) || 0) + +st.dataset.step, true); return; }
    const r = ev.target.closest('.rec2'); if (!r) return;
    if (r.classList.contains('front')) { detail(r.dataset.v); return; }
    pose(sec, +r.dataset.i, true);
  });
  /* A wheel or trackpad flips through the crate under the pointer; at either end the page scrolls as usual. */
  let wheelAt = 0;
  $('#rack').addEventListener('wheel', ev => {
    const sec = ev.target.closest('.crate2'); if (!sec || Math.abs(ev.deltaY) < Math.abs(ev.deltaX)) return;
    const n = sec.querySelectorAll('.rec2').length, cur = at.get(sec.dataset.g) || 0, dir = Math.sign(ev.deltaY);
    if ((dir < 0 && cur === 0) || (dir > 0 && cur === n - 1)) return;
    ev.preventDefault(); const now = performance.now(); if (now - wheelAt < 110) return; wheelAt = now;
    pose(sec, cur + dir, true);
  }, { passive: false });
  $('#rack').addEventListener('keydown', ev => {
    const sec = ev.target.closest('.crate2'); if (!sec) return;
    const k = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[ev.key];
    if (k) { ev.preventDefault(); pose(sec, (at.get(sec.dataset.g) || 0) + k, true); sec.querySelector('.rec2.front')?.focus(); }
  });
  $('#vi-sort').addEventListener('change', ev => { sort = ev.target.value; at.clear(); try { localStorage.setItem('collectionism:vsort', sort); } catch {} render(); });
  $('#vi-q').addEventListener('input', () => { at.clear(); render(); });
  $('#vi-add').onclick = () => C.addVinyl();
  $('#vi-pick').onclick = () => { picking = !picking; picked.clear(); render(); };

  /* The coffee table, close up: the records lying there, flipped through one after another. */
  C.tableStack = () => {
    const recs = C.list('vinyl').sort((a, b) => String(b.added).localeCompare(String(a.added))).slice(0, 7);
    if (!recs.length) return;
    let i = 0;
    const b = C.open(`${C.head('On the coffee table', 'The records lying out, newest on top. Click to flip.')}<div class="flipstack"><div class="fs-stage"></div><div class="flipbar"><button data-s="-1" aria-label="Previous">‹</button><p></p><button data-s="1" aria-label="Next">›</button></div></div>
      <div class="actions"><button class="btn ghost" data-rack>Go to the rack</button><button class="btn" data-open>Open this record</button></div>`);
    const stage = b.querySelector('.fs-stage');
    stage.innerHTML = recs.map((v, k) => `<span class="fs" style="--r:${(C.hash(v.id) % 14) - 7}deg;--lab:${lab(v)}"><span class="sleeve">${C.cover(v)}</span></span>`).join('');
    const show = () => {
      stage.querySelectorAll('.fs').forEach((s, k) => { s.classList.toggle('away', k < i); s.style.zIndex = String(recs.length - k); });
      const v = recs[i]; b.querySelector('.flipbar p').innerHTML = `<b>${e(v.title)}</b><span>${e(v.artist)} · ${i + 1} of ${recs.length}</span>`;
      b.querySelector('[data-s="-1"]').disabled = i === 0; b.querySelector('[data-s="1"]').disabled = i === recs.length - 1;
    };
    b.querySelector('.flipbar').onclick = ev => { const s = ev.target.closest('[data-s]'); if (!s) return; i = Math.max(0, Math.min(recs.length - 1, i + +s.dataset.s)); C.sfx('flip'); show(); };
    stage.onclick = () => { i = i < recs.length - 1 ? i + 1 : 0; C.sfx('flip'); show(); };
    b.querySelector('[data-open]').onclick = () => { const id = recs[i].id; C.close(); C.go('vinyl'); setTimeout(() => detail(id), 300); };
    b.querySelector('[data-rack]').onclick = () => { C.close(); C.go('vinyl'); };
    show();
  };
  C.mod.vinyl = { render, show: render, open: id => { render(); detail(id); } };
})();
