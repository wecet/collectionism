/* The whisky cabinet: one shelf per set (or any grouping you like), drag and drop across shelves, set completion. */
(() => {
  const { e, $ } = C;
  let brand = 'all', dragging = false, sorts = [];
  const shelves = () => C.list('shelf').sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const shelfOf = id => shelves().find(s => (s.items || []).includes(id));
  const words = s => String(s || '').toLowerCase().replace(/[^a-z0-9.]+/g, ' ').trim().split(' ').filter(Boolean);
  C.setProgress = set => {
    const items = C.list('whiskey').filter(w => w.setId === set.id);
    const members = (set.members || []).map(m => {
      const need = words(m); const have = items.some(w => { const hay = words(`${w.name} ${w.line} ${w.size} ${w.edition} ${w.year || ''} ${C.sizeLabel(w)}`); return need.every(x => hay.includes(x)); });
      return { name: m, have };
    });
    const total = +set.total || members.length || 0;
    const have = members.length ? members.filter(m => m.have).length : Math.min(items.length, total || items.length);
    return { have, total, items, members, complete: total > 0 && have >= total };
  };

  function render() {
    if (dragging) return;
    const all = C.list('whiskey'), sh = shelves(), sets = C.list('set');
    const placed = new Set(sh.flatMap(s => s.items || []));
    const loose = all.filter(w => !placed.has(w.id)).length;
    const done = sets.filter(s => C.setProgress(s).complete).length;
    const jw = all.filter(w => C.brandOf(w) === 'jw').length, jd = all.filter(w => C.brandOf(w) === 'jd').length;
    $('#wh-sub').textContent = `${C.plural(all.length, 'bottle')} · ${jw} Johnnie Walker · ${jd} Jack Daniel's${sets.length ? ` · ${done} of ${C.plural(sets.length, 'set')} complete` : ''}`;
    $('#wh-inv').textContent = loose ? `Inventory (${loose} unshelved)` : 'Inventory';
    $('#wh-brand').innerHTML = [['all', 'All'], ['jw', 'Johnnie Walker'], ['jd', "Jack Daniel's"], ['other', 'Other']].map(([k, l]) => `<button data-b="${k}" aria-pressed="${brand === k}">${l}</button>`).join('');
    sorts.forEach(s => s.destroy()); sorts = [];
    const cab = $('#cabinet');
    if (!sh.length) { cab.innerHTML = `<p class="emptycab">No shelves yet. Use <b>+ Shelf</b> to put one up, choosing how many bottles it holds.${all.length ? ` ${all.length === 1 ? 'Your bottle waits' : `Your ${all.length} bottles wait`} in the inventory.` : ''}</p>`; return; }
    cab.innerHTML = sh.map(s => {
      const set = s.setId ? C.get(s.setId) : null, pr = set ? C.setProgress(set) : null;
      const items = (s.items || []).map(C.get).filter(Boolean);
      const cap = Math.max(1, +s.capacity || items.length || 1);
      const ghosts = Array.from({ length: Math.max(0, cap - items.length) }, (_, i) => `<i class="ghostslot" style="left:calc(10px + ${items.length + i} * (var(--sw) + 4px))"></i>`).join('');
      return `<div class="shelf" data-id="${e(s.id)}">
        <div class="plate"><span>${e(s.name || set?.name || 'Shelf')}</span>${pr && pr.total ? `<em>${pr.have}/${pr.total}${pr.complete ? ' · complete' : ''}</em>` : `<em>${items.length}/${cap}</em>`}<button data-menu aria-label="Shelf settings for ${e(s.name)}">⋯</button></div>
        <div class="slots${items.length >= cap ? ' full' : ''}" style="--cap:${cap}" data-shelf="${e(s.id)}" data-cap="${cap}" title="${items.length >= cap ? '' : 'Click an empty space to add a bottle'}">
          ${items.map(w => `<button class="btl" data-w="${e(w.id)}" aria-label="${e(w.name)} ${e(C.sizeLabel(w))}" style="${brand !== 'all' && C.brandOf(w) !== brand ? 'opacity:.18' : ''}">${C.bottle(w, 150)}</button>`).join('')}${ghosts}
        </div><div class="plank"></div>${pr && pr.total ? `<div class="meter"><i style="width:${Math.round(pr.have / pr.total * 100)}%"></i></div>` : ''}</div>`;
    }).join('');
    cab.querySelectorAll('.slots').forEach(el => sorts.push(Sortable.create(el, {
      group: { name: 'bottles', put: to => to.el.querySelectorAll('.btl').length < +to.el.dataset.cap },
      draggable: '.btl', animation: 180, ghostClass: 'sortable-ghost', chosenClass: 'sortable-chosen', disabled: !C.canWrite,
      onStart: () => { dragging = true; }, onEnd: moved,
    })));
    sorts.push(Sortable.create(cab, { draggable: '.shelf', handle: '.plate', animation: 200, filter: '[data-menu]', preventOnFilter: false, disabled: !C.canWrite, onStart: () => { dragging = true; }, onEnd: reorderShelves }));
  }
  async function moved(ev) {
    dragging = false;
    const ids = [ev.from, ev.to].filter((x, i, a) => a.indexOf(x) === i);
    const pairs = ids.map(el => { const s = C.get(el.dataset.shelf); return [s.id, { ...s, items: [...el.querySelectorAll('.btl')].map(b => b.dataset.w) }]; })
      .filter(([id, s]) => JSON.stringify(s.items) !== JSON.stringify(C.get(id).items || []));
    if (pairs.length) await C.saveMany(pairs); else render();
  }
  async function reorderShelves() {
    dragging = false;
    const order = [...$('#cabinet').querySelectorAll('.shelf')].map(x => x.dataset.id);
    const pairs = order.map((id, i) => [id, { ...C.get(id), order: i }]).filter(([id], i) => C.get(id).order !== i);
    if (pairs.length) await C.saveMany(pairs); else render();
  }

  /* ---------- dialogs ---------- */
  function detail(id) {
    const w = C.get(id); if (!w) return;
    const s = shelfOf(id), set = w.setId ? C.get(w.setId) : null, pr = set ? C.setProgress(set) : null;
    const ph = C.photoUrl(w.photo);
    const b = C.open(`${C.head(`<span class="label">${e(C.brandName(C.brandOf(w)))}</span>`)}
      <div class="detail"><div class="pic">${ph ? `<img src="${e(ph)}" alt="Photo of ${e(w.name)}">` : C.bottle({ ...w, ml: 700, size: '70cl' }, 300)}</div>
      <div><h2>${e(w.name)}</h2><dl class="kv">
        <dt>Size</dt><dd>${e(C.sizeLabel(w))} ${e(w.format && w.format !== 'bottle' ? `· ${w.format}` : '')}</dd>
        ${w.edition ? `<dt>Edition</dt><dd>${e(w.edition)}</dd>` : ''}${w.year ? `<dt>Year</dt><dd>${e(w.year)}</dd>` : ''}${w.abv ? `<dt>ABV</dt><dd>${e(w.abv)}%</dd>` : ''}
        ${set ? `<dt>Set</dt><dd>${e(set.name)}${pr.total ? ` · ${pr.have} of ${pr.total}` : ''}</dd>` : ''}
        <dt>Shelf</dt><dd>${s ? e(s.name) : 'In the inventory'}</dd><dt>Added</dt><dd>${e(C.fmtDate(w.added))}</dd>
        ${w.notes ? `<dt>Notes</dt><dd>${e(w.notes)}</dd>` : ''}</dl>
        ${pr && pr.members.length ? `<h3>${e(set.name)}</h3><ul class="checks">${pr.members.map(m => `<li class="${m.have ? 'have' : ''}">${e(m.name)}</li>`).join('')}</ul>` : ''}
      </div></div>
      <div class="actions">${s ? '<button class="btn ghost left" data-off>Take off the shelf</button>' : ''}<button class="btn ghost" data-edit>Edit</button></div>`);
    b.querySelector('[data-edit]').onclick = () => C.addWhiskey({ edit: w });
    b.querySelector('[data-off]')?.addEventListener('click', async () => { await C.save(s.id, { ...s, items: s.items.filter(x => x !== id) }); C.close(); });
  }
  function rows(list) {
    return list.map(w => { const s = shelfOf(w.id), set = w.setId ? C.get(w.setId) : null; return `<button class="row" data-w="${e(w.id)}"><span class="th">${C.bottle(w, 120)}</span><span><b>${e(w.name)}</b><small>${e([C.sizeLabel(w), w.format !== 'bottle' ? w.format : '', set?.name, s ? `on ${s.name}` : 'not on a shelf'].filter(Boolean).join(' · '))}</small></span><span aria-hidden="true">›</span></button>`; }).join('') || '<p class="sub">Nothing matches.</p>';
  }
  function listDialog({ title, sub, pool, onPick, extra = '' }) {
    const b = C.open(`${C.head(title, sub)}<input class="search" style="width:100%" id="iq" type="search" placeholder="Search by name, size or set" aria-label="Search bottles"><div class="list" id="il"></div>${extra}`);
    const draw = () => { const q = b.querySelector('#iq').value.toLowerCase(); const set = id => C.get(id)?.name || ''; b.querySelector('#il').innerHTML = rows(pool().filter(w => `${w.name} ${w.line} ${C.sizeLabel(w)} ${w.format} ${set(w.setId)} ${w.edition}`.toLowerCase().includes(q))); };
    b.querySelector('#iq').addEventListener('input', draw);
    b.querySelector('#il').addEventListener('click', ev => { const r = ev.target.closest('[data-w]'); if (r) onPick(r.dataset.w); });
    draw(); return b;
  }
  function inventory() {
    const b = listDialog({ title: 'Inventory', sub: `${C.plural(C.list('whiskey').length, 'bottle')} in the house`, pool: () => C.list('whiskey').sort((a, b) => a.name.localeCompare(b.name)), onPick: detail, extra: '<div class="actions"><button class="btn" data-new>+ Add a bottle</button></div>' });
    b.querySelector('[data-new]').onclick = () => C.addWhiskey();
  }
  function fill(shelfId) {
    const s = C.get(shelfId); if (!s || (s.items || []).length >= s.capacity) return;
    const placed = new Set(shelves().flatMap(x => x.items || []));
    const free = s.capacity - (s.items || []).length;
    const b = listDialog({ title: `Fill ${e(s.name)}`, sub: `${C.plural(free, 'space')} left. Pick from bottles not yet on a shelf.`, pool: () => C.list('whiskey').filter(w => !placed.has(w.id)).sort((a, x) => (a.setId === s.setId ? -1 : 0) - (x.setId === s.setId ? -1 : 0)),
      onPick: async id => { const cur = C.get(shelfId); if ((cur.items || []).length >= cur.capacity) return; await C.save(shelfId, { ...cur, items: [...(cur.items || []), id] }); placed.add(id); if ((cur.items || []).length + 1 >= cur.capacity) C.close(); else b.querySelector('#iq').dispatchEvent(new Event('input')); },
      extra: '<div class="actions"><button class="btn ghost" data-new>A bottle not in the inventory yet</button></div>' });
    b.querySelector('[data-new]').onclick = () => C.addWhiskey({ shelfId });
  }
  function shelfForm(s = null) {
    const sets = C.list('set'), set = s?.setId ? C.get(s.setId) : null;
    const b = C.open(`${C.head(s ? 'Shelf settings' : 'Put up a shelf', s ? '' : 'A shelf can hold one set, or any bottles you like.')}
      <div class="grid2"><label class="field"><span>Name on the plate</span><input id="sn" value="${e(s?.name || '')}" placeholder="Red Label, every size"></label>
      <label class="field"><span>Capacity (bottles)</span><input id="sc" type="number" min="1" max="40" value="${e(s?.capacity || 6)}"></label></div>
      <label class="field"><span>Set on this shelf</span><select id="ss"><option value="">No set</option>${sets.map(x => `<option value="${e(x.id)}" ${x.id === s?.setId ? 'selected' : ''}>${e(x.name)}</option>`).join('')}<option value="__new">New set…</option></select></label>
      <div id="setbox"></div><p class="status"></p>
      <div class="actions">${s ? '<button class="btn danger left" data-del>Take the shelf down</button>' : ''}<button class="btn" data-save>${s ? 'Save' : 'Put it up'}</button></div>`);
    const box = b.querySelector('#setbox');
    const setFields = x => {
      box.innerHTML = `<div class="grid2"><label class="field"><span>Set name</span><input id="xn" value="${e(x?.name || '')}" placeholder="Jack Daniel's x McLaren"></label><label class="field"><span>Bottles in the full set</span><input id="xt" type="number" min="0" value="${e(x?.total || '')}"></label></div>
        <label class="field"><span>Members, one per line (optional, used for the checklist)</span><textarea id="xm" rows="4" placeholder="5cl&#10;20cl&#10;70cl">${e((x?.members || []).join('\n'))}</textarea></label>
        <button class="btn ghost small" data-ask>Ask Claude to list this set</button>`;
      box.querySelector('[data-ask]').onclick = async () => {
        const name = box.querySelector('#xn').value.trim(); if (!name) return;
        const st = b.querySelector('.status'); st.innerHTML = '<span class="spin"></span>Asking Claude…';
        try { const r = await C.ask(`List every release in the collectible whisky set or series "${name.replace(/"/g, "'")}". Return {"total":number,"members":["short distinguishing name for each, like 5cl or 2023 Edition"],"note":"how sure you are, one sentence"}. Only real releases.`);
          box.querySelector('#xm').value = (r.members || []).join('\n'); box.querySelector('#xt').value = r.total || (r.members || []).length; st.textContent = r.note || 'Check the list against your own records.'; }
        catch (err) { st.textContent = C.askError(err); }
      };
    };
    const sel = b.querySelector('#ss');
    const sync = () => { box.innerHTML = ''; if (sel.value === '__new') setFields(null); else if (sel.value) setFields(C.get(sel.value)); };
    sel.onchange = sync; sync();
    b.querySelector('[data-save]').onclick = async () => {
      const cap = Math.max(1, Math.min(40, +b.querySelector('#sc').value || 6));
      const pairs = []; let setId = sel.value;
      if (setId) {
        const xn = box.querySelector('#xn').value.trim(), xt = +box.querySelector('#xt').value || 0, xm = box.querySelector('#xm').value.split('\n').map(x => x.trim()).filter(Boolean);
        if (!xn) { b.querySelector('.status').textContent = 'Name the set.'; return; }
        if (setId === '__new') setId = C.id('set');
        pairs.push([setId, { kind: 'set', ...(C.get(setId) || {}), name: xn, total: xt, members: xm }]);
      }
      const id = s?.id || C.id('sh');
      const items = (s?.items || []).slice(0, cap);
      pairs.push([id, { kind: 'shelf', name: b.querySelector('#sn').value.trim() || (setId ? pairs[0][1].name : 'Shelf'), capacity: cap, setId: setId || '', items, order: s?.order ?? shelves().length }]);
      if (s && s.items?.length > cap) C.toast('Some bottles went back', `${s.items.length - cap} returned to the inventory.`);
      await C.saveMany(pairs); C.close(); C.fillSetShelves();
    };
    b.querySelector('[data-del]')?.addEventListener('click', () => C.removeMany([s.id], 'Shelf taken down', 'Its bottles went back to the inventory.'));
  }

  $('#cabinet').addEventListener('click', ev => {
    const m = ev.target.closest('[data-menu]'); if (m) { shelfForm(C.get(m.closest('.shelf').dataset.id)); return; }
    const btl = ev.target.closest('.btl'); if (btl) { detail(btl.dataset.w); return; }
    const sl = ev.target.closest('.slots'); if (sl && !sl.classList.contains('full')) fill(sl.dataset.shelf);
  });
  $('#wh-brand').addEventListener('click', ev => { const b = ev.target.closest('[data-b]'); if (b) { brand = b.dataset.b; render(); } });
  $('#wh-add').onclick = () => C.addWhiskey();
  $('#wh-shelf').onclick = () => shelfForm();
  $('#wh-inv').onclick = inventory;
  C.whiskeyDetail = detail;
  C.mod.whiskey = { render, show: render, open: detail };
  /* A shelf that holds a set takes that set's bottles that are not on any shelf yet, while it has room. */
  C.fillSetShelves = async () => {
    if (C.readOnly || C.mode === 'sample' || C.mode === 'loading') return;
    const sh = shelves(), placed = new Set(sh.flatMap(x => x.items || [])), pairs = [];
    for (const s of sh) {
      if (!s.setId) continue;
      const items = [...(s.items || [])], room = Math.max(0, (+s.capacity || 0) - items.length);
      const add = C.list('whiskey').filter(w => w.setId === s.setId && !placed.has(w.id)).sort((a, b) => String(a.added || '').localeCompare(String(b.added || ''))).slice(0, room);
      if (!add.length) continue;
      add.forEach(w => placed.add(w.id));
      pairs.push([s.id, { ...C.get(s.id), items: [...items, ...add.map(w => w.id)] }]);
    }
    if (pairs.length) await C.saveMany(pairs);
  };
  { let done = false; const prev = C.afterLoad; C.afterLoad = () => { prev?.(); if (!done) { done = true; C.fillSetShelves(); } }; }
})();
