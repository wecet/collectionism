/* Adding to the inventory: identify from a photo, search by name, scan a barcode, or fill in by hand.
   Claude does the identifying; every answer lands in an editable form before anything is saved. */
(() => {
  const { e, $ } = C;
  const field = f => {
    const v = f.value ?? '';
    const ctl = f.type === 'select' ? `<select id="f-${f.k}">${f.opts.map(o => { const [val, lab] = Array.isArray(o) ? o : [o, o]; return `<option value="${e(val)}"${String(val) === String(v) ? ' selected' : ''}>${e(lab)}</option>`; }).join('')}</select>`
      : f.type === 'area' ? `<textarea id="f-${f.k}" rows="2">${e(v)}</textarea>`
      : f.type === 'check' ? `<label style="display:flex;gap:8px;align-items:center;min-height:44px"><input id="f-${f.k}" type="checkbox" ${v ? 'checked' : ''} style="width:20px;height:20px"> ${e(f.label)}</label>`
      : `<input id="f-${f.k}" type="${f.type || 'text'}" value="${e(v)}" ${f.ph ? `placeholder="${e(f.ph)}"` : ''} ${f.list ? `list="${f.list}"` : ''} autocomplete="off">`;
    return f.type === 'check' ? `<div class="field">${ctl}</div>` : `<label class="field"><span>${e(f.label)}</span>${ctl}</label>`;
  };
  C.form = (fields, cls = 'grid2') => `<div class="${cls}">${fields.map(field).join('')}</div>`;
  C.read = (root, fields) => Object.fromEntries(fields.map(f => { const el = root.querySelector(`#f-${f.k}`); return [f.k, !el ? '' : f.type === 'check' ? el.checked : f.type === 'number' ? (el.value === '' ? null : +el.value) : el.value.trim()]; }));
  const drop = (id, label, sub = '') => `<label class="drop" id="${id}"><input type="file" accept="image/*" aria-label="${e(label)}"><span><b>${e(label)}</b><br><small>${e(sub || 'Click to choose a photo, or drop one here')}</small></span></label>`;
  function bindDrop(root, sel, onFile) {
    const el = root.querySelector(sel), inp = el.querySelector('input');
    const take = f => { if (!f || !/^image\//.test(f.type)) return; const url = URL.createObjectURL(f); el.querySelector('span').innerHTML = `<img src="${url}" alt=""><small>Change photo</small>`; onFile(f); };
    inp.addEventListener('change', () => take(inp.files[0]));
    el.addEventListener('dragover', ev => { ev.preventDefault(); el.classList.add('over'); });
    el.addEventListener('dragleave', () => el.classList.remove('over'));
    el.addEventListener('drop', ev => { ev.preventDefault(); el.classList.remove('over'); take(ev.dataTransfer.files[0]); });
  }
  const status = (root, html, err) => { const s = root.querySelector('.status'); s.className = `status${err ? ' err' : ''}`; s.innerHTML = html; };
  const working = t => `<span class="spin"></span>${e(t)}`;
  function tabs(root, names, show) {
    root.querySelector('.tabs').innerHTML = names.map(([k, l], i) => `<button role="tab" data-t="${k}" aria-selected="${i === 0}">${e(l)}</button>`).join('');
    root.querySelector('.tabs').addEventListener('click', ev => { const b = ev.target.closest('[data-t]'); if (!b) return; root.querySelectorAll('.tabs button').forEach(x => x.setAttribute('aria-selected', String(x === b))); show(b.dataset.t); });
    show(names[0][0]);
  }
  const candList = (root, list, thumb, line, pick) => {
    const box = root.querySelector('.cands');
    if (!list.length) { box.innerHTML = ''; return; }
    box.innerHTML = list.map((c, i) => `<button class="cand" data-i="${i}"><span>${thumb(c)}</span><span><b>${e(line(c)[0])}</b><small>${e(line(c)[1])}</small></span><em>${c.confidence != null ? `${Math.round(c.confidence * 100)}%` : ''}</em></button>`).join('');
    box.onclick = ev => { const b = ev.target.closest('.cand'); if (b) pick(list[+b.dataset.i]); };
  };

  /* ---------------- whisky ---------------- */
  const WPROMPT = `You are cataloguing a private whisky collection that is mostly Johnnie Walker and Jack Daniel's, including miniatures (5cl, 10ml), large bottles, cans and ready-to-drink cocktails, and limited editions or sets (for example Jack Daniel's x McLaren editions or Johnnie Walker limited series).
Return {"candidates":[{"brand":"Johnnie Walker" or "Jack Daniel's" or the real brand,"line":"short product line, e.g. Red Label, Black Label 12 Year, Old No. 7, Tennessee Honey","name":"full product name","size":"e.g. 5cl, 20cl, 70cl, 1L, 330ml","ml":number,"format":"bottle|miniature|can|cocktail|gift set|decanter","edition":"limited edition or series name, or empty","year":number or null,"abv":number or null,"series":"the collectible set this belongs to, or null","labelColor":"#hex main label colour","accentColor":"#hex label text colour","confidence":0 to 1}]}
Give up to 5 candidates, best first. Prefer real products; if unsure of a detail, leave it empty rather than inventing it.`;
  /* A photo is matched against the whole catalogue first, edition for edition, so a hit brings its product shot.
     Only when nothing matches does Claude take a closer look, with the strongest model, for limited and city editions. */
  async function identifyBottle(blob, say) {
    const cat = await C.loadCat('whisky');
    say('Matching it against the catalogue…');
    const index = cat.map((c, i) => `${i}|${c.n}|${c.s || ''}`).join('\n');
    const r1 = await C.ask(`You are matching a photo of a bottle or can against a whisky catalogue. Catalogue lines are index|name|size:\n${index}\n\nReturn {"matches":[{"i":catalogue index,"size":"the size you can read on the bottle, e.g. 70cl, 1L, 5cl, or empty","confidence":0 to 1}]}, up to 3, best first. Only list an entry that is the SAME release as the photo: the same limited edition, city, year, collaboration or series, not merely the same brand or line. If no entry is the same release, return {"matches":[]}.`, [blob]);
    const hits = (r1?.matches || []).filter(m => cat[m.i] && (m.confidence ?? 1) >= .5)
      .map(m => { const it = C.fromWhiskyCat(cat[m.i]); return m.size && m.size !== it.size ? { ...it, size: m.size, ml: C.ml({ size: m.size }), confidence: m.confidence, usePhoto: false } : { ...it, confidence: m.confidence ?? 1, usePhoto: false }; });
    if (hits.length) return { list: hits, fromCat: true };
    say('Not in the catalogue. Taking a closer look at the label…');
    const r2 = await C.ask(`${WPROMPT}\nThis bottle is NOT in the app's catalogue, so it is most likely a limited edition, collaboration, city or year edition, travel-retail exclusive, gift set or older bottling. Read every word on the label, neck, capsule and any box, and name the exact release: series, edition name, year, city or partner. Identify the bottle or can in this photo.`, [blob], 'complex');
    return { list: (r2?.candidates || []).slice(0, 5).map(c => ({ ...c, usePhoto: true })), fromCat: false };
  }
  const wFields = (it = {}) => {
    const sets = C.list('set');
    return [
      { k: 'brand', label: 'Brand', type: 'select', opts: [['Johnnie Walker', 'Johnnie Walker'], ["Jack Daniel's", "Jack Daniel's"], ['Other', 'Other']], value: C.brandOf(it) === 'jw' ? 'Johnnie Walker' : C.brandOf(it) === 'jd' ? "Jack Daniel's" : (it.brand ? 'Other' : 'Johnnie Walker') },
      { k: 'line', label: 'Line', value: it.line, ph: 'Red Label' },
      { k: 'name', label: 'Full name', value: it.name, ph: 'Johnnie Walker Red Label' },
      { k: 'size', label: 'Size', value: it.size, ph: '70cl, 5cl, 330ml' },
      { k: 'format', label: 'Format', type: 'select', opts: ['bottle', 'miniature', 'can', 'cocktail', 'gift set', 'decanter'], value: it.format || 'bottle' },
      { k: 'edition', label: 'Edition', value: it.edition, ph: 'Limited edition, year…' },
      { k: 'year', label: 'Year', type: 'number', value: it.year },
      { k: 'abv', label: 'ABV %', type: 'number', value: it.abv },
      { k: 'setId', label: 'Part of a set', type: 'select', opts: [['', 'Not part of a set'], ...sets.map(s => [s.id, s.name]), ['__new', 'New set…']], value: it.setId || '' },
      { k: 'newSet', label: 'New set name', value: it.series && !sets.some(s => s.name === it.series) ? it.series : '', ph: 'Only for a new set' },
      { k: 'notes', label: 'Notes', type: 'area', value: it.notes },
      { k: 'usePhoto', label: 'Show my photo on the shelf', type: 'check', value: it.usePhoto !== false },
    ];
  };
  C.addWhiskey = ({ shelfId = null, edit = null } = {}) => {
    let photo = null, chosen = edit ? { ...edit } : null;
    const b = C.open(`${C.head(edit ? 'Edit bottle' : 'Add to the cabinet', edit ? '' : 'Identify a bottle from a photo, search for it, or enter it by hand.')}
      <div class="tabs" role="tablist"></div><div id="pane"></div><p class="status"></p><div class="cands"></div><div id="wform"></div>`);
    const showForm = it => {
      chosen = it;
      const fields = wFields(it);
      b.querySelector('#wform').innerHTML = `<h3 style="margin:10px 0">${edit ? '' : 'Check the details'}</h3>
        <div class="field picfield"><span>Picture</span><div class="picrow"><div class="picnow">${C.bottle(it, 120)}</div><div>${drop('wpic', 'Upload a picture', 'The bottle is cut out of the photo and stood up like the catalogue bottles')}${C.photoUrl(it.photo) && !it.photo.cut ? '<button type="button" class="btn small ghost" data-tidy style="margin-top:8px">Cut the bottle out of the current photo</button>' : ''}</div></div></div>
        ${C.form(fields)}<div class="actions">${edit ? '<button class="btn danger left" data-del>Remove bottle</button>' : ''}<button class="btn" data-save>${edit ? 'Save changes' : shelfId ? 'Add and place on shelf' : 'Add to inventory'}</button></div>`;
      let picture = null;
      const takePicture = async src => {
        status(b, working('Cutting the bottle out…'));
        const cut = await C.extract(src, 'bottle', m => status(b, working(m))).catch(() => null);
        if (!cut) { status(b, 'Could not find the bottle in that picture. Try one where the whole bottle is in view.', true); return; }
        picture = { blob: cut };
        b.querySelector('.picnow').innerHTML = `<img class="cutpic" src="${URL.createObjectURL(cut)}" alt="" style="height:120px;width:48px;object-fit:contain;object-position:50% 100%">`;
        const up = b.querySelector('#f-usePhoto'); if (up) up.checked = true;
        status(b, 'Bottle cut out and stood up. Save to use it.');
      };
      bindDrop(b, '#wpic', f => takePicture(f));
      b.querySelector('[data-tidy]')?.addEventListener('click', ev => { ev.currentTarget.remove(); takePicture(C.photoUrl(it.photo)); });
      b.querySelector('[data-save]').onclick = async () => {
        const v = C.read(b, fields);
        if (!v.name && !v.line) { status(b, 'Give the bottle a name or line.', true); return; }
        b.querySelector('[data-save]').disabled = true;
        let setId = v.setId;
        const pairs = [];
        if (setId === '__new' || (!setId && v.newSet)) {
          if (!v.newSet) { status(b, 'Name the new set.', true); b.querySelector('[data-save]').disabled = false; return; }
          setId = C.id('set'); pairs.push([setId, { kind: 'set', name: v.newSet, brand: v.brand, total: 0, members: [] }]);
        }
        const id = edit?.id || C.id('w');
        if (!picture && photo && v.usePhoto) { const cut = await C.extract(photo, 'bottle', m => status(b, working(m))).catch(() => null); if (cut) picture = { blob: cut }; }
        if (picture) { status(b, working('Storing the picture…')); chosen.photo = await C.storePicture(picture.blob, { cut: true }); v.usePhoto = true; }
        else if (photo) { status(b, working('Storing the photo…')); chosen.photo = await C.storePhoto(photo); }
        const doc = { kind: 'whiskey', brand: v.brand, line: v.line, name: v.name || `${v.brand} ${v.line}`, size: v.size, ml: C.ml({ size: v.size }), format: v.format, edition: v.edition, year: v.year, abv: v.abv, setId: setId || '', notes: v.notes, usePhoto: v.usePhoto, labelColor: chosen?.labelColor || '', accentColor: chosen?.accentColor || '', art: C.spriteOk(chosen?.art) ? chosen.art : '', photo: chosen?.photo || null, added: edit?.added || C.today() };
        pairs.push([id, doc]);
        if (shelfId) { const sh = C.get(shelfId); if (sh && (sh.items || []).length < sh.capacity) pairs.push([shelfId, { ...sh, items: [...(sh.items || []), id] }]); }
        await C.saveMany(pairs);
        C.close(); C.fillSetShelves?.(); if (!edit) C.toast('Added to the cabinet', doc.name, C.bottle(doc, 50));
      };
      b.querySelector('[data-del]')?.addEventListener('click', async () => {
        const pairs = C.list('shelf').filter(s => (s.items || []).includes(edit.id)).map(s => [s.id, { ...s, items: s.items.filter(x => x !== edit.id) }]);
        C.removeMany([edit.id], 'Bottle removed', edit.name, { also: pairs });
      });
    };
    if (edit) { b.querySelector('.tabs').remove(); showForm(edit); return; }
    const pick = c => showForm({ ...c, brand: c.brand, setId: C.list('set').find(s => c.series && s.name.toLowerCase() === String(c.series).toLowerCase())?.id || '' });
    const thumb = c => C.bottle(c, 46);
    const line = c => [c.name || `${c.brand} ${c.line}`, [c.size, c.format, c.edition, c.series].filter(Boolean).join(' · ')];
    tabs(b, [['photo', 'From a photo'], ['name', 'Search by name'], ['hand', 'By hand']], t => {
      b.querySelector('.cands').innerHTML = ''; status(b, '');
      const pane = b.querySelector('#pane');
      if (t === 'photo') {
        pane.innerHTML = drop('wd', 'Photo of the bottle', 'Front label facing the camera works best');
        bindDrop(b, '#wd', async f => {
          photo = f; status(b, working('Asking Claude what this is…'));
          try {
            const blob = await C.shrink(f, 1000), { list, fromCat } = await identifyBottle(blob, msg => status(b, working(msg)));
            status(b, !list.length ? 'No match found. Fill the details in below.' : fromCat ? 'Found in the catalogue. Choose the match, then check the details.' : 'Not in the catalogue, so Claude read the label itself. Your photo will be its picture.');
            candList(b, list, thumb, line, pick); if (!list.length) showForm({});
          }
          catch (err) { status(b, C.e(C.askError(err)), true); showForm({}); }
        });
        b.querySelector('#wform').innerHTML = '';
      } else if (t === 'name') {
        pane.innerHTML = `<form id="wq" class="ta-form"><div class="ta-wrap"><input class="search" id="wqi" placeholder="Start typing: Red Label, Blue Label, McLaren, Honey…" aria-label="Bottle name" autocomplete="off"></div><button class="btn ghost" title="Ask Claude to look it up">Ask Claude</button></form><p class="fine">Suggestions come from the Johnnie Walker and Jack Daniel's ranges. Not listed? Press Ask Claude.</p>`;
        b.querySelector('#wform').innerHTML = '';
        const input = b.querySelector('#wqi');
        C.loadCat('whisky');
        C.typeahead(input, {
          source: async q => { await C.loadCat('whisky'); return C.searchCat(C.cat.whisky, q, 8); },
          row: c => `${C.sprite(c.r, 'ta-btl') || `<span class="ta-btl drawn">${C.bottle(C.fromWhiskyCat(c), 52)}</span>`}<span><b>${e(c.n)}</b><small>${e([c.s, c.f !== 'bottle' ? c.f : '', c.set].filter(Boolean).join(' · '))}${c.r && C.list('whiskey').some(w => w.art === c.r && (w.size || '') === (c.s || '')) ? ' · <i>already yours</i>' : ''}</small></span>`,
          empty: 'No match in the catalogue. Press Ask Claude to search wider.',
          pick: c => { b.querySelector('.cands').innerHTML = ''; status(b, 'Check the details, then add it.'); pick(C.fromWhiskyCat(c)); },
        });
        b.querySelector('#wq').onsubmit = async ev => {
          ev.preventDefault(); const q = input.value.trim(); if (!q) return;
          const own = C.list('whiskey').filter(w => `${w.name} ${w.line} ${w.size}`.toLowerCase().includes(q.toLowerCase()));
          status(b, working('Searching…') + (own.length ? ` You already have ${C.plural(own.length, 'match', 'matches')}.` : ''));
          try { const r = await C.ask(`${WPROMPT}\nFind products matching: "${q.replace(/"/g, "'")}"`); const list = (r?.candidates || []).slice(0, 6); status(b, list.length ? `Choose the right one.${own.length ? ` You already own ${C.plural(own.length, 'similar bottle')}.` : ''}` : 'Nothing found. Try another spelling, or add it by hand.'); candList(b, list, thumb, line, pick); }
          catch (err) { status(b, C.e(C.askError(err)), true); }
        };
        input.focus();
      } else { pane.innerHTML = ''; showForm({}); }
    });
  };

  /* ---------------- records ---------------- */
  const VPROMPT = `You are cataloguing a vinyl record collection. Return {"candidates":[{"artist":"","title":"","year":number or null,"label":"record label","catno":"catalogue number on the spine","pressing":"which pressing, e.g. original, 2016 reissue","genre":"one or two words","format":"LP|2LP|EP|7 inch|12 inch|box set","colors":["#hex","#hex","#hex"] the three dominant colours of the real cover art,"confidence":0 to 1}]}. Up to 5 candidates, best first; real releases only, never invented ones.`;
  async function readBarcode(file) {
    const im = await C.loadImage(file);
    if ('BarcodeDetector' in window) {
      try { const det = new window.BarcodeDetector({ formats: ['ean_13', 'upc_a', 'ean_8', 'upc_e'] }); const r = await det.detect(im); if (r[0]) return r[0].rawValue; } catch {}
    }
    if (!window.ZXing) await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://unpkg.com/@zxing/library@0.21.3/umd/index.min.js'; s.onload = res; s.onerror = rej; document.head.append(s); });
    const reader = new window.ZXing.BrowserMultiFormatReader();
    const r = await reader.decodeFromImageElement(im); return r.getText();
  }
  const vFields = (v = {}) => [
    { k: 'artist', label: 'Artist', value: v.artist }, { k: 'title', label: 'Title', value: v.title },
    { k: 'year', label: 'Year', type: 'number', value: v.year }, { k: 'label', label: 'Label', value: v.label },
    { k: 'genre', label: 'Genre', value: v.genre }, { k: 'format', label: 'Format', type: 'select', opts: ['LP', '2LP', '3LP', '4LP', 'EP', '7 inch', '10 inch', '12 inch', 'box set', 'CD', 'cassette'], value: v.format || 'LP' },
    { k: 'pressing', label: 'Pressing', value: v.pressing, ph: 'Original, 2016 reissue, 180g…' }, { k: 'catno', label: 'Catalogue number', value: v.catno },
    { k: 'barcode', label: 'Barcode', value: v.barcode }, { k: 'notes', label: 'Notes', value: v.notes },
  ];
  /* ---------------- Discogs import ---------------- */
  /* A small RFC 4180 reader: quoted fields, doubled quotes, commas and newlines inside quotes, a BOM. */
  function parseCSV(text) {
    text = text.replace(/^﻿/, '');
    const rows = []; let row = [], f = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += ch; }
      else if (ch === '"') q = true;
      else if (ch === ',') { row.push(f); f = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
      else f += ch;
    }
    if (f || row.length) { row.push(f); rows.push(row); }
    const head = (rows.shift() || []).map(h => h.trim());
    return rows.filter(r => r.some(Boolean)).map(r => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? '').trim()])));
  }
  const dArtist = a => String(a || '').split(' = ')[0].replace(/\s*\(\d+\)/g, '').replace(/\*/g, '').trim();
  const dFormat = f => {
    const s = String(f || ''); let m;
    if (/box/i.test(s)) return 'box set';
    if ((m = /(\d+)x(LP|12")/i.exec(s))) return +m[1] > 1 ? `${Math.min(+m[1], 4)}LP` : 'LP';
    if (/\bLP\b/.test(s)) return 'LP';
    if (/12"/.test(s)) return '12 inch'; if (/10"/.test(s)) return '10 inch'; if (/7"/.test(s)) return '7 inch';
    if (/\bCD\b/.test(s)) return 'CD'; if (/cass/i.test(s)) return 'cassette';
    return 'LP';
  };
  const isVinyl = f => !/^(CD|cassette)$/.test(f);
  /* A Discogs CSV row (or API release) as a record on the rack. */
  function fromDiscogs(r) {
    const artist = dArtist(r.Artist), title = String(r.Title || '').split(' = ')[0].trim(), id = String(r.release_id || '');
    const m = C.albumFor(artist, title, id);
    const yr = parseInt(r.Released, 10);
    return {
      kind: 'vinyl', artist, title, year: yr > 0 ? yr : (m?.y || null), label: String(r.Label || '').split(',')[0].replace(/\s*\(\d+\)/g, '').trim(),
      genre: m?.g ? m.g[0].toUpperCase() + m.g.slice(1) : '', format: dFormat(r.Format), formatDetail: r.Format || '', catno: r['Catalog#'] || '',
      discogs: id, barcode: '', notes: r['Collection Notes'] || '', condition: [r['Collection Media Condition'], r['Collection Sleeve Condition']].filter(Boolean).join(' / '),
      colors: [], cover: null, art: m ? `a:${m.x}` : '', added: (r['Date Added'] || '').slice(0, 10) || C.today(),
    };
  }
  const userFromLink = s => { const m = /discogs\.com\/(?:[a-z]{2}\/)?users?\/([^/?#\s]+)/i.exec(s) || /^@?([A-Za-z0-9_.-]{2,})$/.exec(s.trim()); return m ? decodeURIComponent(m[1]) : ''; };
  /* Discogs' API needs a signed-in app even for public collections, so a page like this one cannot read it on its own.
     We still try (it works where the request is allowed), and otherwise hand over to the CSV export, which carries everything. */
  async function fetchDiscogs(user, onPage) {
    const out = []; let page = 1, pages = 1;
    do {
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 8000);
      const r = await fetch(`https://api.discogs.com/users/${encodeURIComponent(user)}/collection/folders/0/releases?per_page=100&page=${page}`, { signal: ctl.signal }).finally(() => clearTimeout(t));
      if (!r.ok) throw Object.assign(new Error('discogs'), { status: r.status });
      const j = await r.json(); pages = j.pagination?.pages || 1;
      for (const x of j.releases || []) { const bi = x.basic_information || {}; out.push({ Artist: (bi.artists || []).map(a => a.name).join(', '), Title: bi.title, Label: bi.labels?.[0]?.name, 'Catalog#': bi.labels?.[0]?.catno, Format: (bi.formats || []).map(f => [f.qty > 1 ? `${f.qty}x${f.name}` : f.name, ...(f.descriptions || [])].join(', ')).join(', '), Released: bi.year, release_id: x.id, 'Date Added': x.date_added }); }
      onPage?.(page, pages); page++;
    } while (page <= pages && page <= 60);
    return out;
  }
  function discogsPane(b, pane) {
    pane.innerHTML = `<form id="dgf" class="ta-form"><input class="search" id="dgl" placeholder="discogs.com/user/your-name/collection" aria-label="Discogs collection link" autocomplete="off"><button class="btn">Import</button></form>
      <div class="dgcsv">${`<label class="drop" id="dgd"><input type="file" accept=".csv,text/csv" aria-label="Discogs CSV export"><span><b>Or drop your Discogs CSV export</b><br><small>Discogs → your collection → Export. Every row comes in with its release number, so nothing is added twice.</small></span></label>`}</div>
      <div id="dgres"></div>`;
    const res = b.querySelector('#dgres');
    const review = rows => {
      const existing = C.mode === 'sample' ? [] : C.list('vinyl');
      const haveId = new Set(existing.map(v => String(v.discogs || '')).filter(Boolean));
      const haveKey = new Set(existing.map(v => `${C.norm(v.artist)}|${C.norm(v.title)}`));
      const seen = new Set(); let dup = 0, twice = 0;
      const fresh = [];
      for (const r of rows) {
        const v = fromDiscogs(r); if (!v.artist || !v.title) continue;
        const key = `${C.norm(v.artist)}|${C.norm(v.title)}`;
        if ((v.discogs && haveId.has(v.discogs)) || haveKey.has(key)) { dup++; continue; }
        if (seen.has(v.discogs || key)) { twice++; continue; }
        seen.add(v.discogs || key); fresh.push(v);
      }
      const nonVinyl = fresh.filter(v => !isVinyl(v.format)).length, withArt = fresh.filter(v => v.art).length;
      const sampleNote = C.mode === 'sample' ? '<p class="fine">You are looking at the sample collection. Importing starts your own collection and puts the sample away.</p>' : '';
      res.innerHTML = `<div class="dgsum"><p><b>${C.plural(rows.length, 'entry', 'entries')}</b> in the collection · <b>${fresh.length}</b> new${dup ? ` · ${dup} already on your rack` : ''}${twice ? ` · ${twice} listed twice` : ''} · ${withArt} with cover art</p>
        ${nonVinyl ? `<label class="chk"><input type="checkbox" id="dgnv" checked> Include ${C.plural(nonVinyl, 'CD or cassette', 'CDs and cassettes')}</label>` : ''}${sampleNote}</div>
        <div class="dglist">${fresh.slice(0, 120).map(v => `<div class="dgrow" data-nv="${isVinyl(v.format) ? 0 : 1}"><span class="dgc">${C.cover(v)}</span><span><b>${e(v.title)}</b><small>${e([v.artist, v.year, v.format].filter(Boolean).join(' · '))}</small></span></div>`).join('')}${fresh.length > 120 ? `<p class="fine">…and ${fresh.length - 120} more.</p>` : ''}</div>
        <div class="actions"><button class="btn" id="dggo" ${fresh.length ? '' : 'disabled'}>Add ${C.plural(fresh.length, 'record')}</button></div>`;
      const go = b.querySelector('#dggo'), nv = b.querySelector('#dgnv');
      const chosen = () => fresh.filter(v => !nv || nv.checked || isVinyl(v.format));
      nv?.addEventListener('change', () => { const n = chosen().length; go.textContent = `Add ${C.plural(n, 'record')}`; go.disabled = !n; res.querySelectorAll('.dgrow[data-nv="1"]').forEach(x => { x.style.opacity = nv.checked ? 1 : .35; }); });
      go.onclick = async () => {
        const list = chosen(); if (!list.length) return;
        go.disabled = true;
        await C.saveMany(list.map(v => [C.id('v'), v]), (n, t) => status(b, working(`Adding records… ${n} of ${t}`)));
        C.close(); C.toast('Imported from Discogs', `${C.plural(list.length, 'record')} on the rack${dup ? `, ${dup} duplicates skipped` : ''}`);
      };
      status(b, fresh.length ? 'Check the list, then add them.' : 'Everything in this collection is already on your rack.');
    };
    b.querySelector('#dgd input').addEventListener('change', async ev => {
      const f = ev.target.files[0]; if (!f) return;
      await C.loadCat('albums');
      try { const rows = parseCSV(await f.text()); if (!rows.length || !('release_id' in rows[0] || 'Title' in rows[0])) throw 0; b.querySelector('#dgd span').innerHTML = `<b>${e(f.name)}</b><br><small>Choose another file</small>`; review(rows); }
      catch { status(b, 'That file does not look like a Discogs collection export.', true); }
    });
    const dz = b.querySelector('#dgd');
    dz.addEventListener('dragover', ev => { ev.preventDefault(); dz.classList.add('over'); });
    dz.addEventListener('dragleave', () => dz.classList.remove('over'));
    dz.addEventListener('drop', ev => { ev.preventDefault(); dz.classList.remove('over'); const f = ev.dataTransfer.files[0]; if (f) { const inp = dz.querySelector('input'); const dt = new DataTransfer(); dt.items.add(f); inp.files = dt.files; inp.dispatchEvent(new Event('change')); } });
    b.querySelector('#dgf').onsubmit = async ev => {
      ev.preventDefault();
      const user = userFromLink(b.querySelector('#dgl').value);
      if (!user) { status(b, 'Paste a collection link such as discogs.com/user/your-name/collection.', true); return; }
      status(b, working(`Reading ${user}'s collection…`));
      await C.loadCat('albums');
      try { const rows = await fetchDiscogs(user, (p, n) => status(b, working(`Reading ${user}'s collection… page ${p} of ${n}`))); review(rows); }
      catch {
        status(b, `Discogs only shares collections with signed-in apps, so this page can't read <b>${e(user)}</b>'s collection directly. Export it instead: open <a href="https://www.discogs.com/users/export" target="_blank" rel="noopener">your Discogs export page</a>, choose <i>Collection</i>, download the CSV and drop it above. Duplicates are skipped automatically.`, true);
      }
    };
  }

  C.addVinyl = ({ edit = null } = {}) => {
    let cover = null, chosen = edit ? { ...edit } : null;
    const b = C.open(`${C.head(edit ? 'Edit record' : 'Add a record', edit ? '' : 'Photograph the sleeve, scan the barcode on the back, or search by name.')}
      <div class="tabs" role="tablist"></div><div id="pane"></div><p class="status"></p><div class="cands"></div><div id="vform"></div>`);
    const showForm = v => {
      chosen = v; const fields = vFields(v);
      const hasArt = !cover && C.spriteOk(v.art);
      b.querySelector('#vform').innerHTML = `${C.form(fields)}<div class="field"><span>${hasArt ? 'Cover' : `Cover photo ${cover ? '(from your photo)' : '(optional, cropped square)'}`}</span>${hasArt ? `<div class="artpick">${C.sprite(v.art, 'cover')}${drop('vc', 'Use my own photo instead')}</div>` : cover ? '' : drop('vc', 'Add a cover photo')}</div>
        <div class="actions">${edit ? '<button class="btn danger left" data-del>Remove record</button>' : ''}<button class="btn" data-save>${edit ? 'Save changes' : 'Add to the rack'}</button></div>`;
      if (!cover) bindDrop(b, '#vc', f => { cover = f; });
      b.querySelector('[data-save]').onclick = async () => {
        const x = C.read(b, fields);
        if (!x.artist || !x.title) { status(b, 'A record needs an artist and a title.', true); return; }
        b.querySelector('[data-save]').disabled = true;
        let cv = chosen?.cover || null;
        if (cover) { status(b, working('Storing the cover…')); cv = await C.storePhoto(cover, { square: true }); }
        const doc = { kind: 'vinyl', ...x, plays: chosen?.plays || [], tracks: chosen?.tracks || null, colors: chosen?.colors || [], cover: cv, art: !cv && C.spriteOk(chosen?.art) ? chosen.art : '', discogs: chosen?.discogs || '', added: edit?.added || C.today() };
        await C.save(edit?.id || C.id('v'), doc); C.close(); if (!edit) C.toast('On the rack', `${doc.artist} · ${doc.title}`);
      };
      b.querySelector('[data-del]')?.addEventListener('click', () => C.removeMany([edit.id], 'Record removed', `${edit.artist} · ${edit.title}`));
    };
    if (edit) { b.querySelector('.tabs').remove(); showForm(edit); return; }
    const thumb = c => `<span style="display:block;width:44px;height:44px">${C.cover(c)}</span>`;
    const line = c => [`${c.artist} · ${c.title}`, [c.year, c.label, c.format].filter(Boolean).join(' · ')];
    const run = async (prompt, images = []) => {
      status(b, working('Asking Claude…'));
      try { const r = await C.ask(prompt, images); const list = (r?.candidates || []).slice(0, 5); status(b, list.length ? 'Choose the right pressing, then check the details.' : 'No match. Fill it in below.'); candList(b, list, thumb, line, c => showForm({ ...c, barcode: c.barcode || chosen?.barcode || '' })); if (!list.length) showForm(chosen || {}); }
      catch (err) { status(b, C.e(C.askError(err)), true); showForm(chosen || {}); }
    };
    tabs(b, [['name', 'Search by name'], ['photo', 'From a photo'], ['code', 'Barcode'], ['discogs', 'From Discogs'], ['hand', 'By hand']], t => {
      b.querySelector('.cands').innerHTML = ''; b.querySelector('#vform').innerHTML = ''; status(b, ''); cover = null;
      const pane = b.querySelector('#pane');
      if (t === 'discogs') { discogsPane(b, pane); return; }
      if (t === 'photo') {
        pane.innerHTML = drop('vp', 'Photo of the front cover');
        bindDrop(b, '#vp', async f => { cover = f; run(`${VPROMPT}\nIdentify the album from this photo of its cover.`, [await C.shrink(f, 1000)]); });
      } else if (t === 'code') {
        pane.innerHTML = `${drop('vb', 'Photo of the barcode', 'The barcode on the back of the sleeve')}<form id="bcf" style="display:flex;gap:8px;margin-top:10px"><input class="search" id="bci" inputmode="numeric" style="flex:1;width:auto" placeholder="Or type the digits" aria-label="Barcode digits"><button class="btn">Look up</button></form>`;
        const look = code => { chosen = { barcode: code }; run(`${VPROMPT}\nWhich vinyl release has the barcode (EAN/UPC) ${code}? If you are not sure, say so with a low confidence and give your best guesses.`); };
        bindDrop(b, '#vb', async f => {
          status(b, working('Reading the barcode…'));
          try { const code = await readBarcode(f); b.querySelector('#bci').value = code; look(code); }
          catch { status(b, 'The barcode could not be read. Type the digits instead.', true); }
        });
        b.querySelector('#bcf').onsubmit = ev => { ev.preventDefault(); const code = b.querySelector('#bci').value.replace(/\D/g, ''); if (code.length >= 8) look(code); };
      } else if (t === 'name') {
        pane.innerHTML = `<form id="vq" class="ta-form"><div class="ta-wrap"><input class="search" id="vqi" placeholder="Start typing an album or artist" aria-label="Album name" autocomplete="off"></div><button class="btn ghost" title="Ask Claude to look it up">Ask Claude</button></form><p class="fine">Suggestions come from ${C.cat.albums ? C.cat.albums.length.toLocaleString() : 'thousands of'} well-known albums. Not listed? Press Ask Claude.</p>`;
        const input = b.querySelector('#vqi');
        C.typeahead(input, {
          source: async q => { await C.loadCat('albums'); return C.searchCat(C.cat.albums, q, 8); },
          row: c => `${C.albumThumb(c.x)}<span><b>${e(c.t)}</b><small>${e([c.a, c.y].filter(Boolean).join(' · '))}${C.list('vinyl').some(v => C.coverArt(v) === `a:${c.x}`) ? ' · <i>already on the rack</i>' : ''}</small></span>`,
          empty: 'Not in the catalogue. Press Ask Claude to search wider.',
          pick: c => { status(b, 'Check the details, then add it.'); showForm({ artist: c.a, title: c.t, year: c.y || null, label: c.l || '', genre: c.g ? c.g[0].toUpperCase() + c.g.slice(1) : '', format: 'LP', art: `a:${c.x}`, discogs: c.d || '' }); },
        });
        b.querySelector('#vq').onsubmit = ev => { ev.preventDefault(); const q = input.value.trim(); if (q) run(`${VPROMPT}\nFind albums matching: "${q.replace(/"/g, "'")}"`); };
        input.focus();
      } else { pane.innerHTML = ''; showForm({}); }
    });
  };

  /* ---------------- kits ---------------- */
  const KPROMPT = `You are cataloguing a football shirt collection from two photos: the front and the back of one shirt.
Return {"team":"club or national team","season":"e.g. 20/21 or 1988 for national teams","variant":"Home|Away|Third|Goalkeeper|Special|Training","maker":"kit manufacturer","sponsor":"front sponsor text, or empty","colors":["#hex primary","#hex secondary","#hex trim"],"pattern":"plain|stripes|hoops|halves|sash|chevron","player":"name printed on the back, or empty","number":"number on the back, or empty","confidence":0 to 1,"alternatives":["other team season variant guesses"]}.
Use the crest, sponsor, manufacturer and design details to date the season precisely.`;
  const kFields = (k = {}) => [
    { k: 'team', label: 'Team', value: k.team, ph: 'Liverpool' }, { k: 'season', label: 'Season', value: k.season, ph: '20/21' },
    { k: 'variant', label: 'Kit', type: 'select', opts: ['Home', 'Away', 'Third', 'Goalkeeper', 'Special', 'Training'], value: k.variant || 'Home' },
    { k: 'maker', label: 'Maker', value: k.maker }, { k: 'sponsor', label: 'Sponsor', value: k.sponsor },
    { k: 'pattern', label: 'Pattern', type: 'select', opts: ['plain', 'stripes', 'hoops', 'halves', 'sash', 'chevron'], value: k.pattern || 'plain' },
    { k: 'player', label: 'Name on the back', value: k.player, ph: 'Luis Díaz' }, { k: 'number', label: 'Number', value: k.number, ph: '7' },
    { k: 'notes', label: 'Notes', value: k.notes },
  ];
  C.kitLabel = k => `${k.team || 'Unknown team'} ${k.season || ''} ${k.variant || ''}`.replace(/\s+/g, ' ').trim();
  C.addKit = ({ edit = null } = {}) => {
    let front = null, back = null, chosen = edit ? { ...edit } : null;
    const b = C.open(`${C.head(edit ? 'Edit kit' : 'Hang a new kit', edit ? '' : 'Add a photo of the front and one of the back. Claude reads the team, season and any name on the back.')}
      ${edit ? '' : `<div class="grid2">${drop('kf', 'Front')}${drop('kb', 'Back')}</div><div class="actions" style="margin-top:10px"><button class="btn" id="kid" disabled>Identify from the photos</button></div>
      <div class="ta-wrap" style="margin-top:12px"><input class="search" id="kq" placeholder="Or find it by name: Liverpool 20/21 home" aria-label="Find the kit by name" autocomplete="off"></div>`}
      <p class="status"></p><div id="kform"></div>`);
    const showForm = k => {
      chosen = k; const fields = kFields(k);
      const raw = edit && [edit.front, edit.back].some(p => C.photoUrl(p) && !p.cut);
      b.querySelector('#kform').innerHTML = `${C.form(fields)}${raw ? '<label class="also"><input type="checkbox" id="kcut" checked> Cut the shirts out of the photos, like the catalogue shirts</label>' : ''}<div class="actions">${edit ? '<button class="btn danger left" data-del>Remove kit</button>' : ''}<button class="btn" data-save>${edit ? 'Save changes' : 'Hang it in the wardrobe'}</button></div>`;
      b.querySelector('[data-save]').onclick = async () => {
        const x = C.read(b, fields);
        if (!x.team) { status(b, 'Name the team.', true); return; }
        if (!edit && (!front || !back)) { status(b, 'Add both photos, front and back.', true); return; }
        b.querySelector('[data-save]').disabled = true;
        let fp = chosen?.front || null, bp = chosen?.back || null;
        const shirt = async (src, side) => { const cut = await C.extract(src, 'shirt', m => status(b, working(`${side}: ${m}`))).catch(() => null); return cut ? C.storePicture(cut, { cut: true }) : (typeof src === 'string' ? null : C.storePhoto(src)); };
        if (front) { status(b, working('Cutting the shirts out…')); fp = await shirt(front, 'Front'); bp = await shirt(back, 'Back'); }
        else if (b.querySelector('#kcut')?.checked) {
          status(b, working('Cutting the shirts out…'));
          if (C.photoUrl(fp) && !fp.cut) fp = (await shirt(C.photoUrl(fp), 'Front')) || fp;
          if (C.photoUrl(bp) && !bp.cut) bp = (await shirt(C.photoUrl(bp), 'Back')) || bp;
        }
        const doc = { kind: 'kit', ...x, colors: chosen?.colors || [], front: fp, back: bp, ...(Number.isInteger(chosen?.art) ? { art: chosen.art } : {}), added: edit?.added || C.today() };
        await C.save(edit?.id || C.id('k'), doc); C.close(); if (!edit) C.toast('Hung in the wardrobe', C.kitLabel(doc));
      };
      b.querySelector('[data-del]')?.addEventListener('click', () => C.removeMany([edit.id], 'Kit removed', C.kitLabel(edit)));
    };
    if (edit) { showForm(edit); return; }
    showForm({});
    C.loadCat('kits');
    C.typeahead(b.querySelector('#kq'), {
      source: async q => { await C.loadCat('kits'); return C.kitSuggest(q); },
      row: c => `${c.cat ? C.sprite(`kf:${c.x}`, 'ta-kit') : '<span class="ta-kit none"></span>'}<span><b>${e(`${c.t} ${c.s || ''} ${c.v}`.replace(/\s+/g, ' '))}</b><small>${e(c.cat ? [c.m, c.pl ? `${c.pl} ${c.no || ''}` : ''].filter(Boolean).join(' · ') || 'In the catalogue' : c.s ? 'Team and season' : 'Add the season in the form')}</small></span>`,
      empty: 'No team by that name. Type it into the form below.',
      pick: c => {
        const cur = C.read(b, kFields({}));
        showForm({ ...chosen, ...cur, team: c.t, season: c.s || cur.season, variant: c.v, maker: c.m || cur.maker, player: cur.player || c.pl || '', number: cur.number || c.no || '', art: c.cat ? c.x : undefined });
        status(b, `<b>${C.e(`${c.t} ${c.s || ''} ${c.v}`)}</b>. ${front && back ? 'Check the details and hang it.' : 'Add the front and back photos to hang it.'}`);
      },
    });
    const ready = () => { b.querySelector('#kid').disabled = !(front && back); };
    bindDrop(b, '#kf', f => { front = f; ready(); });
    bindDrop(b, '#kb', f => { back = f; ready(); });
    b.querySelector('#kid').onclick = async () => {
      status(b, working('Asking Claude about this shirt…'));
      try {
        const r = await C.ask(KPROMPT, [await C.shrink(front, 1000), await C.shrink(back, 1000)]);
        if (!r?.team) throw { message: 'The kit was not recognised. Type the team and season below.' };
        const cur = C.read(b, kFields({}));
        r.player ||= cur.player; r.number ||= cur.number;
        status(b, `Looks like <b>${C.e(C.kitLabel(r))}</b>${r.player ? ` · ${C.e(r.player)} ${C.e(r.number || '')}` : ''}. Check and correct below.${(r.alternatives || []).length ? `<br><small>Other guesses: ${C.e(r.alternatives.slice(0, 3).join('; '))}</small>` : ''}`);
        showForm(r);
      } catch (err) { status(b, C.e(C.askError(err)), true); showForm({}); }
    };
  };
  /* Shared with the library (books.js). */
  C.ui = { drop, bindDrop, status, working, tabs, candList, parseCSV, readBarcode };
})();
