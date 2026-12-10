/* Core: shared helpers, the store (artifact db, device storage, or the in-memory sample), routing, dialogs, toasts,
   photo handling and asking Claude. Every module hangs off window.C. */
window.C = (() => {
  const C = { mod: {}, docs: {}, mode: 'loading', canWrite: true };
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  C.$ = $; C.$$ = $$;
  C.e = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  C.id = p => `${p}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  C.today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  C.fmtDate = s => { if (!s) return ''; const [y, m, d] = String(s).split('-'); return [d && +d, m && MON[+m - 1], y].filter(Boolean).join(' '); };
  /* "three weeks ago": dates as people say them. */
  C.ago = s => {
    if (!s) return '';
    const [y, m, d] = String(s).split('-').map(Number), then = new Date(y, (m || 1) - 1, d || 1), days = Math.round((Date.now() - then) / 864e5);
    const W = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven'];
    if (!m) return y === new Date().getFullYear() ? 'this year' : `in ${y}`;
    if (!d) return days < 31 ? 'this month' : days < 365 ? `${W[Math.round(days / 30.4)] || Math.round(days / 30.4)} months ago`.replace(/^one months/, 'a month') : `in ${C.fmtMonth?.(s) || y}`;
    if (days <= 0) return 'today'; if (days === 1) return 'yesterday'; if (days < 7) return `${W[days]} days ago`;
    if (days < 31) { const w = Math.round(days / 7); return w === 1 ? 'a week ago' : `${W[w]} weeks ago`; }
    if (days < 365) { const n = Math.round(days / 30.4); return n === 1 ? 'a month ago' : `${W[n] || n} months ago`; }
    const n = Math.round(days / 365); return n === 1 ? 'a year ago' : `${W[n] || n} years ago`;
  };
  C.plural = (n, w, p = w + 's') => `${n} ${n === 1 ? w : p}`;
  C.hash = s => { let h = 2166136261; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
  C.rand = seed => { let s = (seed % 2147483646) + 1; return () => (s = s * 16807 % 2147483647) / 2147483647; };
  C.safeColor = (c, f) => /^#[0-9a-f]{3,8}$/i.test(String(c || '').trim()) ? String(c).trim() : f;

  /* ---------- store ---------- */
  C.list = kind => Object.entries(C.docs).filter(([, d]) => d.kind === kind).map(([id, d]) => ({ ...d, id }));
  C.get = id => C.docs[id] ? { ...C.docs[id], id } : null;
  C.meta = () => C.docs.meta || {};
  let db = null, col = null, localKey = 'collectionism:v1';
  const persistLocal = () => { try { localStorage.setItem(localKey, JSON.stringify(C.docs)); } catch { C.toast('Not saved', 'This browser would not store the change.'); } };
  async function leaveSample() {
    if (C.mode !== 'sample') return;
    C.docs = {};
    C.mode = db ? 'db' : 'local';
    $('#samplebar').hidden = true;
    await write('meta', { kind: 'meta', started: true, seen: [] });
  }
  async function write(id, data) {
    const clean = JSON.parse(JSON.stringify(data)); delete clean.id;
    C.docs[id] = clean;
    if (C.mode === 'db') {
      try { await col.doc(id).set(clean); }
      catch (err) { failed(err); }
    } else if (C.mode === 'local') persistLocal();
  }
  function failed(err) {
    if (err?.code === 'invalid_argument') { C.canWrite = false; C.toast('Read only', 'This view can look at the collection but not change it.'); }
    else if (err?.code === 'quota_exceeded') C.toast('Storage is full', 'Remove a few entries before adding more.');
    else C.toast('Not saved', 'The change could not be saved. Try again in a moment.');
  }
  const guard = () => { if (!C.readOnly) return false; C.toast('Look, don\'t touch', 'This collection is shared with you to look at. Only its owner can change it.'); return true; };
  C.save = async (id, data) => { if (guard()) return; await leaveSample(); await write(id, data); C.render(); C.afterChange?.(); };
  /* Writes in small parallel batches; onProgress(done, total) lets a long import show how far it has got. */
  C.saveMany = async (pairs, onProgress) => {
    if (guard()) return;
    await leaveSample();
    for (let i = 0; i < pairs.length; i += 8) { await Promise.all(pairs.slice(i, i + 8).map(([id, d]) => write(id, d))); onProgress?.(Math.min(pairs.length, i + 8), pairs.length); }
    C.render(); C.afterChange?.();
  };
  const drop = async id => {
    delete C.docs[id];
    if (C.mode === 'db') { try { await col.doc(id).delete(); } catch (err) { failed(err); } }
  };
  C.remove = async id => {
    if (guard()) return;
    await leaveSample();
    await drop(id);
    if (C.mode === 'local') persistLocal();
    C.render();
  };
  /* Removing never asks first: it happens at once, and the toast offers it back. */
  C.removeMany = async (ids, title = 'Removed', text = '', { also = [] } = {}) => {
    if (guard()) return;
    const sample = C.mode === 'sample';
    const snap = ids.filter(id => C.docs[id]).map(id => [id, JSON.parse(JSON.stringify(C.docs[id]))]);
    const before = also.map(([id]) => [id, C.docs[id] && JSON.parse(JSON.stringify(C.docs[id]))]).filter(x => x[1]);
    if (C.dlgOpen()) C.close();
    await leaveSample();
    if (sample) { C.render(); C.toast('A fresh study', 'That was the sample collection, so you start your own here.'); return; }
    for (let i = 0; i < snap.length; i += 8) await Promise.all(snap.slice(i, i + 8).map(([id]) => drop(id)));
    for (const [id, d] of also) await write(id, d);
    if (C.mode === 'local') persistLocal();
    C.render(); C.sfx?.('thud');
    C.toast(title, text, '', { action: ['Undo', async () => { await C.saveMany([...snap, ...before]); C.toast('Put back', snap.length > 1 ? C.plural(snap.length, 'item') + ' are back.' : 'It is back where it was.'); }] });
  };
  C.setMetaQuiet = async patch => { if (C.mode === 'sample') return; await write('meta', { ...C.meta(), kind: 'meta', ...patch }); };

  /* The last collection seen is kept in this browser so the next visit paints at once; the database then brings it up to date. */
  const CACHE = 'collectionism:dbcache';
  let cacheT = 0;
  const keepCache = () => { clearTimeout(cacheT); cacheT = setTimeout(() => { try { const s = JSON.stringify(C.docs); if (s.length < 4e6) localStorage.setItem(CACHE, s); } catch {} }, 800); };
  const booted = () => document.body.classList.remove('booting');
  let rq = 0;
  C.renderSoon = () => { if (!rq) rq = requestAnimationFrame(() => { rq = 0; C.render(); }); };
  C.boot = async () => {
    const claude = window.claude;
    let cached = null;
    if (claude?.use) { try { cached = JSON.parse(localStorage.getItem(CACHE) || 'null'); } catch {} }
    if (cached && Object.keys(cached).length) { C.docs = cached; C.mode = 'db'; booted(); }
    else if (claude?.use) { C.docs = {}; C.mode = 'loading'; document.body.classList.add('booting'); }
    else { C.docs = C.sample(); C.mode = 'sample'; }
    C.render();
    db = claude?.use ? await claude.use('db').catch(() => null) : null;
    if (!db) {
      let saved = null;
      try { saved = JSON.parse(localStorage.getItem(localKey) || 'null'); } catch {}
      if (saved && Object.keys(saved).length) { C.docs = saved; C.mode = 'local'; }
      else if (C.mode !== 'sample') { C.docs = C.sample(); C.mode = 'sample'; }
      booted();
      $('#savenote').textContent = 'Saved in this browser only.';
      $('#samplebar').hidden = C.mode !== 'sample';
      C.render(); C.afterLoad?.();
      return;
    }
    col = db.collection('col');
    if (C.mode === 'loading') C.mode = 'db';
    $('#savenote').textContent = 'Loading your collection…';
    const timer = setTimeout(() => { $('#savenote').textContent = 'Your saved collection cannot be reached yet.'; }, 10000);
    col.onSnapshot(snap => {
      if (snap.metadata.fromCache && !snap.docs.length) return;
      if (!snap.metadata.fromCache) { clearTimeout(timer); $('#savenote').textContent = 'Saved to this artifact.'; }
      const docs = {};
      snap.docs.forEach(d => { docs[d.id] = { ...d.data() }; });
      if (!snap.docs.length && !snap.metadata.fromCache) {
        booted();
        if (C.mode === 'sample' || !Object.keys(C.docs).length) { C.docs = C.sample(); C.mode = 'sample'; $('#samplebar').hidden = false; C.render(); }
        else { C.docs = {}; C.render(); }
        try { localStorage.removeItem(CACHE); } catch {}
        C.afterLoad?.();
        return;
      }
      C.docs = docs; C.mode = 'db'; $('#samplebar').hidden = true;
      booted(); C.render(); keepCache();
      if (!snap.metadata.fromCache) C.afterLoad?.();
    }, err => { clearTimeout(timer); $('#savenote').textContent = 'Your saved collection could not be loaded.'; if (!Object.keys(C.docs).length) C.docs = C.sample(); C.mode = 'sample'; booted(); C.render(); });
    claude.use('assets').then(a => { C.assets = a; }).catch(() => {});
  };
  $('#begin')?.addEventListener('click', async () => { await leaveSample(); C.render(); C.toast('A fresh study', 'Add your first bottle, record, country or kit.'); });

  /* ---------- photos ---------- */
  C.loadImage = file => new Promise((res, rej) => { const url = URL.createObjectURL(file); const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = url; });
  C.shrink = async (file, max = 1200, square = false) => {
    const im = await C.loadImage(file);
    let sx = 0, sy = 0, sw = im.naturalWidth, sh = im.naturalHeight;
    if (square) { const s = Math.min(sw, sh); sx = (sw - s) / 2; sy = (sh - s) / 2; sw = sh = s; }
    const k = Math.min(1, max / Math.max(sw, sh));
    const cv = document.createElement('canvas'); cv.width = Math.round(sw * k); cv.height = Math.round(sh * k);
    cv.getContext('2d').drawImage(im, sx, sy, sw, sh, 0, 0, cv.width, cv.height);
    return new Promise(res => cv.toBlob(res, 'image/jpeg', .85));
  };
  const toDataUrl = blob => new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(blob); });
  /* Stores a photo and returns the reference kept on the item: an asset id, or a small data URL on this device. */
  C.storePhoto = async (file, { square = false } = {}) => {
    const blob = await C.shrink(file, 1200, square);
    if (C.assets && C.mode !== 'local') {
      try { const a = await C.assets.upload(blob); return { asset: a.id }; } catch { /* fall through */ }
    }
    const small = await C.shrink(file, 520, square);
    return { data: await toDataUrl(small) };
  };
  C.storePicture = async (blob, extra = {}) => {
    if (C.assets && C.mode !== 'local') { try { const a = await C.assets.upload(blob); return { asset: a.id, ...extra }; } catch { /* fall through */ } }
    return { data: await toDataUrl(blob), ...extra };
  };
  C.photoUrl = p => !p ? '' : p.asset ? `/_blob/${encodeURIComponent(p.asset)}` : (typeof p.data === 'string' && p.data.startsWith('data:image/')) ? p.data : '';

  /* ---------- asking Claude ---------- */
  C.ask = async (prompt, images = [], tier = 'default') => {
    const sample = window.claude?.use ? await window.claude.use('sample').catch(() => null) : null;
    if (!sample) throw { code: 'none', message: 'Identification needs this page open on claude.ai.' };
    const opts = { modelTier: tier };
    if (images.length) {
      const lim = await sample.limits?.().catch(() => null);
      if (lim && !lim.images) throw { code: 'noimages', message: 'Photo identification is not available here. Try searching by name.' };
      opts.images = images;
    }
    const full = `${prompt}\nAnswer with JSON only, no commentary.`;
    try { if (typeof sample.json === 'function') return await sample.json(full, opts); } catch (err) { if (err?.code === 'not_granted' || err?.code === 'rate_limited') throw err; }
    const r = await sample(full, opts);
    const t = r.text || ''; const a = t.indexOf('{'), b = t.lastIndexOf('}');
    return JSON.parse(t.slice(a, b + 1));
  };
  C.askError = err => err?.code === 'rate_limited' ? 'Claude is busy. Wait a minute and try again.' : err?.code === 'not_granted' ? 'Claude was not allowed to answer. You can fill the details in by hand.' : err?.message || 'Nothing came back. You can fill the details in by hand.';

  /* ---------- dialogs and toasts ---------- */
  const dlg = $('#dlg'), body = $('#dlgbody');
  /* A dialog can be closed and another opened straight away: the close event arrives later, so it only
     clears the dialog it belongs to. */
  let onClose = null, session = 0, closing = null;
  C.open = (html, closeFn) => { session++; body.innerHTML = html; onClose = closeFn || null; dlg.classList.remove('top'); if (!dlg.open) dlg.showModal(); return body; };
  C.close = () => { if (dlg.open) { closing = { s: session, f: onClose }; onClose = null; dlg.close(); } };
  dlg.addEventListener('close', () => {
    const c = closing || { s: session, f: onClose }; closing = null;
    if (c.s === session) { onClose = null; if (!dlg.open) body.innerHTML = ''; }
    c.f?.();
  });
  dlg.addEventListener('click', e => { if (e.target === dlg || e.target.closest('.x')) C.close(); });
  C.head = (title, sub = '') => `<div class="dhead"><div><h2>${title}</h2>${sub ? `<p class="sub">${sub}</p>` : ''}</div><button class="x" aria-label="Close">×</button></div>`;
  C.toast = (title, text, art = '', { action = null } = {}) => {
    const t = document.createElement('div'); t.className = 'toast' + (action ? ' act' : '');
    t.innerHTML = `${art || C.sealSvg?.('star', true) || ''}<div><b></b><span></span></div>${action ? '<button class="btn small ghost"></button>' : ''}`;
    t.querySelector('b').textContent = title; t.querySelector('span').textContent = text;
    if (action) { const b = t.querySelector('button'); b.textContent = action[0]; b.onclick = () => { t.remove(); action[1](); }; }
    $('#toasts').append(t); setTimeout(() => t.remove(), action ? 9000 : 5200);
  };
  C.dlgOpen = () => dlg.open;
  C.confirm = (title, text, yes = 'Remove') => new Promise(res => {
    let ok = false;
    const b = C.open(`${C.head(C.e(title))}<p>${C.e(text)}</p><div class="actions"><button class="btn ghost" data-no>Keep</button><button class="btn danger" data-yes>${C.e(yes)}</button></div>`, () => res(ok));
    b.querySelector('[data-no]').onclick = () => C.close();
    b.querySelector('[data-yes]').onclick = () => { ok = true; C.close(); };
  });

  /* ---------- routing ---------- */
  const VIEWS = ['home', 'whiskey', 'vinyl', 'books', 'atlas', 'wardrobe', 'milestones', 'ledgers'];
  C.view = 'home';
  C.go = name => { location.hash = name === 'home' ? '' : name; if (name === 'home' && C.view !== 'home') route(); };
  function route() {
    let name = VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'home';
    if (C.onlyRoom && name !== C.onlyRoom) name = C.onlyRoom;
    const prev = C.view; C.view = name;
    document.body.dataset.view = name;
    VIEWS.forEach(v => { $(`#v-${v}`).hidden = v !== name; });
    /* Rooms fold out of the piece of furniture they live in. */
    const sec = $(`#v-${name}`);
    if (prev === 'home' && name !== 'home' && C.foldFrom && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const r = sec.getBoundingClientRect(); sec.style.transformOrigin = `${C.foldFrom[0] - r.left}px ${C.foldFrom[1] - r.top + window.scrollY}px`;
      sec.classList.remove('foldin'); void sec.offsetWidth; sec.classList.add('foldin'); setTimeout(() => sec.classList.remove('foldin'), 700);
    }
    C.foldFrom = null;
    $$('.nav a, .pnav a').forEach(a => { if (a.dataset.go === name) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    if (prev !== name) C.mod[prev]?.hide?.();
    C.mod[name]?.show?.(prev);
    C.afterRender?.();
    $('#side').classList.remove('open'); $('#menu').setAttribute('aria-expanded', 'false'); C.profileMenu?.(false);
    $('#pbtn')?.classList.toggle('here', name === 'milestones' || name === 'ledgers');
    if (prev !== name) window.scrollTo(0, 0);
  }
  C.route = route;
  addEventListener('hashchange', route);
  $$('[data-go]').forEach(a => a.addEventListener('click', e => { if (a.dataset.go === 'home' && !location.hash) { e.preventDefault(); route(); } }));
  $('#menu').addEventListener('click', () => { const o = $('#side').classList.toggle('open'); $('#menu').setAttribute('aria-expanded', String(o)); });

  C.render = () => {
    const counts = { whiskey: C.list('whiskey').length, vinyl: C.list('vinyl').length, books: C.list('book').length, atlas: new Set(C.list('trip').map(t => t.country)).size, wardrobe: C.list('kit').length };
    $$('[data-count]').forEach(b => { b.textContent = counts[b.dataset.count] || ''; });
    C.renderLevel?.();
    C.mod[C.view]?.render?.();
    if (C.view !== 'home') C.mod.home?.dirty?.();
    C.afterRender?.();
  };
  return C;
})();
