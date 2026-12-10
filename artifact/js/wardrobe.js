/* The wardrobe: doors swing open onto a clothes rail. The rail, the turned hangers and the bends at each end follow
   the clothes rack in malethalbion-source (feature/stripe-checkout): shirts face you in the middle, turn on their hooks
   as they move away, and ride round the curved ends of the rail until they disappear behind. */
(() => {
  const { e, $ } = C;
  const rack = $('#kitrack'), bar = $('#rail'), arm = $('#armoire');
  let kits = [], selected = 0, settle = null, drag = null;

  /* ---- the curved rail (ported from shop-scene.js) ---- */
  const RISE = .24, TURN = Math.PI * .66, arcCache = new Map();
  function arcTable(bend) {
    if (!arcCache.has(bend)) {
      const steps = 48, table = [0];
      for (let i = 1; i <= steps; i++) { const a = TURN * (i - 1) / steps, b = TURN * i / steps; table.push(table[i - 1] + Math.hypot(bend * (Math.sin(b) - Math.sin(a)), bend * RISE * (Math.cos(a) - Math.cos(b)))); }
      if (arcCache.size > 8) arcCache.clear(); arcCache.set(bend, table);
    }
    return arcCache.get(bend);
  }
  function bendPlacement(past, bend) {
    if (bend <= 0 || past <= 0) return { out: Math.max(0, past), up: 0, depth: 0 };
    const table = arcTable(bend), steps = table.length - 1;
    if (past >= table[steps]) return { out: bend * Math.sin(TURN), up: bend * RISE * (1 - Math.cos(TURN)), depth: 1 };
    let i = 1; while (table[i] < past) i++;
    const angle = TURN * (i - 1 + (past - table[i - 1]) / (table[i] - table[i - 1])) / steps;
    return { out: bend * Math.sin(angle), up: bend * RISE * (1 - Math.cos(angle)), depth: (1 - Math.cos(angle)) / (1 - Math.cos(TURN)) };
  }
  function railPath(width) {
    const bend = Math.max(44, Math.min(170, width * .12)), rise = bend * RISE, steps = 28, base = rise * (1 - Math.cos(TURN)) + 8;
    const end = side => Array.from({ length: steps + 1 }, (_, i) => { const a = TURN * (1 - i / steps), x = bend * (1 - Math.sin(a)); return { x: side < 0 ? x : width - x, y: base - rise * (1 - Math.cos(a)), depth: (1 - Math.cos(a)) / (1 - Math.cos(TURN)) }; });
    return { points: [...end(-1), ...end(1).reverse()], base, height: base + 8, bend };
  }
  const BANDS = [[0, 3.5, '#3a4038'], [-.7, 2.6, '#6b7268'], [-1.5, 1.6, '#b9bdb2'], [-2.3, .75, '#f4f2ea']], rd = v => Math.round(v * 10) / 10;
  function drawRail() {
    const width = bar.clientWidth; if (!width) return;
    const { points, base, height, bend } = railPath(width);
    const normals = points.map((p, i) => { const b0 = points[Math.max(0, i - 1)], a0 = points[Math.min(points.length - 1, i + 1)], dx = a0.x - b0.x, dy = a0.y - b0.y, l = Math.hypot(dx, dy) || 1; return [dy / l, -dx / l]; });
    const band = ([off, half, col]) => { const side = sg => points.map((p, i) => { const sc = 1 - .5 * p.depth, al = -off * sc + sg * half * sc; return `${rd(p.x + normals[i][0] * al)},${rd(p.y + normals[i][1] * al)}`; }); return `<polygon points="${[...side(1), ...side(-1).reverse()].join(' ')}" fill="${col}"/>`; };
    bar.innerHTML = `<svg width="${rd(width)}" height="${rd(height)}" viewBox="0 0 ${rd(width)} ${rd(height)}" style="top:${rd(3.5 - base)}px" aria-hidden="true"><defs><linearGradient id="rf" gradientUnits="userSpaceOnUse" x1="0" y1="${rd(base - 4)}" x2="0" y2="8"><stop offset="0" stop-color="#fff"/><stop offset=".35" stop-color="#fff" stop-opacity=".8"/><stop offset=".8" stop-color="#fff" stop-opacity=".25"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><mask id="rm" maskUnits="userSpaceOnUse" x="0" y="0" width="${rd(width)}" height="${rd(height)}"><rect width="${rd(width)}" height="${rd(height)}" fill="url(#rf)"/></mask></defs><g mask="url(#rm)">${BANDS.map(band).join('')}</g></svg>`;
    bar.style.setProperty('--bend', `${rd(bend)}px`);
  }
  function railBends() {
    const bend = parseFloat(bar.style.getPropertyValue('--bend')) || 0; if (!bend) return null;
    const rb = rack.getBoundingClientRect(), bb = bar.getBoundingClientRect();
    return { bend, left: bb.left - rb.left + bend, right: bb.right - rb.left - bend };
  }
  /* ---- posing every shirt from the rail position ---- */
  function pose() {
    const center = rack.scrollLeft + rack.clientWidth / 2, items = [...rack.querySelectorAll('.gar')];
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches, bends = reduced ? null : railBends(), half = rack.clientWidth / 2;
    const poses = items.map(it => ({ it, w: it.offsetWidth || 200, d: (it.offsetLeft + it.offsetWidth / 2 - center) / (it.offsetWidth || 200) }));
    poses.forEach(({ it, w, d }) => {
      const pr = Math.min(1, Math.abs(d)), eased = pr * pr * (3 - 2 * pr), seed = (+it.dataset.i + 1) * .381966 % 1 - .5, far = Math.min(2, Math.max(0, Math.abs(d) - 1));
      const angle = Math.round(Math.sign(d) * (62 + seed * 10) * eased * 10) / 10;
      let move = 0, lift = 0, depth = 0;
      if (bends) { const x = half + d * w, side = x < bends.left ? -1 : x > bends.right ? 1 : 0; if (side) { const past = side < 0 ? bends.left - x : x - bends.right, s = bendPlacement(past, bends.bend); move = side * (s.out - past); lift = s.up; depth = s.depth; } }
      const img = it.firstElementChild;
      img.style.transform = reduced ? 'none' : `${move || lift ? `translate(${move.toFixed(1)}px, ${(-lift).toFixed(1)}px) ` : ''}rotateY(${angle}deg) scale(${((1 - .12 * eased - .05 * far) * (1 - .5 * depth)).toFixed(3)}) rotate(${(seed * 5 * eased).toFixed(2)}deg)`;
      img.style.opacity = String(+((1 - .08 * eased) * (1 - depth ** 2)).toFixed(3));
      it.style.setProperty('--shade', ((1 - .42 * eased - .12 * far) * (1 - .55 * depth)).toFixed(3));
    });
    const near = poses.reduce((a, b) => Math.abs(b.d) < Math.abs(a.d) ? b : a, poses[0] || { it: null });
    if (near?.it) { const i = +near.it.dataset.i; if (i !== selected) { selected = i; info(); } }
  }

  function info() {
    const k = kits[selected];
    $('#wa-pos').textContent = kits.length ? `${selected + 1} of ${kits.length}` : '';
    $('#wa-prev').disabled = selected <= 0; $('#wa-next').disabled = selected >= kits.length - 1;
    rack.querySelectorAll('.gar').forEach(g => g.setAttribute('aria-pressed', String(+g.dataset.i === selected)));
    $('#kitinfo').innerHTML = k ? `<h2>${e(C.kitLabel(k))}</h2><p>${e([k.player ? `${k.player}${k.number ? ` ${k.number}` : ''}` : '', k.maker, k.sponsor].filter(Boolean).join(' · ') || 'No name on the back')}</p><button class="btn small ghost" data-open>Take it off the rail</button>` : '';
  }
  function render() {
    const q = $('#wa-q').value.trim().toLowerCase(), all = C.list('kit');
    const named = all.filter(k => k.player).length;
    $('#wa-sub').textContent = `${C.plural(all.length, 'shirt')}${named ? ` · ${named} with a name on the back` : ''} · ${C.plural(new Set(all.map(k => k.team)).size, 'team')}`;
    const prevId = kits[selected]?.id;
    kits = all.filter(k => !q || `${k.team} ${k.season} ${k.variant} ${k.player} ${k.number}`.toLowerCase().includes(q)).sort((a, b) => String(a.team).localeCompare(String(b.team)) || String(a.season).localeCompare(String(b.season)));
    rack.innerHTML = kits.length ? kits.map((k, i) => `<button class="gar" data-i="${i}" aria-label="${e(C.kitLabel(k))}${k.player ? `, ${e(k.player)}` : ''}"><span class="pose">${C.shirt(k)}</span></button>`).join('')
      : `<p class="kitempty">${all.length ? 'No kit matches that search.' : 'The rail is bare. Hang your first kit with + Kit: one photo of the front, one of the back.'}</p>`;
    const keep = kits.findIndex(k => k.id === prevId);
    selected = keep >= 0 ? keep : Math.min(selected, Math.max(0, kits.length - 1));
    requestAnimationFrame(() => { drawRail(); to(selected, false); pose(); info(); });
  }
  function to(i, smooth = true) {
    const it = rack.querySelector(`.gar[data-i="${i}"]`); if (!it) return;
    rack.scrollTo({ left: it.offsetLeft + it.offsetWidth / 2 - rack.clientWidth / 2, behavior: smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto' });
  }
  function detail(k) {
    let angle = 0;
    const b = C.open(`${C.head(`<span class="label">${e(C.kitLabel(k))}</span>`, e([k.player ? `${k.player}${k.number ? ` · ${k.number}` : ''}` : '', k.maker, k.sponsor].filter(Boolean).join(' · ')))}
      <div class="flipwrap" id="fw" aria-label="Drag to turn the shirt"><div class="flip" id="fl"><div class="front">${C.shirt(k, 'front')}</div><div class="back">${C.shirt(k, 'back')}</div></div></div>
      <dl class="kv"><dt>Team</dt><dd>${e(k.team)}</dd><dt>Season</dt><dd>${e(k.season || 'Unknown')}</dd><dt>Kit</dt><dd>${e(k.variant || '')}</dd>${k.player ? `<dt>Name</dt><dd>${e(k.player)} ${e(k.number || '')}</dd>` : ''}<dt>Added</dt><dd>${e(C.fmtDate(k.added))}</dd>${k.notes ? `<dt>Notes</dt><dd>${e(k.notes)}</dd>` : ''}</dl>
      <div class="actions"><button class="btn ghost left" data-edit>Edit</button><button class="btn" data-turn>Show the back</button></div>`);
    const fl = b.querySelector('#fl'), fw = b.querySelector('#fw'), btn = b.querySelector('[data-turn]');
    const set = a => { angle = a; fl.style.transform = `rotateY(${a}deg)`; btn.textContent = Math.round(((a % 360) + 360) % 360 / 180) % 2 ? 'Show the front' : 'Show the back'; };
    btn.onclick = () => set(Math.round(angle / 180) * 180 + 180);
    let d0 = null;
    fw.addEventListener('pointerdown', ev => { d0 = { x: ev.clientX, a: angle }; fl.classList.add('drag'); fw.setPointerCapture(ev.pointerId); });
    fw.addEventListener('pointermove', ev => { if (d0) set(d0.a + (ev.clientX - d0.x) * .7); });
    const up = () => { if (!d0) return; d0 = null; fl.classList.remove('drag'); set(Math.round(angle / 180) * 180); };
    fw.addEventListener('pointerup', up); fw.addEventListener('pointercancel', up);
    b.querySelector('[data-edit]').onclick = () => C.addKit({ edit: k });
  }

  let frame = 0;
  rack.addEventListener('scroll', () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(pose); }, { passive: true });
  rack.addEventListener('click', ev => {
    if (drag?.moved) return;
    const g = ev.target.closest('.gar'); if (!g) return;
    const i = +g.dataset.i; if (i === selected) detail(kits[i]); else to(i);
  });
  rack.addEventListener('pointerdown', ev => { if (ev.pointerType !== 'mouse') return; drag = { x: ev.clientX, s: rack.scrollLeft, moved: false }; });
  addEventListener('pointermove', ev => { if (!drag) return; const dx = ev.clientX - drag.x; if (Math.abs(dx) > 4) { drag.moved = true; rack.classList.add('drag'); } rack.scrollLeft = drag.s - dx; });
  addEventListener('pointerup', () => { if (!drag) return; rack.classList.remove('drag'); const d = drag; setTimeout(() => { if (drag === d) drag = null; }, 0); if (d.moved) to(selected); });
  rack.addEventListener('keydown', ev => { if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') { ev.preventDefault(); to(Math.max(0, Math.min(kits.length - 1, selected + (ev.key === 'ArrowRight' ? 1 : -1)))); } if (ev.key === 'Enter' && kits[selected]) detail(kits[selected]); });
  $('#wa-prev').onclick = () => to(selected - 1);
  $('#wa-next').onclick = () => to(selected + 1);
  $('#kitinfo').addEventListener('click', ev => { if (ev.target.closest('[data-open]') && kits[selected]) detail(kits[selected]); });
  $('#wa-q').addEventListener('input', render);
  $('#wa-add').onclick = () => C.addKit();
  new ResizeObserver(() => { if (C.view === 'wardrobe') { drawRail(); pose(); } }).observe(bar);
  C.mod.wardrobe = {
    render, show: () => { arm.classList.remove('open'); render(); clearTimeout(settle); settle = setTimeout(() => arm.classList.add('open'), 120); },
    hide: () => arm.classList.remove('open'),
    open: id => { render(); const i = kits.findIndex(k => k.id === id); if (i >= 0) { to(i); detail(kits[i]); } },
  };
})();
