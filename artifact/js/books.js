/* The library: books stand spine-out on walnut shelves, like a real bookcase. Taking one off the shelf shows its cover.
   Adding a book starts from its name or its ISBN; then you choose your edition from the publishers who printed it. */
(() => {
  const { e, $, $$ } = C;
  let sort = 'author', picking = false, sortables = [];
  const picked = new Set();
  const shelfNames = () => (C.meta().bookShelves || []).filter(Boolean);
  const thisYear = () => String(new Date().getFullYear());
  try { sort = localStorage.getItem('collectionism:bsort') || 'author'; } catch {}
  const STATUS = { read: 'Read', reading: 'Reading', want: 'Want to read' };
  const FORMATS = ['Hardback', 'Paperback', 'Pocket', 'Special edition', 'Ebook', 'Audiobook'];
  const surname = a => { const s = String(a || '').split(',')[0].trim().split(/\s+/); return s[s.length - 1] || ''; };
  const clean = s => String(s || '').replace(/^(the|a|an)\s+/i, '').trim();
  /* A publisher's mark for the foot of a spine: the imprint people know ("Knopf", "Penguin"), else its first real word. */
  const IMPRINTS = /penguin|vintage|faber|knopf|gollancz|picador|bloomsbury|wordsworth|everyman|folio|harper|collins|hodder|orion|bantam|signet|scribner|norton|oxford|cambridge|macmillan|mariner|houghton|anchor|doubleday|ballantine|virago|puffin|pan\b|tor\b|dover|random house/i;
  const shortPub = p => {
    const str = String(p || '').replace(/\b(publishing|publishers?|books|press|group|ltd|limited|inc|incorporated|co|company|plc|llc|editions?|classics|&\s*sons?)\b\.?/gi, ' ').replace(/\s{2,}/g, ' ').trim().split(/\s*[,/;]\s*/)[0];
    const known = IMPRINTS.exec(str); if (known) return known[0].replace(/^\w/, c => c.toUpperCase());
    return (str.split(/\s+/).find(w => w.replace(/\W/g, '').length > 2) || str).slice(0, 12);
  };
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const era = b => b.year ? (b.year < 1900 ? `${Math.floor(b.year / 100) + 1}th c.` : `${Math.floor(b.year / 10) * 10}s`) : 'Undated';
  const SORTS = {
    author: [(a, b) => surname(a.author).localeCompare(surname(b.author)) || (a.year || 0) - (b.year || 0), b => (surname(b.author)[0] || '#').toUpperCase().replace(/[^A-Z]/, '#')],
    title: [(a, b) => clean(a.title).localeCompare(clean(b.title)), b => (clean(b.title)[0] || '#').toUpperCase().replace(/[^A-Z]/, '#')],
    old: [(a, b) => (a.year || 9999) - (b.year || 9999), era],
    new: [(a, b) => (b.year || 0) - (a.year || 0), era],
    added: [(a, b) => String(b.added).localeCompare(String(a.added)), b => { const [y, m] = String(b.added || '').split('-'); return y ? `${MONTHS[+m - 1]} ${y}` : 'Earlier'; }],
    genre: [(a, b) => String(a.genre || '~').localeCompare(String(b.genre || '~')) || surname(a.author).localeCompare(surname(b.author)), b => b.genre || 'Unfiled'],
    publisher: [(a, b) => shortPub(a.publisher || '~').localeCompare(shortPub(b.publisher || '~')) || surname(a.author).localeCompare(surname(b.author)), b => shortPub(b.publisher) || 'Unknown'],
    status: [(a, b) => ['reading', 'want', 'read'].indexOf(a.status || 'read') - ['reading', 'want', 'read'].indexOf(b.status || 'read') || surname(a.author).localeCompare(surname(b.author)), b => STATUS[b.status || 'read']],
    /* Series in reading order; books outside a series stand after them, by author. */
    series: [(a, b) => (!a.series - !b.series) || String(a.series || '').localeCompare(String(b.series || '')) || (parseFloat(a.seriesNo) || 99) - (parseFloat(b.seriesNo) || 99) || surname(a.author).localeCompare(surname(b.author)), b => b.series || 'Standalone'],
    /* Your own shelves, in the order you set, each book where you put it. */
    shelves: [(a, b) => { const n = shelfNames(), ia = n.indexOf(a.shelf), ib = n.indexOf(b.shelf); return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib) || (a.order ?? 1e9) - (b.order ?? 1e9) || surname(a.author).localeCompare(surname(b.author)); }, b => shelfNames().includes(b.shelf) ? b.shelf : 'Not on a shelf yet'],
  };

  /* A spine: thickness from the page count, height from the format, cloth colour from the cover, gilt or printed lettering. */
  function spineSize(bk) {
    const h = C.hash(`${bk.title}|${bk.author}`);
    const pages = bk.pages || 180 + (h % 320);
    const w = Math.round(Math.max(20, Math.min(62, 12 + pages / 11)));
    const tall = bk.format === 'Pocket' ? 150 : /paper/i.test(bk.format || '') ? 172 : bk.format === 'Special edition' ? 214 : 198;
    return [w, tall + (h % 18)];
  }
  function spine(bk) {
    const [w, ht] = spineSize(bk), h = C.hash(`${bk.author}|${bk.title}`);
    const c = C.spineColor(bk), light = C.luminance(c) > .55;
    const paper = /paper|pocket/i.test(bk.format || '');
    const style = paper ? 'paper' : ['cloth', 'leather', 'cloth', 'jacket'][h % 4];
    const ink = paper || style === 'jacket' ? (light ? '#1d1710' : '#f3ead6') : (light ? '#3a2a12' : '#e3c67e');
    const ribbon = bk.status === 'reading' ? '<i class="ribbon" aria-hidden="true"></i>' : '';
    /* Long titles are set smaller so they fit the spine, as a printer would. */
    const maxFs = paper ? Math.min(12, w * .3) : Math.min(16, w * .4), fit = ht * .6 / (String(bk.title).length * (paper ? .68 : .5));
    const fs = Math.max(7.5, Math.min(maxFs, fit)).toFixed(1);
    const label = `${bk.title} by ${bk.author}${bk.status && bk.status !== 'read' ? `, ${STATUS[bk.status].toLowerCase()}` : ''}`;
    return `<button class="spine ${style}${bk.status === 'want' ? ' unread' : ''}${picked.has(bk.id) ? ' chosen' : ''}"${picking ? ` aria-pressed="${picked.has(bk.id)}"` : ''} data-b="${e(bk.id)}" style="--c:${c};--ink:${ink};--w:${w}px;--h:${ht}px;--fs:${fs}px" aria-label="${e(label)}" title="${e(bk.title)}">${ribbon}${sort === 'series' && bk.seriesNo ? `<span class="sn">${e(bk.seriesNo)}</span>` : ''}<span class="st">${e(bk.title)}</span><span class="sa">${e(surname(bk.author))}</span>${bk.publisher && w >= 26 ? `<span class="sp">${e(shortPub(bk.publisher))}</span>` : ''}</button>`;
  }
  /* Pack spines into shelves as wide as the bookcase, like a real one: no dividers between the books, just a small
     brass label pinned to the shelf edge under the first book of each group. */
  function shelves(groups) {
    const box = $('#library'), cs = getComputedStyle(box);
    const W = Math.max(260, box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 8);
    const own = sort === 'shelves';
    const rows = [{ html: [], tags: [], g: groups[0]?.k }]; let x = 0;
    for (const g of groups) g.items.forEach((bk, i) => {
      const w = spineSize(bk)[0];
      if ((x + w > W || (own && i === 0)) && rows.at(-1).html.length) { rows.push({ html: [], tags: [], g: g.k }); x = 0; }
      rows.at(-1).g ??= g.k;
      const row = rows.at(-1);
      if (i === 0 || !row.html.length) row.tags.push([x, g.k, i > 0]);
      row.html.push(spine(bk)); x += w + 1;
    });
    /* Labels that would overlap the one before are dropped; the shelf keeps the first. */
    return rows.map(r => { let last = -99; const tags = r.tags.filter(([tx, k]) => { if (tx < last) return false; last = tx + 14 + k.length * 8; return true; });
      return `<div class="bshelf"><div class="brow"${own ? ` data-shelf="${e(r.g)}"` : ''}>${r.html.join('')}</div><div class="plank">${tags.map(([tx, k, cont]) => `<span class="stag" style="left:${tx + 6}px" role="heading" aria-level="2">${e(k)}${cont ? ' <i>cont.</i>' : ''}</span>`).join('')}</div></div>`; }).join('');
  }

  function render() {
    const all = C.list('book'), q = $('#bk-q').value.trim().toLowerCase();
    $('#bk-sort').value = sort;
    const read = all.filter(b => (b.status || 'read') === 'read').length, now = all.filter(b => b.status === 'reading').length;
    $('#bk-sub').textContent = [C.plural(all.length, 'book'), read && `${read} read`, now && `${now} on the go`, all.length && C.plural(new Set(all.map(b => b.author)).size, 'author')].filter(Boolean).join(' · ');
    const lib = $('#library');
    readLife(all);
    $('#bk-pick').hidden = !all.length || C.readOnly; $('#bk-pick').textContent = picking ? 'Done' : 'Select'; $('#bk-pick').setAttribute('aria-pressed', String(picking));
    $('#bk-hint').textContent = picking ? 'Click books to choose them, then use the bar below.' : sort === 'shelves' ? 'Drag books between your shelves, or along one, to arrange them. Shelves are set up from the bar above.' : 'Take a book off the shelf to see its cover. Open the cover to see your notes.';
    sortables.forEach(s => s.destroy()); sortables = [];
    if (!all.length) { lib.innerHTML = C.ghost('book', 'The shelves are bare. Add a book by its title or its ISBN, or scan the barcodes on a stack of them.', 'Add your first book', () => C.addBook()); bar(); return; }
    const [cmp, key] = SORTS[sort] || SORTS.author;
    const list = all.filter(b => !q || `${b.title} ${b.author} ${b.genre} ${b.year} ${b.isbn} ${b.publisher}`.toLowerCase().includes(q)).sort(cmp);
    if (!list.length) { lib.innerHTML = '<p class="empty">No book matches that search.</p>'; bar(); return; }
    const groups = [];
    list.forEach(b => { const k = key(b); const g = groups.at(-1); if (g && g.k === k) g.items.push(b); else groups.push({ k, items: [b] }); });
    if (sort === 'shelves') shelfNames().forEach(n => { if (!groups.some(g => g.k === n) && !q) groups.push({ k: n, items: [] }); });
    if (sort === 'shelves') groups.sort((a, b) => { const n = shelfNames(), ia = n.indexOf(a.k), ib = n.indexOf(b.k); return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib); });
    lib.innerHTML = (sort === 'shelves' && !C.readOnly ? `<div class="shelfbar"><button class="link" data-shelves>Set up shelves</button>${shelfNames().length ? '' : '<span>Make a shelf or two, such as Signed, To read next or Folio editions, then drag books onto them.</span>'}</div>` : '') + shelves(groups).replace(/<div class="brow" data-shelf="([^"]*)"><\/div>/g, '<div class="brow empty" data-shelf="$1"><span class="drophere">Drag books here</span></div>');
    if (sort === 'shelves' && !C.readOnly && !picking && window.Sortable) lib.querySelectorAll('.brow').forEach(el => sortables.push(Sortable.create(el, { group: 'books', draggable: '.spine', animation: 160, ghostClass: 'sortable-ghost', onEnd: arrange })));
    bar();
  }
  /* After a drag: every book takes the shelf of the row it stands in, in the order it stands. */
  async function arrange() {
    const pairs = [], count = {};
    $$('#library .brow').forEach(row => {
      const shelf = shelfNames().includes(row.dataset.shelf) ? row.dataset.shelf : '';
      row.querySelectorAll('.spine').forEach(sp => { const bk = C.get(sp.dataset.b); if (!bk) return; const order = count[shelf] = (count[shelf] ?? -1) + 1; if (bk.shelf !== shelf || bk.order !== order) pairs.push([bk.id, { ...bk, shelf, order }]); });
    });
    if (pairs.length) { C.sfx('page'); await C.saveMany(pairs); }
  }
  function manageShelves() {
    /* Each row remembers the shelf it started as, so a rename keeps its books. */
    const rows = shelfNames().map(n => ({ orig: n, name: n }));
    const b = C.open(`${C.head('Your shelves', 'Name them and put them in order. Books on a shelf you take down go back to the pile.')}<ul class="shelflist"></ul>
      <form class="ta-form" id="nsf"><input class="search" id="nsi" placeholder="A new shelf, e.g. Signed" aria-label="New shelf name" autocomplete="off"><button class="btn ghost">Add shelf</button></form>
      <div class="actions"><button class="btn" data-save>Save</button></div>`);
    const draw = () => { b.querySelector('.shelflist').innerHTML = rows.map((r, i) => `<li><input value="${e(r.name)}" data-i="${i}" aria-label="Shelf name"><button type="button" data-up="${i}" aria-label="Move up"${i ? '' : ' disabled'}>↑</button><button type="button" data-dn="${i}" aria-label="Move down"${i < rows.length - 1 ? '' : ' disabled'}>↓</button><button type="button" data-rm="${i}" aria-label="Take down ${e(r.name)}">×</button></li>`).join('') || '<li class="none">No shelves yet.</li>'; };
    b.querySelector('.shelflist').addEventListener('input', ev => { const i = ev.target.dataset.i; if (i != null) rows[+i].name = ev.target.value; });
    b.querySelector('.shelflist').addEventListener('click', ev => {
      const t = ev.target.closest('button'); if (!t) return;
      if (t.dataset.up) { const i = +t.dataset.up; [rows[i - 1], rows[i]] = [rows[i], rows[i - 1]]; }
      if (t.dataset.dn) { const i = +t.dataset.dn; [rows[i + 1], rows[i]] = [rows[i], rows[i + 1]]; }
      if (t.dataset.rm) rows.splice(+t.dataset.rm, 1);
      draw();
    });
    b.querySelector('#nsf').onsubmit = ev => { ev.preventDefault(); const v = b.querySelector('#nsi').value.trim(); if (v && !rows.some(r => r.name.trim() === v)) rows.push({ orig: null, name: v }); b.querySelector('#nsi').value = ''; draw(); };
    b.querySelector('[data-save]').onclick = async () => {
      const kept = rows.filter(r => r.name.trim()), next = [...new Set(kept.map(r => r.name.trim()))];
      const to = Object.fromEntries(kept.filter(r => r.orig).map(r => [r.orig, r.name.trim()]));
      const pairs = C.list('book').filter(bk => bk.shelf && to[bk.shelf] !== bk.shelf).map(bk => [bk.id, { ...bk, shelf: to[bk.shelf] || '' }]);
      await C.save('meta', { ...C.meta(), kind: 'meta', bookShelves: next }); if (pairs.length) await C.saveMany(pairs); C.close();
    };
    draw();
  }
  $('#library').addEventListener('click', ev => { if (ev.target.closest('[data-shelves]')) manageShelves(); }, true);

  /* ---------- reading life: what is on the go, and the year's goal ---------- */
  function readLife(all) {
    const box = $('#readlife'), y = thisYear(), goal = +(C.meta().readingGoal?.[y] || 0);
    const done = all.filter(b => String(b.finished || '').startsWith(y)).length, now = all.filter(b => b.status === 'reading');
    if (!all.length) { box.innerHTML = ''; return; }
    const pct = goal ? Math.min(100, Math.round(done / goal * 100)) : 0;
    box.innerHTML = `<div class="goal"><p><b>${done}</b>${goal ? ` of ${goal}` : ''} <span>${done === 1 ? 'book' : 'books'} finished in ${y}</span></p>
        ${goal ? `<div class="gbar" role="progressbar" aria-valuemin="0" aria-valuemax="${goal}" aria-valuenow="${done}"><i style="width:${pct}%"></i></div>` : ''}
        ${C.readOnly ? '' : `<button class="link" data-goal>${goal ? 'Change the goal' : `Set a goal for ${y}`}</button>`}</div>
      ${now.length ? `<div class="onthego"><h3>On the go</h3>${now.slice(0, 4).map(b => `<button class="ogo" data-b="${e(b.id)}"><span class="bcover">${C.bookCover(b)}</span><span><b>${e(b.title)}</b><small>${b.page && b.pages ? `Page ${b.page} of ${b.pages}` : b.started ? `Since ${e(C.fmtDate(b.started))}` : e(b.author)}</small>${b.page && b.pages ? `<i class="pbar"><i style="width:${Math.min(100, Math.round(b.page / b.pages * 100))}%"></i></i>` : ''}</span></button>`).join('')}</div>` : ''}`;
  }
  $('#readlife').addEventListener('click', async ev => {
    const g = ev.target.closest('[data-goal]');
    if (g) { const y = thisYear(), cur = C.meta().readingGoal?.[y] || ''; const n = parseInt(prompt(`How many books would you like to finish in ${y}?`, cur), 10); if (!(n >= 0)) return; await C.save('meta', { ...C.meta(), kind: 'meta', readingGoal: { ...(C.meta().readingGoal || {}), [y]: n } }); return; }
    const o = ev.target.closest('.ogo'); if (o) progress(o.dataset.b);
  });
  /* Updating where you are in a book; finishing it moves it to Read. */
  function progress(id) {
    const bk = C.get(id); if (!bk) return;
    const b = C.open(`${C.head(e(bk.title), e(bk.author))}<div class="grid2"><label class="field"><span>Page I'm on</span><input id="pg" type="number" min="0" value="${e(bk.page || '')}"></label><label class="field"><span>Pages in all</span><input id="pgs" type="number" min="1" value="${e(bk.pages || '')}"></label></div>
      <div class="actions"><button class="btn ghost" data-open>Open the book</button><button class="btn ghost" data-done>I finished it</button><button class="btn" data-save>Save</button></div>`);
    const val = s => { const v = b.querySelector(s).value; return v === '' ? null : +v; };
    b.querySelector('[data-save]').onclick = async () => { await C.save(id, { ...bk, page: val('#pg'), pages: val('#pgs') || bk.pages }); C.sfx('page'); C.close(); };
    b.querySelector('[data-done]').onclick = async () => { await C.save(id, { ...bk, status: 'read', finished: C.today(), page: val('#pgs') || bk.pages || null, pages: val('#pgs') || bk.pages }); C.close(); C.toast('Finished', `${bk.title}. ${C.list('book').filter(x => String(x.finished || '').startsWith(thisYear())).length} this year.`, C.sealSvg('book', true)); };
    b.querySelector('[data-open]').onclick = () => detail(id);
  }

  /* ---------- picking several at once ---------- */
  function bar() {
    let b = $('#bk-bar');
    if (!picking) { b?.remove(); return; }
    if (!b) { $('#v-books').insertAdjacentHTML('beforeend', '<div class="bulkbar" id="bk-bar" role="toolbar" aria-label="Selected books"></div>'); b = $('#bk-bar'); }
    const n = picked.size;
    b.innerHTML = `<p><b>${n}</b> selected</p><button class="link" data-all>Select all</button>${n ? `<label class="sel"><span>Status</span><select data-status><option value="">Set status…</option>${Object.entries(STATUS).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></label>
      ${shelfNames().length ? `<label class="sel"><span>Shelf</span><select data-shelf><option value="">Move to…</option>${shelfNames().map(s => `<option>${e(s)}</option>`).join('')}<option value="-">Off my shelves</option></select></label>` : ''}<button class="btn small danger" data-del>Remove</button>` : ''}`;
    b.querySelector('[data-all]').onclick = () => { $$('#library .spine').forEach(s => picked.add(s.dataset.b)); render(); };
    b.querySelector('[data-status]')?.addEventListener('change', async ev => { const st = ev.target.value; if (!st) return; const n = picked.size; await C.saveMany([...picked].map(id => { const bk = C.get(id); return [id, { ...bk, status: st, ...(st === 'read' && bk.status !== 'read' && !bk.finished ? { finished: C.today() } : {}), ...(st === 'reading' && !bk.started ? { started: C.today() } : {}) }]; })); C.toast('Updated', `${C.plural(n, 'book')} marked ${STATUS[st].toLowerCase()}.`); });
    b.querySelector('[data-shelf]')?.addEventListener('change', async ev => { const s = ev.target.value; if (!s) return; const n = picked.size; await C.saveMany([...picked].map(id => [id, { ...C.get(id), shelf: s === '-' ? '' : s, order: null }])); C.toast('Moved', `${C.plural(n, 'book')} ${s === '-' ? 'taken off your shelves' : `onto ${s}`}.`); });
    b.querySelector('[data-del]')?.addEventListener('click', () => { const ids = [...picked]; picked.clear(); C.removeMany(ids, 'Books removed', `${C.plural(ids.length, 'book')} left the shelves.`); });
  }
  let lastW = 0;
  new ResizeObserver(() => { const w = $('#library').clientWidth; if (C.view === 'books' && Math.abs(w - lastW) > 8) { lastW = w; render(); } }).observe($('#library'));

  /* Taking a book off the shelf: the spine slides out, then the cover and the details open. */
  function detail(id) {
    const bk = C.get(id); if (!bk) return;
    const stars = bk.rating ? `<span class="stars" aria-label="${bk.rating} of 5">${'★'.repeat(bk.rating)}<i>${'★'.repeat(5 - bk.rating)}</i></span>` : '';
    const ed = [bk.publisher, bk.edYear, bk.format].filter(Boolean).join(' · ');
    const reading = [bk.started && `Started ${C.fmtDate(bk.started)}`, bk.finished && `Finished ${C.fmtDate(bk.finished)}`, bk.status === 'reading' && bk.page && `Page ${bk.page}${bk.pages ? ` of ${bk.pages}` : ''}`].filter(Boolean);
    C.sfx('page');
    const b = C.open(`${C.head(`<span class="label">${e(bk.author)}</span>`)}
      <div class="detail bookdetail"><div class="bookpic"><div class="book3d" role="button" tabindex="0" aria-label="Open the cover" aria-pressed="false">
        <div class="b3-page"><p class="ex">Ex libris</p><p class="t">${e(bk.title)}</p>${reading.length ? `<p class="d">${reading.map(e).join('<br>')}</p>` : ''}<p class="n">${bk.notes ? e(bk.notes) : '<span>No notes in the margin yet.</span>'}</p>${stars}</div>
        <div class="b3-cover"><span class="face front bcover">${C.bookCover(bk)}</span><span class="face back"></span></div></div></div>
      <div><h2>${e(bk.title)}</h2>${stars}<dl class="kv">
        <dt>Status</dt><dd>${e(STATUS[bk.status || 'read'])}${bk.status === 'reading' && bk.page && bk.pages ? `, page ${e(bk.page)} of ${e(bk.pages)}` : ''}</dd>
        ${bk.series ? `<dt>Series</dt><dd>${e(bk.series)}${bk.seriesNo ? `, book ${e(bk.seriesNo)}` : ''}</dd>` : ''}
        ${bk.started ? `<dt>Started</dt><dd>${e(C.fmtDate(bk.started))}</dd>` : ''}${bk.finished ? `<dt>Finished</dt><dd>${e(C.fmtDate(bk.finished))}</dd>` : ''}
        ${bk.shelf ? `<dt>Shelf</dt><dd>${e(bk.shelf)}</dd>` : ''}
        ${bk.year ? `<dt>First published</dt><dd>${e(bk.year)}</dd>` : ''}${ed ? `<dt>This edition</dt><dd>${e(ed)}</dd>` : ''}
        ${bk.pages ? `<dt>Pages</dt><dd>${e(bk.pages)}</dd>` : ''}${bk.isbn ? `<dt>ISBN</dt><dd class="mono">${e(bk.isbn)}</dd>` : ''}${bk.genre ? `<dt>Genre</dt><dd>${e(bk.genre)}</dd>` : ''}
        <dt>Added</dt><dd>${e(C.fmtDate(bk.added))}</dd></dl></div></div>
      ${C.readOnly ? '' : `<div class="actions">${bk.status === 'reading' ? '<button class="btn ghost" data-prog>Update my page</button>' : ''}<button class="btn ghost" data-edit>Edit</button></div>`}`);
    const book = b.querySelector('.book3d');
    const flip = () => { const o = book.classList.toggle('open'); book.setAttribute('aria-pressed', String(o)); book.setAttribute('aria-label', o ? 'Close the cover' : 'Open the cover'); C.sfx('page'); };
    book.onclick = flip; book.onkeydown = ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); flip(); } };
    b.querySelector('[data-edit]')?.addEventListener('click', () => C.addBook({ edit: bk }));
    b.querySelector('[data-prog]')?.addEventListener('click', () => progress(id));
  }
  $('#library').addEventListener('click', ev => {
    const r = ev.target.closest('[data-b]'); if (!r) return;
    if (picking) { const id = r.dataset.b; picked.has(id) ? picked.delete(id) : picked.add(id); r.classList.toggle('chosen'); r.setAttribute('aria-pressed', String(picked.has(id))); bar(); return; }
    if (sort === 'shelves' && r.classList.contains('sortable-chosen')) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { detail(r.dataset.b); return; }
    r.classList.add('pulled'); setTimeout(() => { detail(r.dataset.b); r.classList.remove('pulled'); }, 260);
  });

  /* ---------------- adding: name or ISBN, then the edition ---------------- */
  const BPROMPT = `You are cataloguing a private book collection. Return {"candidates":[{"title":"title without series","author":"main author","year":first publication year or null,"genre":"one or two words","color":"#hex main colour of a well-known cover","confidence":0 to 1,"editions":[{"publisher":"publisher name","year":year of this edition or null,"format":"Hardback|Paperback|Pocket|Special edition|Ebook|Audiobook","pages":number or null,"isbn":"ISBN-13, or empty if you are not certain"}]}]}.
Up to 5 candidates, best first, each with up to 8 real editions from different publishers. Real books and real editions only; leave an ISBN empty rather than guess it.`;
  const looksIsbn = s => /^(\d{9}[\dXx]|\d{13})$/.test(String(s).replace(/[\s-]/g, ''));
  const fmtIsbn = s => { const d = String(s || ''); return d.length === 13 ? `${d.slice(0, 3)}-${d.slice(3, 4)}-${d.slice(4, 8)}-${d.slice(8, 12)}-${d.slice(12)}` : d; };
  const fromCat = c => ({ title: c.t, author: c.a, year: c.y || null, genre: c.g || '', art: `b:${c.x}`, color: c.c || '', series: c.s || '', seriesNo: c.n || '', _x: c.x });
  const edDoc = ed => Array.isArray(ed) ? { publisher: ed[0] || '', edYear: ed[1] || null, format: ed[2] || '', pages: ed[3] || null, isbn: ed[4] || '' }
    : { publisher: ed.publisher || '', edYear: ed.year || ed.edYear || null, format: FORMATS.includes(ed.format) ? ed.format : '', pages: ed.pages || null, isbn: C.isbn13(ed.isbn) || '' };
  const bFields = (bk = {}) => [
    { k: 'title', label: 'Title', value: bk.title }, { k: 'author', label: 'Author', value: bk.author },
    { k: 'publisher', label: 'Publisher', value: bk.publisher }, { k: 'edYear', label: 'Edition year', type: 'number', value: bk.edYear },
    { k: 'format', label: 'Format', type: 'select', opts: FORMATS, value: bk.format || 'Hardback' },
    { k: 'isbn', label: 'ISBN', value: bk.isbn },
    { k: 'year', label: 'First published', type: 'number', value: bk.year }, { k: 'pages', label: 'Pages', type: 'number', value: bk.pages },
    { k: 'status', label: 'Reading', type: 'select', opts: [['read', 'Read'], ['reading', 'Reading now'], ['want', 'Want to read']], value: bk.status || 'read' },
    { k: 'rating', label: 'My rating', type: 'select', opts: [['', 'No rating'], ['5', '★★★★★'], ['4', '★★★★'], ['3', '★★★'], ['2', '★★'], ['1', '★']], value: bk.rating ? String(bk.rating) : '' },
    { k: 'started', label: 'Started', type: 'date', value: bk.started }, { k: 'finished', label: 'Finished', type: 'date', value: bk.finished },
    { k: 'page', label: 'Page I\'m on', type: 'number', value: bk.page }, ...(shelfNames().length ? [{ k: 'shelf', label: 'Shelf', type: 'select', opts: [['', 'Not on a shelf'], ...shelfNames()], value: bk.shelf || '' }] : []),
    { k: 'series', label: 'Series', value: bk.series }, { k: 'seriesNo', label: 'Number in the series', value: bk.seriesNo },
    { k: 'genre', label: 'Genre', value: bk.genre }, { k: 'notes', label: 'Notes', type: 'area', value: bk.notes },
  ];

  /* What the scanner pops up for an ISBN: the book and edition from the catalogue, or null. */
  const lookIsbn = async code => {
    await Promise.all([C.loadCat('books'), C.loadEditions()]);
    const hit = C.findIsbn(code), c = hit && C.cat.books.find(it => it.x === hit[0]);
    if (!c) return null;
    const doc = { ...fromCat(c), ...edDoc(hit[1]) };
    return { doc, title: doc.title, sub: [doc.author, doc.publisher, doc.edYear, doc.format].filter(Boolean).join(' · '), art: C.bookCover(doc), owned: C.list('book').some(x => C.isbn13(x.isbn) === code) };
  };

  C.addBook = ({ edit = null, scan = false, stack = false, work = null, isbn = '', query = '' } = {}) => {
    if (stack) return scanStack();
    const U = C.ui;
    let cover = null;
    const b = C.open(`${C.head(edit ? 'Edit book' : 'Add a book', edit ? '' : 'Type the title, the author or the ISBN. Then choose your edition.')}
      <div id="bstep"></div><p class="status"></p><div id="bmain"></div>`);
    const main = b.querySelector('#bmain'), step = b.querySelector('#bstep');

    /* Step 3: the details, ready to edit before the book goes on the shelf. */
    const showForm = bk => {
      cover = null;
      const fields = bFields(bk), ref = C.bookArt(bk);
      const summary = [bk.publisher, bk.edYear, bk.format].filter(Boolean).join(' · ');
      main.innerHTML = `${!edit ? `<div class="chosen">${bk.isbnCover ? `<span class="bcover">${C.bookCover(bk)}</span>` : ref ? `<span class="bcover">${C.sprite(ref, 'cover')}</span>` : ''}<p><b>${e(bk.title || 'A new book')}</b>${bk.author ? `<br><span>${e(bk.author)}</span>` : ''}${summary ? `<br><small>${e(summary)}</small>` : ''}</p>${bk._work ? '<button class="link" data-back>Another edition</button>' : ''}</div>` : ''}
        ${C.form(fields)}<div class="field"><span>${ref || bk.isbnCover ? 'Cover' : 'Cover photo (optional)'}</span>${bk.isbnCover && !C.photoUrl(bk.cover) ? `<div class="artpick bookpick"><span class="bcover">${C.bookCover(bk)}</span>${U.drop('bc', 'Use a photo of my copy instead')}</div>` : ref ? `<div class="artpick bookpick"><span class="bcover">${C.sprite(ref, 'cover')}</span>${U.drop('bc', 'Use a photo of my copy instead')}</div>` : U.drop('bc', 'Add a photo of the cover')}</div>
        <div class="actions">${edit ? '<button class="btn danger left" data-del>Remove book</button>' : ''}<button class="btn" data-save>${edit ? 'Save changes' : 'Put it on the shelf'}</button></div>`;
      U.bindDrop(b, '#bc', f => { cover = f; });
      main.querySelector('[data-back]')?.addEventListener('click', () => editionsStep(bk._work, bk._eds));
      main.querySelector('[data-save]').onclick = async () => {
        const x = C.read(b, fields);
        if (!x.title || !x.author) { U.status(b, 'A book needs a title and an author.', true); return; }
        if (x.isbn) x.isbn = C.isbn13(x.isbn) || x.isbn;
        main.querySelector('[data-save]').disabled = true;
        let cv = bk.cover || null;
        if (cover) { U.status(b, U.working('Storing the cover…')); cv = await C.storePhoto(cover); }
        const art = (C.spriteOk(bk.art) ? bk.art : C.bookArt(x)) || '';
        if (x.status === 'reading' && !x.started) x.started = C.today();
        if (x.status === 'read' && edit && edit.status !== 'read' && !x.finished) x.finished = C.today();
        const doc = { kind: 'book', ...x, rating: x.rating ? +x.rating : null, cover: cv, art, isbnCover: !C.photoUrl(cv) && !!bk.isbnCover && !!x.isbn && x.isbn === bk.isbn, color: bk.color || '', shelf: x.shelf ?? bk.shelf ?? '', order: edit?.order ?? null, added: edit?.added || C.today() };
        await C.save(edit?.id || C.id('b'), doc); C.close(); C.sfx('page');
        if (!edit) { const more = moreBy(doc.author); C.toast('On the shelf', `${doc.title} · ${doc.author}`, C.sealSvg('book', true), more.length ? { action: [`More by ${surname(doc.author)}`, () => pickMore(doc.author)] } : {}); }
      };
      main.querySelector('[data-del]')?.addEventListener('click', () => C.removeMany([edit.id], 'Book removed', `${edit.title} · ${edit.author}`));
    };
    if (edit) { showForm(edit); return; }

    /* Step 2: the editions, one row per printing, so you can pick the publisher and format you own. */
    /* With no picture on record for an edition, its row shows the book's cover with the publisher's name across it. */
    const edFallback = (work, x) => `${C.bookCover({ ...work, cover: null })}<span class="edpub">${e(shortPub(x.publisher) || '')}</span>`;
    const editionsStep = (work, eds) => {
      /* Grouped by format (hardbacks, then paperbacks…), keeping the catalogue's order inside each group. */
      const ORDER = ['Hardback', 'Special edition', 'Paperback', 'Pocket', 'Audiobook', 'Ebook', ''];
      const list = (eds || C.editionsFor(work._x)).map(edDoc).map((x, i) => [x, i]).sort((a, b) => ORDER.indexOf(a[0].format) - ORDER.indexOf(b[0].format) || a[1] - b[1]).map(([x]) => x);
      const have = new Set(C.list('book').map(x => x.isbn).filter(Boolean));
      if (!list.length) { U.status(b, 'No editions on record for this book. Fill in yours below.'); showForm({ ...work, _work: null }); return; }
      U.status(b, `${C.plural(list.length, 'edition')} on record. Which one is yours?`);
      const pubs = new Set(list.map(x => shortPub(x.publisher))).size;
      main.innerHTML = `<div class="chosen"><span class="bcover">${C.bookCover(work)}</span><p><b>${e(work.title)}</b><br><span>${e([work.author, work.year].filter(Boolean).join(' · '))}</span><br><small>${C.plural(pubs, 'publisher')}${eds ? ' · suggested by Claude, so check the ISBN on your copy' : ' · from Open Library'}</small></p><button class="link" data-restart>Search again</button></div>
        <div class="editions" role="list">${list.map((x, i) => `${i === 0 || list[i - 1].format !== x.format ? `<p class="edfmt" role="heading" aria-level="3">${e({ Hardback: 'Hardbacks', 'Special edition': 'Special editions', Paperback: 'Paperbacks', Pocket: 'Pocket editions', Audiobook: 'Audiobooks', Ebook: 'Ebooks' }[x.format] || 'Format not recorded')}</p>` : ''}<button class="edition" role="listitem" data-i="${i}"><span class="edthumb bcover">${C.isbnCover(x.isbn, edFallback(work, x))}</span><span class="pub">${e(x.publisher || 'Unknown publisher')}</span><span class="meta">${e([x.edYear, x.format, x.pages && `${x.pages} pages`].filter(Boolean).join(' · '))}</span><span class="isbn">${x.isbn ? e(fmtIsbn(x.isbn)) : 'No ISBN'}${have.has(x.isbn) ? ' <em>on your shelf</em>' : ''}</span></button>`).join('')}
        <button class="edition other" data-i="-1"><span class="edthumb bcover blank"></span><span class="pub">A different edition</span><span class="meta">Type the publisher and details yourself</span></button></div>`;
      main.querySelector('[data-restart]').onclick = () => { step.querySelector('#bqi')?.focus(); main.innerHTML = ''; U.status(b, ''); };
      main.querySelector('.editions').onclick = ev => {
        const r = ev.target.closest('[data-i]'); if (!r) return;
        const i = +r.dataset.i, ed = i < 0 ? { publisher: '', edYear: null, format: '', pages: null, isbn: '' } : list[i];
        U.status(b, 'Check the details, then put it on the shelf.');
        showForm({ ...work, ...ed, isbnCover: !!(ed.isbn && C.coversSeen.has(ed.isbn)), _work: work, _eds: eds });
        b.querySelector('#bmain').scrollIntoView({ block: 'nearest' });
      };
    };

    /* Claude, for a book or an ISBN the catalogue does not hold. */
    const ask = async prompt => {
      U.status(b, U.working('Asking Claude…')); main.innerHTML = '';
      try {
        await Promise.all([C.loadCat('books'), C.loadEditions()]);
        const r = await C.ask(prompt, []); const list = (r?.candidates || []).filter(c => c.title && c.author).slice(0, 5);
        if (!list.length) { U.status(b, 'No match. Fill it in below.'); showForm({}); return; }
        const works = list.map(c => {
          const m = C.bookFor(c.title, c.author);
          const w = { title: c.title, author: c.author, year: c.year || null, genre: c.genre || m?.g || '', color: C.safeColor(c.color, '') || m?.c || '', confidence: c.confidence };
          if (m) Object.assign(w, { art: `b:${m.x}`, color: m.c || w.color, _x: m.x });
          const eds = (c.editions || []).filter(x => x && x.publisher);
          return { w, eds: m && C.editionsFor(m.x).length && !eds.some(x => x.isbn) ? null : eds };
        });
        if (works.length === 1) { editionsStep(works[0].w, works[0].eds); return; }
        U.status(b, 'Which book is it?');
        main.innerHTML = `<div class="cands">${works.map(({ w }, i) => `<button class="cand" data-i="${i}"><span><span class="bcover" style="display:block;width:34px">${C.bookCover(w)}</span></span><span><b>${e(w.title)}</b><small>${e([w.author, w.year].filter(Boolean).join(' · '))}</small></span><em>${w.confidence != null ? `${Math.round(w.confidence * 100)}%` : ''}</em></button>`).join('')}</div>`;
        main.querySelector('.cands').onclick = ev => { const r = ev.target.closest('[data-i]'); if (!r) return; const { w, eds } = works[+r.dataset.i]; editionsStep(w, w._x != null && C.editionsFor(w._x).length ? null : eds); };
      } catch (err) { U.status(b, e(C.askError(err)), true); showForm({}); }
    };
    const byIsbn = async raw => {
      const code = C.isbn13(raw);
      if (!code) { U.status(b, 'An ISBN has 10 or 13 digits.', true); return; }
      U.status(b, U.working('Looking up the ISBN…')); main.innerHTML = '';
      await Promise.all([C.loadCat('books'), C.loadEditions()]);
      const hit = C.findIsbn(code), c = hit && C.cat.books.find(it => it.x === hit[0]);
      if (c) { U.status(b, 'Found your edition. Check the details, then put it on the shelf.'); showForm({ ...fromCat(c), ...edDoc(hit[1]), _work: fromCat(c) }); return; }
      ask(`${BPROMPT}\nWhich book and edition has the ISBN ${code}? Return just that book, with that edition first in its editions and its isbn set to ${code}. If you do not know it, return no candidates.`);
    };

    /* Step 1: one box for the title, the author or the ISBN, with the barcode as a shortcut. */
    step.innerHTML = `<form id="bq" class="ta-form"><div class="ta-wrap"><input class="search" id="bqi" placeholder="Title, author or ISBN" aria-label="Book title, author or ISBN" autocomplete="off"></div><button class="btn">Find</button></form>
      <div class="scanrow"><button class="btn ghost" data-scan><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7V4h3M18 4h3v3M21 17v3h-3M6 20H3v-3M7 8v8M10 8v8M12.5 8v8M15 8v8M17 8v8" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>Scan the barcode</button><button class="link" data-stack>Or scan a whole stack</button></div>`;
    const input = step.querySelector('#bqi');
    C.typeahead(input, {
      source: async q => { if (looksIsbn(q)) return []; await C.loadCat('books'); return C.searchCat(C.cat.books, q, 8); },
      row: c => `${C.bookThumb(c.x)}<span><b>${e(c.t)}</b><small>${e([c.a, c.y].filter(Boolean).join(' · '))}</small></span>`,
      empty: 'Not in the catalogue. Press Find to ask Claude.',
      pick: async c => { U.status(b, U.working('Gathering the editions…')); await C.loadEditions(); editionsStep(fromCat(c)); },
    });
    step.querySelector('#bq').onsubmit = ev => {
      ev.preventDefault(); const q = input.value.trim(); if (!q) return;
      if (looksIsbn(q)) { byIsbn(q); return; }
      ask(`${BPROMPT}\nFind books matching: "${q.replace(/"/g, "'")}"`);
    };
    const scanNow = () => C.scanner({ title: 'Scan the barcode', lookup: lookIsbn, onPick: code => { input.value = code; byIsbn(code); } });
    step.querySelector('[data-scan]').onclick = scanNow;
    step.querySelector('[data-stack]').onclick = () => scanStack();
    if (scan) scanNow(); else input.focus();
    C.loadEditions();
    if (work) { U.status(b, U.working('Gathering the editions…')); C.loadEditions().then(() => editionsStep(fromCat(work))); }
    else if (isbn) { input.value = isbn; byIsbn(isbn); }
    else if (query) { input.value = query; step.querySelector('#bq').requestSubmit(); }
  };

  /* ---------- smarter adding ---------- */
  const owned = () => new Set(C.list('book').map(b => `${clean(b.title).toLowerCase()}|${surname(b.author).toLowerCase()}`));
  const moreBy = author => { const o = owned(), s = surname(author).toLowerCase(); return (C.cat.books || []).filter(c => surname(c.a).toLowerCase() === s && String(c.a).toLowerCase() === String(author).toLowerCase() && !o.has(`${clean(c.t).toLowerCase()}|${s}`)).sort((a, b) => (a.y || 9999) - (b.y || 9999)).slice(0, 8); };
  function pickMore(author) {
    const list = moreBy(author); if (!list.length) return;
    const b = C.open(`${C.head(`More by ${e(author)}`, 'From the catalogue, oldest first. Pick one to choose its edition.')}<div class="morebooks">${list.map((c, i) => `<button data-i="${i}"><span class="bcover">${C.bookThumb(c.x)}</span><b>${e(c.t)}</b><small>${e(c.y || '')}${c.s ? ` · ${e(c.s)}${c.n ? ` ${e(c.n)}` : ''}` : ''}</small></button>`).join('')}</div>`);
    b.querySelector('.morebooks').onclick = ev => { const r = ev.target.closest('[data-i]'); if (r) C.addBook({ work: list[+r.dataset.i] }); };
  }
  /* A stack of books: photograph each barcode (pick several photos at once), then shelve the ones that were found. */
  function scanStack() {
    const U = C.ui, queue = [];
    const b = C.open(`${C.head('Scan a stack', 'Scan each barcode in turn, or photograph the spines of the whole stack at once. Every book found joins the list below.')}
      <div class="scanrow"><button class="btn" data-live>Scan the barcodes</button><label class="btn ghost spinebtn"><input type="file" accept="image/*" capture="environment" multiple aria-label="Photo of the spines" hidden>Photograph the spines</label><label class="link"><input type="file" accept="image/*" multiple aria-label="Barcode photos" hidden>Or choose photos of the barcodes</label></div>
      <p class="fine">Spines: stand the stack on its side so every spine faces the camera, and take one photo. Claude reads the titles from it.</p>
      <ul class="queue" aria-live="polite"></ul><p class="status"></p>
      <div class="actions"><label class="sel"><span>Mark them</span><select id="ssst"><option value="read">Read</option><option value="want">Want to read</option><option value="reading">Reading now</option></select></label><button class="btn" data-save disabled>Put them on the shelf</button></div>`);
    const list = b.querySelector('.queue'), save = b.querySelector('[data-save]');
    const draw = () => {
      list.innerHTML = queue.map((q, i) => `<li class="${q.state}">${q.doc ? `<span class="bcover">${C.bookCover(q.doc)}</span>` : '<span class="bcover blank"></span>'}<span><b>${e(q.doc?.title || q.title || (q.state === 'reading' ? (q.spines ? 'Reading the spines…' : 'Reading the barcode…') : q.isbn ? `ISBN ${q.isbn}` : q.note || 'No barcode found'))}</b><small>${e(q.doc ? [q.doc.author, q.doc.publisher, q.doc.edYear].filter(Boolean).join(' · ') : q.state === 'miss' ? [q.author, 'Not in the catalogue'].filter(Boolean).join(' · ') : q.state === 'bad' ? 'Try a sharper photo' : '')}</small></span>
        ${q.doc ? `<input type="checkbox" data-i="${i}" ${q.on ? 'checked' : ''} aria-label="Shelve ${e(q.doc.title)}">` : q.state === 'miss' ? `<button class="link" data-look="${i}">Look it up</button>` : ''}</li>`).join('');
      const n = queue.filter(q => q.doc && q.on).length; save.disabled = !n; save.textContent = n ? `Put ${C.plural(n, 'book')} on the shelf` : 'Put them on the shelf';
    };
    list.addEventListener('change', ev => { const i = ev.target.dataset.i; if (i != null) { queue[+i].on = ev.target.checked; draw(); } });
    list.addEventListener('click', ev => { const l = ev.target.closest('[data-look]'); if (l) { const q = queue[+l.dataset.look]; C.addBook(q.isbn ? { isbn: q.isbn } : { query: [q.title, q.author].filter(Boolean).join(' ') }); } });
    /* One photo of the spines: Claude reads every title, and each is matched to the catalogue (and its edition, where the publisher can be read). */
    const spineIn = b.querySelector('.spinebtn input');
    spineIn.addEventListener('change', async ev => {
      const files = [...ev.target.files]; ev.target.value = ''; if (!files.length) return;
      await Promise.all([C.loadCat('books'), C.loadEditions()]);
      for (const f of files) {
        const wait = { state: 'reading', on: true, spines: true }; queue.push(wait); draw();
        let books = [];
        try {
          const r = await C.ask('This photo shows the spines of a stack or shelf of books. Read every spine you can, in order. Return {"books":[{"title":"title as printed","author":"author as printed, or empty","publisher":"publisher or imprint printed on the spine, or empty"}]}. Leave out any spine you cannot read.', [await C.shrink(f, 1600)], 'complex');
          books = (r?.books || []).filter(x => x && x.title);
        } catch { /* falls through to the empty case */ }
        queue.splice(queue.indexOf(wait), 1);
        if (!books.length) { queue.push({ state: 'bad', on: false, note: 'No spines could be read in that photo' }); draw(); continue; }
        for (const s of books) {
          const c = C.searchCat(C.cat.books, `${s.title} ${s.author || ''}`, 3).find(it => C.bookKey(it.t) === C.bookKey(s.title)) || C.searchCat(C.cat.books, s.title, 1)[0];
          if (c && C.bookKey(c.t).split(' ')[0] === C.bookKey(s.title).split(' ')[0]) {
            const eds = C.editionsFor(c.x), pub = shortPub(s.publisher || '').toLowerCase();
            const ed = pub && eds.find(x => shortPub(x[0]).toLowerCase() === pub);
            if (queue.some(q => q.doc && C.bookKey(q.doc.title) === C.bookKey(c.t))) continue;
            queue.push({ isbn: ed?.[4] || '', doc: { ...fromCat(c), ...(ed ? edDoc(ed) : {}) }, state: 'found', on: true }); C.sfx('flip');
          } else queue.push({ state: 'miss', on: true, title: s.title, author: s.author || '' });
          draw();
        }
      }
    });
    b.querySelector('[data-live]').onclick = () => C.scanner({ title: 'Scan a stack', multi: true, lookup: lookIsbn, onSpines: () => spineIn.click(),
      onAdd: (code, info) => { if (queue.some(q => q.isbn === code)) return; queue.push(info ? { isbn: code, doc: info.doc, state: 'found', on: true } : { isbn: code, state: 'miss', on: true }); draw(); } });
    b.querySelector('.scanrow input').addEventListener('change', async ev => {
      const files = [...ev.target.files]; ev.target.value = '';
      await Promise.all([C.loadCat('books'), C.loadEditions()]);
      for (const f of files) {
        const q = { state: 'reading', on: true }; queue.push(q); draw();
        try {
          const code = C.isbn13(await U.readBarcode(f)); q.isbn = code;
          const hit = code && C.findIsbn(code), c = hit && C.cat.books.find(it => it.x === hit[0]);
          if (c) { q.doc = { ...fromCat(c), ...edDoc(hit[1]) }; q.state = 'found'; C.sfx('flip'); }
          else q.state = code ? 'miss' : 'bad';
        } catch { q.state = 'bad'; }
        draw();
      }
    });
    save.onclick = async () => {
      const st = b.querySelector('#ssst').value, take = queue.filter(q => q.doc && q.on);
      save.disabled = true;
      await C.saveMany(take.map(q => { const { _x, ...d } = q.doc; return [C.id('b'), { kind: 'book', ...d, status: st, rating: null, cover: null, shelf: '', ...(st === 'reading' ? { started: C.today() } : {}), added: C.today() }]; }));
      C.close(); C.sfx('page'); C.toast('Shelved', `${C.plural(take.length, 'book')} from the stack.`, C.sealSvg('book', true));
    };
  }

  $('#bk-sort').addEventListener('change', ev => { sort = ev.target.value; try { localStorage.setItem('collectionism:bsort', sort); } catch {} render(); });
  $('#bk-q').addEventListener('input', render);
  $('#bk-add').onclick = () => C.addBook();
  $('#bk-pick').onclick = () => { picking = !picking; picked.clear(); render(); };
  C.bookProgress = progress;
  C.mod.books = { render, show: () => { C.loadCat('books').then(render); render(); }, open: detail };
})();
