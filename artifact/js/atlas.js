/* The atlas: the globe unrolls into a scratch map. Gold foil covers the world; each visit scratches a country
   clearer. Zoom into a country to log its regions (Cusco, Bavaria, Prague…) and cities, which scratch the same way. */
(() => {
  const { e, $ } = C;
  let topoP = null, regionsP = null;
  C.topo = () => (topoP ||= fetch('data/countries.json').then(r => { if (!r.ok) throw new Error('map'); return r.json(); }));
  C.regionTopo = () => (regionsP ||= fetch('data/regions.json').then(r => { if (!r.ok) throw new Error('regions'); return r.json(); }));
  /* Every town of 15,000 people or more, with its coordinates and region, so finding a city needs no network. */
  let citiesP = null;
  C.cities = () => (citiesP ||= fetch('data/cities.json').then(r => { if (!r.ok) throw new Error('cities'); return r.json(); }).catch(() => ({})));
  const fold = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const findCity = async (iso, name) => { const list = (await C.cities())[iso] || [], q = fold(name); const hit = list.find(c => fold(c[0]) === q) || list.find(c => fold(c[0]).startsWith(q) && q.length > 3); return hit ? { name: hit[0], lat: hit[1], lon: hit[2], region: hit[3] } : null; };
  /* Rank a name against a folded query: exact, then prefix, then a word inside it, then anywhere. -1 is no match. */
  const rank = (name, q) => { const n = fold(name); if (n === q) return 0; if (n.startsWith(q)) return 1; if (n.split(/[\s\-'’(),.]+/).some(w => w.startsWith(q))) return 2; return n.includes(q) ? 3 : -1; };
  const ALIAS = { usa: 'United States of America', us: 'United States of America', america: 'United States of America', uk: 'United Kingdom', britain: 'United Kingdom', 'great britain': 'United Kingdom', england: 'United Kingdom', scotland: 'United Kingdom', wales: 'United Kingdom', holland: 'Netherlands', 'czech republic': 'Czechia', uae: 'United Arab Emirates', emirates: 'United Arab Emirates', drc: 'Dem. Rep. Congo', 'south korea': 'South Korea', korea: 'South Korea', 'ivory coast': "Côte d'Ivoire", burma: 'Myanmar', turkiye: 'Turkey', 'bosnia': 'Bosnia and Herz.', 'vatican': 'Vatican' };
  let mode = 'ledger';
  /* d3 and topojson load the first time the atlas opens (or when the browser is idle), not with the page. */
  let libsP = null;
  C.mapLibs = () => (libsP ||= Promise.all(['d3/7.9.0/d3.min.js', 'topojson/3.0.2/topojson.min.js'].map(u => new Promise((res, rej) => { const s = document.createElement('script'); s.src = `https://cdnjs.cloudflare.com/ajax/libs/${u}`; s.onload = res; s.onerror = () => { libsP = null; rej(new Error('lib')); }; document.head.append(s); }))));
  let svg = null; const wrap = $('#mapwrap'), tip = $('#maptip');
  /* One colour each: countries you've been to, regions within them, and city pins. */
  const LAND = '#3fa392', REGION = '#f2d58a', PIN = '#d9483b';
  const level = n => Math.min(4, n);
  let feats = [], byId = new Map(), proj, path, W = 0, H = 0, zoom, zg, k = 1, focus = null, focusK = 1, ready = false, morphing = false, drawSeq = 0;
  const regionCache = new Map();

  const visitsBy = () => { const m = new Map(); C.list('trip').forEach(t => m.set(t.country, [...(m.get(t.country) || []), t])); m.forEach(v => v.sort((a, b) => String(endOf(b)).localeCompare(String(endOf(a)))));  return m; };
  const endOf = t => t.lived ? (t.until || '9999') : t.date;
  const livedIn = () => C.list('trip').filter(t => t.lived);
  const placesIn = iso => C.list('place').filter(p => p.country === iso);
  const scr = n => `<span class="scr" aria-label="scratched ${level(n)} of 4">${[1, 2, 3, 4].map(i => `<i class="${i <= level(n) ? 'on' : ''}"></i>`).join('')}</span>`;

  function defs() {
        return `<defs>
      <pattern id="foil" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><rect width="5" height="5" fill="#b08c50"/><rect width="1.4" height="5" fill="#c4a061"/><rect x="3" width=".5" height="5" fill="#977538"/></pattern>
      <linearGradient id="sheen" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".18"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".2"/></linearGradient>
    </defs>`;
  }

  function size() { W = wrap.clientWidth; H = wrap.clientHeight; }
  function fitProj() { proj = d3.geoNaturalEarth1().fitExtent([[12, 12], [W - 12, H - 12]], { type: 'Sphere' }); path = d3.geoPath(proj); }

  function build() {
    const v = visitsBy();
    svg.attr('viewBox', `0 0 ${W} ${H}`).html(defs());
    zg = svg.append('g');
    zg.append('path').attr('d', path({ type: 'Sphere' })).attr('fill', '#10201d').attr('stroke', '#3d5048');
    zg.append('path').attr('d', path(d3.geoGraticule10())).attr('fill', 'none').attr('stroke', '#c9b58a').attr('stroke-opacity', .12).attr('stroke-width', .5).style('vector-effect', 'non-scaling-stroke');
    const g = zg.append('g').attr('class', 'cty');
    feats.forEach(f => {
      const n = (v.get(f.id) || []).length, d = path(f);
      if (!d) return;
      if (n) g.append('path').attr('d', d).attr('fill', LAND);
      else g.append('path').attr('d', d).attr('fill', 'url(#foil)');
      if (n) g.append('path').attr('class', 'edge').attr('d', d).attr('fill', 'none').attr('stroke', '#fbe9bd').attr('stroke-width', 1.1).attr('stroke-opacity', .85).style('vector-effect', 'non-scaling-stroke');
    });
    zg.append('rect').attr('x', 0).attr('y', 0).attr('width', W).attr('height', H).attr('fill', 'url(#sheen)').attr('pointer-events', 'none').attr('mask', null);
    zg.append('g').attr('class', 'regions');
    zg.append('g').attr('class', 'cty hits').selectAll('path').data(feats).join('path').attr('class', 'hit').attr('d', f => path(f))
      .on('mousemove', (ev, f) => { const n = (v.get(f.id) || []).length; const [x, y] = d3.pointer(ev, wrap); tip.hidden = false; tip.style.left = `${x}px`; tip.style.top = `${y}px`; tip.textContent = `${f.properties.n}${n ? ` · ${C.plural(n, 'visit')}` : ''}`; })
      .on('mouseleave', () => { tip.hidden = true; })
      .on('click', (ev, f) => { tip.hidden = true; enter(f.id); });
    zg.append('g').attr('class', 'pins');
    zoom = d3.zoom().scaleExtent([1, 400]).translateExtent([[-W * .2, -H * .2], [W * 1.2, H * 1.2]]).on('zoom', ev => { k = ev.transform.k; zg.attr('transform', ev.transform); scalePins(); detail(); })
      .on('end', () => { const s = `scale(${(1 / k).toFixed(4)})`; svg.select('#foil').attr('patternTransform', `${s} rotate(35)`); });
    svg.call(zoom).on('dblclick.zoom', null);
    drawFocus();
    ready = true;
  }
  /* Zoomed out, the map shows only scratched countries; regions, pins and routes fade in as you zoom in. */
  const detailK = () => focus ? Math.min(2.4, focusK * .7) : 2.4;
  function detail() { const near = k >= detailK(); svg.classed('far', !near).classed('near', focus ? near : k >= 5); }
  function scalePins() {
    zg.selectAll('.pin circle.dot').attr('r', d => (2.4 + level(d.visits.length) * .9) / k).attr('stroke-width', 1 / k);
    zg.selectAll('.pin circle.ring').attr('r', d => (5 + level(d.visits.length) * 1.6) / k).attr('stroke-width', 1 / k);
    zg.selectAll('.pin text').attr('font-size', 12 / k).attr('dx', 7 / k).attr('dy', 4 / k).attr('stroke-width', 3 / k);
    zg.selectAll('.next circle').attr('r', 6 / k);
    zg.selectAll('.next text').attr('font-size', 13 / k).attr('dx', 9 / k).attr('dy', 4 / k).attr('stroke-width', 3 / k);
    zg.selectAll('.regions text').attr('font-size', 9.5 / k).attr('stroke-width', 2.5 / k);
    zg.selectAll('.regions path').attr('stroke-width', .8 / k);
    if (!labelRaf) labelRaf = requestAnimationFrame(() => { labelRaf = 0; layoutLabels(); });
  }
  /* ---------- labels that keep out of each other's way ----------
     Worked out in screen pixels at the current zoom. Pins claim their own spot first; then each city label tries
     right, left, above and below its pin, most visited first, and stays hidden if all four overlap something.
     Region names come last, only where the name fits inside the region and is not also a city's name.
     Zooming in spreads the pins apart, so more labels come back. */
  let labelRaf = 0;
  const measure = (() => { const cx = document.createElement('canvas').getContext('2d'), cache = new Map(); return (t, font, track = 0) => { const key = font + track + t; if (!cache.has(key)) { cx.font = font; cache.set(key, cx.measureText(t).width + t.length * track); } return cache.get(key); }; })();
  const hits = (a, list) => list.some(b => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0);
  function layoutLabels() {
    if (!zg) return;
    const taken = [], box = (x0, y0, x1, y1) => ({ x0, y0, x1, y1 });
    const pinsSel = zg.selectAll('.pin'), nextSel = zg.selectAll('.next');
    pinsSel.each(function (p) { const [x, y] = proj([+p.lon, +p.lat]), r = 5 + level(p.visits.length) * 1.6; taken.push(box(x * k - r, y * k - r, x * k + r, y * k + r)); });
    nextSel.each(function (n) { const [x, y] = proj([+n.lon, +n.lat]); taken.push(box(x * k - 7, y * k - 7, x * k + 7, y * k + 7)); });
    const shown = new Set();
    const place = (sel, size, font, gap, rOf) => {
      const items = []; sel.each(function (d) { items.push([this, d]); });
      items.sort((a, b) => (b[1].visits?.length || 0) - (a[1].visits?.length || 0) || String(a[1].name).localeCompare(b[1].name));
      for (const [g, d] of items) {
        const t = g.querySelector('text'); if (!t) continue;
        const [px, py] = proj([+d.lon, +d.lat]), x = px * k, y = py * k, w = measure(d.name, `${size}px ${font}`), h = size, r = rOf(d) + gap;
        const spots = [['start', r, h * .35, box(x + r, y - h / 2, x + r + w, y + h / 2)], ['end', -r, h * .35, box(x - r - w, y - h / 2, x - r, y + h / 2)],
          ['middle', 0, -r - 2, box(x - w / 2, y - r - h - 2, x + w / 2, y - r)], ['middle', 0, r + h * .8, box(x - w / 2, y + r, x + w / 2, y + r + h + 2)]];
        const s = spots.find(sp => !hits(sp[3], taken));
        if (!s) { t.setAttribute('display', 'none'); continue; }
        taken.push(s[3]); shown.add(String(d.name).toLowerCase());
        t.removeAttribute('display'); t.setAttribute('text-anchor', s[0]); t.setAttribute('dx', s[1] / k); t.setAttribute('dy', s[2] / k);
      }
    };
    place(pinsSel, 12, 'Jost', 2, p => 5.2 + level(p.visits.length) * 1.6);
    place(nextSel, 13, '"Cormorant Garamond"', 2, () => 7.2);
    const regs = []; zg.selectAll('.regions text').each(function (f) { regs.push([this, f]); });
    regs.forEach(([, f]) => { if (f._area == null) f._area = path.area(f); });
    const cityNames = new Set(zg.selectAll('.pin').data().map(p => String(p.name).toLowerCase()));
    regs.sort((a, b) => b[1]._area - a[1]._area);
    for (const [t, f] of regs) {
      if (!f._at) {
        let part = f;
        if (f.geometry.type === 'MultiPolygon') part = { type: 'Feature', geometry: { type: 'Polygon', coordinates: f.geometry.coordinates.reduce((a, b) => d3.geoArea({ type: 'Polygon', coordinates: b }) > d3.geoArea({ type: 'Polygon', coordinates: a }) ? b : a) } };
        f._at = path.centroid(part); f._bb = path.bounds(part); f._area = path.area(part);
        t.setAttribute('transform', `translate(${f._at})`); t.setAttribute('dy', '.35em'); t.setAttribute('fill-opacity', '.78');
      }
      const [cx, cy] = f._at, [[x0, y0], [x1, y1]] = f._bb, x = cx * k, y = cy * k;
      const name = String(f.properties.n), w = measure(name.toUpperCase(), '9.5px Jost', 9.5 * .12), h = 10;
      const b = box(x - w / 2 - 2, y - h / 2, x + w / 2 + 2, y + h / 2);
      const fits = (x1 - x0) * k > w * .9 && (y1 - y0) * k > h * 1.6;
      if (!fits || cityNames.has(name.toLowerCase()) || hits(b, taken)) { t.setAttribute('display', 'none'); continue; }
      taken.push(b); t.removeAttribute('display');
    }
  }

  async function regionFeatures(iso) {
    if (regionCache.has(iso)) return regionCache.get(iso);
    const rt = await C.regionTopo();
    const out = [];
    Object.values(rt.objects).forEach(obj => { const geoms = obj.geometries.filter(g => g.properties?.c === iso); if (geoms.length) out.push(...topojson.feature(rt, { type: 'GeometryCollection', geometries: geoms }).features); });
    out.forEach(f => { f.properties = { ...f.properties, n: String(f.properties.n || f.properties.l).replace(/\s+Depar?t[ae]?ment$/i, '') }; });
    regionCache.set(iso, out); return out;
  }
  async function drawFocus() {
    const my = ++drawSeq;
    const rg = zg.select('.regions').html(''), pins = zg.select('.pins').html('');
    const places = focus ? placesIn(focus) : C.list('place'), regPlaces = places.filter(p => p.type === 'region');
    const isos = focus ? [focus] : [...new Set(regPlaces.map(p => p.country))];
    if (isos.length) {
      const sets = await Promise.all(isos.map(iso => regionFeatures(iso).catch(() => [])));
      if (my !== drawSeq) return;
      isos.forEach((iso, i) => {
        const vis = new Map(regPlaces.filter(p => p.country === iso).map(p => [p.name.toLowerCase(), p.visits.length]));
        const nOf = f => vis.get(f.properties.n.toLowerCase()) || vis.get(String(f.properties.l).toLowerCase()) || 0;
        const regs = focus ? sets[i] : sets[i].filter(nOf), g = rg.append('g'), been = visitsBy().has(iso);
        g.selectAll('path').data(regs).join('path').attr('d', f => path(f))
          .attr('fill', f => nOf(f) ? REGION : been ? LAND : 'transparent').attr('fill-opacity', f => nOf(f) ? .82 : 1)
          .attr('stroke', '#1b1712').attr('stroke-opacity', .55).style('pointer-events', 'none');
        g.selectAll('text').data(regs.filter(nOf)).join('text')
          .attr('transform', f => `translate(${path.centroid(f)})`).attr('text-anchor', 'middle').attr('fill', '#1b1712').attr('stroke', REGION).attr('paint-order', 'stroke').attr('font-family', 'Jost, sans-serif').attr('letter-spacing', '.12em').style('text-transform', 'uppercase').text(f => f.properties.n);
      });
    } else if (my !== drawSeq) return;
    const cities = places.filter(p => p.type === 'city' && Number.isFinite(+p.lat) && Number.isFinite(+p.lon));
    /* Routes: on each visit, the cities you saw, joined in the order you logged them. */
    if (focus) {
      const routes = (visitsBy().get(focus) || []).map(t => cities.filter(p => p.visits.some(v => v.trip === t.id))).filter(r => r.length > 1 && r.length <= 8);
      pins.selectAll('path.route').data(routes).join('path').attr('class', 'route').attr('d', r => path({ type: 'LineString', coordinates: r.map(p => [+p.lon, +p.lat]) }))
        .attr('fill', 'none').attr('stroke', (r, i) => ['#7a2528', '#2f4a6b', '#3d6b4a', '#8a5a1f'][i % 4]).attr('stroke-width', 1.6).attr('stroke-dasharray', '5 4').attr('stroke-linecap', 'round').style('vector-effect', 'non-scaling-stroke').attr('opacity', .85);
    }
    /* Places you mean to go: hollow, dashed pins, not scratched. */
    const next = C.list('next').filter(n => Number.isFinite(+n.lat) && (!focus || n.country === focus));
    const ng = pins.selectAll('g.next').data(next).join('g').attr('class', n => `next ${n.type === 'city' ? 'city' : 'whole'}`).attr('transform', n => `translate(${proj([+n.lon, +n.lat])})`);
    ng.append('circle').attr('class', 'nring').attr('fill', 'rgba(16,32,29,.5)').attr('stroke', '#f3dca6').attr('stroke-dasharray', '2 2').style('vector-effect', 'non-scaling-stroke');
    ng.append('text').attr('fill', '#f3dca6').attr('stroke', '#10201d').attr('paint-order', 'stroke').attr('font-family', 'Cormorant Garamond, serif').attr('font-style', 'italic').text(n => n.name);
    ng.append('title').text(n => `${n.name}: somewhere to go${n.note ? ` (${n.note})` : ''}`);
    const pg = pins.selectAll('g.pin').data(cities).join('g').attr('class', 'pin').attr('transform', p => `translate(${proj([+p.lon, +p.lat])})`);
    pg.append('circle').attr('class', 'ring').attr('fill', 'none').attr('stroke', '#f3dca6').attr('stroke-opacity', .6);
    pg.append('circle').attr('class', 'dot').attr('fill', PIN).attr('stroke', '#f3dca6');
    pg.append('text').attr('fill', '#f3e7c8').attr('stroke', '#10201d').attr('paint-order', 'stroke').attr('font-family', 'Jost, sans-serif').text(p => p.name);
    pg.append('title').text(p => `${p.name} · ${C.plural(p.visits.length, 'visit')}`);
    scalePins(); detail();
  }
  function boundsOf(f) {
    if (f.geometry.type !== 'MultiPolygon') return path.bounds(f);
    const polys = f.geometry.coordinates.map(c => ({ type: 'Polygon', coordinates: c }));
    const big = polys.reduce((a, b) => d3.geoArea(b) > d3.geoArea(a) ? b : a), c0 = d3.geoCentroid(big);
    const near = polys.filter(p => d3.geoDistance(d3.geoCentroid(p), c0) < .45);
    return path.bounds({ type: 'MultiPolygon', coordinates: near.map(p => p.coordinates) });
  }
  function enter(iso) {
    const f = byId.get(iso); if (!f) return;
    focus = C.atlasFocus = iso;
    const [[x0, y0], [x1, y1]] = boundsOf(f);
    const s = Math.max(1, Math.min(260, .6 / Math.max((x1 - x0) / W, (y1 - y0) / H)));
    focusK = s;
    svg.transition().duration(900).call(zoom.transform, d3.zoomIdentity.translate(W / 2, H / 2).scale(s).translate(-(x0 + x1) / 2, -(y0 + y1) / 2));
    drawFocus(); ledger(); head();
  }
  function world() {
    focus = C.atlasFocus = null;
    svg.transition().duration(800).call(zoom.transform, d3.zoomIdentity);
    drawFocus(); ledger(); head();
  }
  function head() {
    const v = visitsBy(), conts = new Set([...v.keys()].map(id => byId.get(id)?.properties.k).filter(k => k && !/Antarctica|Seven seas/i.test(k)));
    const places = C.list('place');
    $('#at-sub').textContent = focus ? `${byId.get(focus)?.properties.n} · ${C.plural((v.get(focus) || []).length, 'visit')} · ${C.plural(placesIn(focus).length, 'place')} logged` : `${C.plural(v.size, 'country', 'countries')} · ${conts.size} of 6 continents · ${C.plural(places.filter(p => p.type === 'region').length, 'region')} · ${C.plural(places.filter(p => p.type === 'city').length, 'city', 'cities')}`;
    $('#at-world').hidden = !focus;
    $('#at-add').textContent = focus ? 'Add places' : 'Add country';
    $('#at-time').hidden = !!focus; $('#at-time').textContent = mode === 'time' ? 'Ledger' : 'Timeline'; $('#at-time').setAttribute('aria-pressed', String(mode === 'time'));
  }
  /* ---------- visits: a month and a year, with the regions and cities seen on that trip ---------- */
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  C.fmtMonth = s => { const [y, m] = String(s || '').split('-'); if (!y) return ''; return m ? `${MON[+m - 1]} ${y}` : y; };
  const thisMonth = () => C.today().slice(0, 7);
  const tripLabel = t => `${t.lived ? `Lived here · ${span(t)}` : C.fmtMonth(t.date) || 'Date unknown'}${t.note ? ` · ${t.note}` : ''}`;
  /* A place's visits point at trips; older entries may still carry a date of their own. */
  const visitDate = v => (v.trip ? C.get(v.trip)?.date : v.date) || '';
  const lastSeen = p => p.visits.map(visitDate).sort().at(-1) || '';
  const placesOnTrip = id => C.list('place').filter(p => p.visits.some(v => v.trip === id));
  const whenFields = (val = thisMonth(), p = 'w', label = '') => {
    const [y, m] = String(val || '').split('-'), now = new Date().getFullYear();
    return `<div class="grid2 when" id="${p}box"><label class="field"><span>${label ? `${label} · month` : 'Month'}</span><select id="${p}m"><option value="">Not sure</option>${MONTHS.map((n, i) => `<option value="${String(i + 1).padStart(2, '0')}"${m && +m === i + 1 ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
      <label class="field"><span>${label ? `${label} · year` : 'Year'}</span><select id="${p}y">${Array.from({ length: now - 1939 }, (_, i) => now - i).map(n => `<option${String(n) === y ? ' selected' : ''}>${n}</option>`).join('')}</select></label></div>`;
  };
  const readWhen = (b, p = 'w') => { const y = b.querySelector(`#${p}y`).value, m = b.querySelector(`#${p}m`).value; return m ? `${y}-${m}` : y; };
  /* A stay: from when, and until when (or still there). */
  const stayFields = (from = '', until = '') => `${whenFields(from || thisMonth(), 'w', 'From')}
    <label class="also still"><input id="still" type="checkbox"${until ? '' : ' checked'}> I still live here</label>
    <div id="untilwrap"${until ? '' : ' hidden'}>${whenFields(until || thisMonth(), 'u', 'Until')}</div>`;
  const bindStay = b => { const c = b.querySelector('#still'); if (c) c.onchange = () => { b.querySelector('#untilwrap').hidden = c.checked; }; };
  const readUntil = b => b.querySelector('#still')?.checked ? '' : readWhen(b, 'u');
  const span = t => `${C.fmtMonth(t.date) || '?'} – ${t.until ? C.fmtMonth(t.until) : 'present'}`;

  function ledger() {
    const v = visitsBy(), L = $('#ledger');
    const nextIn = iso => C.list('next').filter(n => !iso || n.country === iso);
    const nextSec = iso => { const n = nextIn(iso); return n.length ? `<h3 style="margin-top:22px">Next</h3><ul class="nextlist">${n.map(x => `<li><button data-n="${e(x.id)}"><span>${e(x.name)}${x.type === 'city' && !iso ? ` <small class="cn">${e(byId.get(x.country)?.properties.n || '')}</small>` : ''}</span><small>${e(x.note || 'Someday')}</small></button></li>`).join('')}</ul>` : ''; };
    const thumbs = t => (t.photos || []).length ? `<p class="phs">${t.photos.map((p, i) => `<button class="ph" data-ph="${e(t.id)}:${i}" aria-label="Photo ${i + 1} from ${e(t.name)}"><img src="${e(C.photoUrl(p))}" alt="" loading="lazy"></button>`).join('')}</p>` : '';
    if (!focus && mode === 'time') {
      const trips = C.list('trip').sort((a, b) => String(b.date).localeCompare(String(a.date))), years = [...new Set(trips.map(t => String(t.date).slice(0, 4)))];
      L.innerHTML = `<div class="stat"><div><b>${trips.length}</b><span>visits</span></div><div><b>${years.length}</b><span>years</span></div><div><b>${C.list('trip').reduce((n, t) => n + (t.photos?.length || 0), 0)}</b><span>photos</span></div></div>
        ${years.map(y => `<h3>${e(y)}</h3><ul class="tl">${trips.filter(t => String(t.date).startsWith(y)).map(t => { const ps = placesOnTrip(t.id); return `<li><button data-c="${e(t.country)}"><i>${e(MON[+String(t.date).slice(5, 7) - 1] || '')}</i><span><b>${e(t.lived ? `Moved to ${t.name}` : t.name)}</b>${t.lived || t.note || ps.length ? `<small>${e([t.lived ? `Lived here ${span(t)}` : '', t.note, ps.map(p => p.name).join(', ')].filter(Boolean).join(' · '))}</small>` : ''}</span></button>${thumbs(t)}</li>`; }).join('')}</ul>`).join('') || '<p class="sub">No visits yet.</p>'}`;
      return;
    }
    if (!focus) {
      const conts = new Set([...v.keys()].map(id => byId.get(id)?.properties.k).filter(k => k && !/Antarctica|Seven seas/i.test(k)));
      const rows = [...v.entries()].map(([id, t]) => [id, t.filter(x => !x.lived)]).filter(([, t]) => t.length).sort((a, b) => String(b[1][0].date).localeCompare(String(a[1][0].date)));
      const homes = livedIn().sort((a, b) => String(endOf(b)).localeCompare(String(endOf(a))));
      L.innerHTML = `<div class="stat"><div><b>${v.size}</b><span>countries</span></div><div><b>${Math.round(v.size / 195 * 100)}%</b><span>of 195</span></div><div><b>${conts.size}</b><span>continents</span></div></div>
        ${homes.length ? `<h3>Lived in</h3><ul class="homes">${homes.map(t => `<li><button data-c="${e(t.country)}"><span>${e(byId.get(t.country)?.properties.n || t.name)}</span><small>${e(span(t))}</small></button></li>`).join('')}</ul>` : ''}
        <h3>Where you've been</h3>${rows.length ? `<ul>${rows.map(([id, t]) => `<li><button data-c="${e(id)}"><span>${e(byId.get(id)?.properties.n || t[0].name)} ${scr(t.length)}</span><small>${e(C.fmtMonth(t[0].date))}</small></button></li>`).join('')}</ul>` : (homes.length ? '<p class="sub">No visits yet.</p>' : '<p class="sub">Nothing scratched yet. Add the first country you have been to.</p>')}
        ${nextSec(null)}
        <p class="fine" style="margin-top:16px">A country you've been to or lived in comes clean of its foil. Click one to see its visits and the regions and cities you saw on each.</p>`;
      return;
    }
    const t = v.get(focus) || [], places = placesIn(focus).sort((a, b) => b.visits.length - a.visits.length);
    const sec = (type, title) => { const p = places.filter(x => x.type === type); return p.length ? `<h3 style="margin-top:18px">${title}</h3><ul>${p.map(x => `<li><button data-p="${e(x.id)}"><span>${e(x.name)} ${scr(x.visits.length)}</span><small>${e(C.fmtMonth(lastSeen(x)))}</small></button></li>`).join('')}</ul>` : ''; };
    L.innerHTML = `<h3>${e(byId.get(focus)?.properties.n)}</h3><p class="sub">${C.plural(t.length, 'visit')} ${scr(t.length)}</p>
      <ul class="trips">${t.map(x => { const ps = placesOnTrip(x.id); return `<li><button data-t="${e(x.id)}"><span>${e(tripLabel(x))}</span><small>${C.readOnly ? '' : 'Edit'}</small></button>${ps.length ? `<p class="on">${ps.map(p => `<span class="${p.type}">${e(p.name)}</span>`).join('')}</p>` : ''}${thumbs(x)}</li>`; }).join('')}</ul>
      <div class="actions" style="justify-content:flex-start"><button class="btn small ghost" data-visit>Another visit</button>${t.some(x => x.lived) ? '' : '<button class="btn small ghost" data-lived>I lived here</button>'}</div>
      ${sec('region', 'Regions')}${sec('city', 'Cities')}${places.length ? '' : '<p class="sub" style="margin-top:14px">No regions or cities yet. Add places to a visit to scratch them.</p>'}${nextSec(focus)}`;
  }
  /* ---------- the journal: photos from a visit, and places still to go ---------- */
  function lightbox(tripId, i) {
    const t = C.get(tripId); if (!t?.photos?.length) return;
    const b = C.open(`${C.head(e(t.name), e(tripLabel(t)))}<figure class="lightbox"><img alt=""><figcaption></figcaption></figure>${t.photos.length > 1 ? '<div class="flipbar"><button data-s="-1" aria-label="Previous photo">‹</button><p></p><button data-s="1" aria-label="Next photo">›</button></div>' : ''}`);
    const show = () => { b.querySelector('img').src = C.photoUrl(t.photos[i]); const p = b.querySelector('.flipbar p'); if (p) p.innerHTML = `<span>${i + 1} of ${t.photos.length}</span>`; };
    b.querySelector('.flipbar')?.addEventListener('click', ev => { const s = ev.target.closest('[data-s]'); if (!s) return; i = (i + +s.dataset.s + t.photos.length) % t.photos.length; show(); });
    show();
  }
  async function addNext(preset = null) {
    const b = C.open(`${C.head('Somewhere to go', 'It goes on the map as an outline, unscratched, until you get there.')}
      <div class="field"><span>Country</span><div class="ta-wrap pl"><input class="search" id="nn" placeholder="Start typing a country" autocomplete="off" value="${preset ? e(byId.get(preset)?.properties.n) : ''}"${preset ? ` data-iso="${e(preset)}"` : ''}></div></div>
      <div class="field"><span>City or town <em class="opt">optional</em></span><div class="ta-wrap pl"><input class="search" id="nc" placeholder="Leave empty for the whole country" autocomplete="off"></div></div>
      <label class="field"><span>Why</span><input class="plain" id="nw" placeholder="The northern lights, a friend's wedding…"></label>
      <p class="status"></p><div class="actions"><button class="btn" data-save>Add to the list</button></div>`);
    const nn = b.querySelector('#nn'), nc = b.querySelector('#nc');
    let city = null;
    countryBox(nn, f => { city = null; nc.value = ''; if (f) nc.focus(); });
    C.typeahead(nc, {
      source: async q => { const f = countryOf(nn); if (!f) return []; const qq = fold(q); return ((await C.cities())[f.id] || []).map(c => [rank(c[0], qq), c]).filter(a => a[0] >= 0).sort((a, b) => a[0] - b[0]).slice(0, 7).map(a => a[1]); },
      row: c => `<span class="ta-kind">City</span><span><b>${e(c[0])}</b><small>${e(c[3] || '')}</small></span>`,
      empty: 'Not in the list of towns. Pick the country first, or check the spelling.',
      pick: c => { nc.value = c[0]; city = { name: c[0], lat: c[1], lon: c[2], region: c[3] }; b.querySelector('#nw').focus(); },
    });
    nc.addEventListener('input', () => { city = null; });
    enterSaves(b);
    if (!preset) nn.focus(); else nc.focus();
    b.querySelector('[data-save]').onclick = async () => {
      const f = countryOf(nn), st = b.querySelector('.status'), cn = nc.value.trim();
      if (!f) { st.textContent = 'Pick a country from the suggestions.'; nn.focus(); return; }
      let doc = { kind: 'next', country: f.id, type: 'country', name: f.properties.n, note: b.querySelector('#nw').value.trim() };
      if (cn) { const c = city || await findCity(f.id, cn); if (!c) { st.textContent = `${cn} is not in the list of towns for ${f.properties.n}. Check the spelling, or leave it empty.`; return; } doc = { ...doc, type: 'city', name: c.name, lat: c.lat, lon: c.lon, region: c.region }; }
      else { const [lon, lat] = d3.geoCentroid(f); doc = { ...doc, lat: +lat.toFixed(3), lon: +lon.toFixed(3) }; }
      await C.save(C.id('n'), doc); C.close(); C.toast('On the list', doc.name, C.sealSvg('globe', false));
    };
  }
  function nextDetail(id) {
    const n = C.get(id); if (!n) return;
    const b = C.open(`${C.head(e(n.name), n.type === 'city' ? e(byId.get(n.country)?.properties.n || '') : 'The whole country')}${n.note ? `<p>${e(n.note)}</p>` : ''}
      ${C.readOnly ? '' : `<div class="actions"><button class="btn danger left" data-del>Take it off the list</button><button class="btn" data-went>I went</button></div>`}`);
    b.querySelector('[data-del]')?.addEventListener('click', () => C.removeMany([id], 'Off the list', n.name));
    b.querySelector('[data-went]')?.addEventListener('click', () => { C.close(); setTimeout(() => addCountry(n.country, n.type === 'city' ? n : null), 50); });
  }

  /* ---------- logging ---------- */
  const findCountry = name => { const q = fold(name); if (!q) return null; const a = ALIAS[q]; return feats.find(x => fold(x.properties.n) === q) || (a && feats.find(x => x.properties.n === a)) || feats.find(x => fold(x.properties.n).startsWith(q)) || null; };
  /* A country box: suggestions as you type, Enter takes the top one. onPick gets the feature (or null when cleared). */
  function countryBox(input, onPick) {
    const v = visitsBy();
    C.typeahead(input, {
      source: q => { const f = fold(q), al = Object.entries(ALIAS).filter(([k]) => k.startsWith(f)).map(([, n]) => n);
        return feats.map(x => { let r = rank(x.properties.n, f); if (al.includes(x.properties.n)) r = r < 0 ? .5 : Math.min(r, .5); return [r, x]; }).filter(a => a[0] >= 0)
          .sort((a, b) => a[0] - b[0] || a[1].properties.n.localeCompare(b[1].properties.n)).slice(0, 7).map(a => a[1]); },
      row: f => { const n = (v.get(f.id) || []).length; return `<span class="ta-kind${n ? ' been' : ''}">${n ? '✓' : ''}</span><span><b>${e(f.properties.n)}</b><small>${e([f.properties.k, n ? `been ${C.plural(n, 'time')}` : ''].filter(Boolean).join(' · '))}</small></span>`; },
      empty: 'No country by that name.',
      pick: f => { input.value = f.properties.n; input.dataset.iso = f.id; onPick(f); },
    });
    input.addEventListener('input', () => { if (input.dataset.iso) { delete input.dataset.iso; onPick(null); } });
    input.addEventListener('change', () => { if (input.dataset.iso) return; const f = findCountry(input.value); if (f) { input.value = f.properties.n; input.dataset.iso = f.id; onPick(f); } });
  }
  const countryOf = input => byId.get(input?.dataset.iso) || findCountry(input?.value || '');
  /* Enter in a plain text box saves the dialog. */
  const enterSaves = b => b.querySelectorAll('input.plain').forEach(x => x.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); b.querySelector('[data-save]')?.click(); } }));
  /* The places picker: stage several regions and cities, then log them all against one visit. */
  function stager(root, iso) {
    const box = root.querySelector('#stage'); let regs = [], cities = []; const staged = [];
    box.innerHTML = `<div class="field"><span>Regions and cities on this visit</span>
      <ul class="staged" aria-live="polite"></ul>
      <div class="ta-wrap pl"><input class="search" id="sgi" autocomplete="off" aria-label="Add a region or city"></div>
      <p class="fine">Type a few letters and press Enter to add the top match. Keep typing to add more.</p>
      <label class="also" hidden><input id="pa" type="checkbox" checked> Also scratch the region each city is in</label></div>`;
    const input = box.querySelector('#sgi'), list = box.querySelector('.staged');
    const same = (a, b) => a.type === b.type && a.name.toLowerCase() === b.name.toLowerCase();
    const draw = () => { list.innerHTML = staged.map((s, i) => `<li class="${s.type}"><i>${s.type === 'city' ? 'City' : 'Region'}</i>${e(s.name)}<button type="button" data-x="${i}" aria-label="Remove ${e(s.name)}">×</button></li>`).join(''); list.hidden = !staged.length; box.querySelector('.also').hidden = !staged.some(s => s.type === 'city'); };
    const add = it => { if (!it) return; const s = { type: it.type, name: it.name, ...(it.geo ? { geo: it.geo } : {}) }; if (!staged.some(x => same(x, s))) staged.push(s); input.value = ''; draw(); input.focus(); };
    /* Regions and towns together, best matches first; places already logged here come first among equals. */
    const search = q => {
      const qq = fold(q); if (!qq || !iso) return [];
      const logged = new Set(placesIn(iso).map(p => `${p.type}|${p.name.toLowerCase()}`)), out = [];
      regs.forEach(r => { const s = rank(r, qq); if (s >= 0) out.push({ type: 'region', name: r, s }); });
      for (const c of cities) { const s = rank(c[0], qq); if (s >= 0) out.push({ type: 'city', name: c[0], sub: c[3], geo: { name: c[0], lat: c[1], lon: c[2], region: c[3] }, s }); if (out.length > 300) break; }
      out.forEach(o => { o.been = logged.has(`${o.type}|${o.name.toLowerCase()}`); o.s += (o.been ? -.3 : 0) + (o.type === 'region' ? -.1 : 0); });
      const res = out.filter(o => !staged.some(x => same(x, o))).sort((a, b) => a.s - b.s).slice(0, 7);
      if (!res.some(o => fold(o.name) === qq) && q.trim().length > 1) res.push({ type: 'city', name: q.trim(), custom: true });
      return res;
    };
    C.typeahead(input, {
      source: search,
      row: o => `<span class="ta-kind ${o.type}">${o.custom ? '+' : o.type === 'city' ? 'City' : 'Region'}</span><span><b>${o.custom ? `Add “${e(o.name)}” as a city` : e(o.name)}</b><small>${o.custom ? 'Not in the list. Claude will find it on the map' : e([o.type === 'city' ? o.sub : 'Region', o.been ? 'logged before' : ''].filter(Boolean).join(' · '))}</small></span>`,
      pick: add,
    });
    const load = async code => {
      iso = code; regs = code ? (await regionFeatures(code).catch(() => [])).map(f => f.properties.n).sort() : [];
      cities = code ? (await C.cities())[code] || [] : [];
      input.disabled = !code;
      input.placeholder = code ? `Type a region or city${regs[0] ? `, e.g. ${regs[Math.floor(regs.length / 2)]}` : ''}` : 'Pick the country first';
    };
    list.onclick = ev => { const x = ev.target.closest('[data-x]'); if (x) { staged.splice(+x.dataset.x, 1); draw(); input.focus(); } };
    draw(); load(iso);
    /* Saving with text still in the box adds its best match rather than stopping you. */
    const flush = () => { const q = input.value.trim(); if (q) add(search(q)[0]); };
    return { staged, load, draw, flush, focus: () => input.focus(), regs: () => regs };
  }
  /* Bind each staged place to the trip; cities are found on the map first (by Claude), and may scratch their region too. */
  async function logPlaces(root, iso, tripId, stg) {
    const st = root.querySelector('.status'), cname = byId.get(iso).properties.n, regs = stg.regs(), alsoRegion = root.querySelector('#pa')?.checked;
    const docs = new Map(placesIn(iso).map(p => [`${p.type}|${p.name.toLowerCase()}`, [p.id, { ...p, visits: [...p.visits] }]]));
    const touched = new Set(), failed = [];
    const bind = (type, name, extra = {}) => {
      const key = `${type}|${name.toLowerCase()}`;
      if (!docs.has(key)) docs.set(key, [C.id('p'), { kind: 'place', country: iso, type, name, visits: [], ...extra }]);
      const [, doc] = docs.get(key);
      if (!doc.visits.some(v => v.trip === tripId)) doc.visits.push({ trip: tripId });
      touched.add(key);
    };
    for (const s of stg.staged) {
      if (s.type === 'region') { bind('region', s.name); continue; }
      st.innerHTML = `<span class="spin"></span>Finding ${e(s.name)} on the map…`;
      const ex = docs.get(`city|${s.name.toLowerCase()}`)?.[1];
      let geo = ex ? { name: ex.name, lat: ex.lat, lon: ex.lon, region: ex.region } : s.geo || null;
      if (!geo) geo = await findCity(iso, s.name);
      if (!geo) { try { geo = await C.ask(`Where is the city or town "${s.name.replace(/"/g, "'")}" in ${cname}? Return {"name":"its usual English name","lat":number,"lon":number,"region":"the first-level administrative region it is in, in English"}. If there is no such place, return {"name":null}.`); } catch (err) { st.textContent = C.askError(err); return false; } }
      if (!geo?.name || !Number.isFinite(+geo.lat)) { failed.push(s); continue; }
      bind('city', geo.name, { lat: +geo.lat, lon: +geo.lon, region: geo.region || '' });
      const r = String(geo.region || '').toLowerCase();
      const rname = r && regs.find(x => x.toLowerCase() === r || r.includes(x.toLowerCase()) || x.toLowerCase().includes(r));
      if (alsoRegion && rname) bind('region', rname);
    }
    if (touched.size) await C.saveMany([...touched].map(k => docs.get(k)));
    if (failed.length) { stg.staged.splice(0, stg.staged.length, ...failed); root.querySelector('.staged').innerHTML = failed.map((s, i) => `<li><i>City</i>${e(s.name)}<button type="button" data-x="${i}">×</button></li>`).join(''); st.textContent = `Could not find ${failed.map(s => s.name).join(', ')} in ${cname}. Check the spelling, or remove ${failed.length > 1 ? 'them' : 'it'}.`; return false; }
    return true;
  }
  function addCountry(preset = null, fromNext = null, lived = false) {
    const b = C.open(`${C.head(preset ? `${e(byId.get(preset).properties.n)}` : 'Scratch a country', 'Roughly when, and the regions and cities you saw.')}
      <div class="kind" role="group" aria-label="Kind of stay"><button type="button" data-k="visit" aria-pressed="${!lived}">Visited</button><button type="button" data-k="lived" aria-pressed="${lived}">Lived there</button></div>
      ${preset ? '' : `<div class="field"><span>Country</span><div class="ta-wrap pl"><input class="search" id="cn" placeholder="Start typing a country" autocomplete="off"></div></div>`}
      <div id="whenvisit"${lived ? ' hidden' : ''}>${whenFields()}</div>
      <div id="whenlived"${lived ? '' : ' hidden'}>${stayFields()}</div>
      <div id="stage"></div>
      <label class="field"><span>Note <em class="opt">optional</em></span><input class="plain" id="cno" placeholder="Honeymoon, work trip…"></label>
      <p class="status"></p><div class="actions"><button class="btn" data-save>Scratch it</button></div>`);
    const stg = stager(b, preset), cn = b.querySelector('#cn');
    const setKind = k => { lived = k === 'lived'; b.querySelectorAll('.kind [data-k]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.k === k))); b.querySelector('#whenvisit').hidden = lived; b.querySelector('#whenlived').hidden = !lived; b.querySelector('[data-save]').textContent = lived ? 'Add home' : 'Scratch it'; };
    b.querySelector('.kind').onclick = ev => { const k = ev.target.closest('[data-k]'); if (k) setKind(k.dataset.k); };
    b.querySelector('#whenlived').querySelectorAll('select').forEach(x => { x.id = x.id.replace(/^w/, 'L'); });
    bindStay(b); setKind(lived ? 'lived' : 'visit');
    if (fromNext) { stg.staged.push({ type: 'city', name: fromNext.name, geo: { name: fromNext.name, lat: fromNext.lat, lon: fromNext.lon, region: fromNext.region } }); stg.draw(); }
    if (cn) { countryBox(cn, f => { stg.load(f?.id || null).then(() => { if (f) stg.focus(); }); }); cn.focus(); } else setTimeout(() => stg.focus(), 60);
    enterSaves(b);
    b.querySelector('[data-save]').onclick = async () => {
      const f = preset ? byId.get(preset) : countryOf(cn);
      const st = b.querySelector('.status');
      if (!f) { st.textContent = 'Pick a country from the suggestions.'; cn?.focus(); return; }
      stg.flush();
      b.querySelector('[data-save]').disabled = true;
      const first = !visitsBy().has(f.id), id = C.id('t');
      const when = lived ? { lived: true, date: readWhen(b, 'L'), until: readUntil(b) } : { date: readWhen(b) };
      await C.save(id, { kind: 'trip', country: f.id, name: f.properties.n, ...when, note: b.querySelector('#cno').value.trim() });
      if (stg.staged.length && !(await logPlaces(b, f.id, id, stg))) { b.querySelector('[data-save]').disabled = false; b.querySelector('[data-save]').onclick = async () => { stg.flush(); if (await logPlaces(b, f.id, id, stg)) C.close(); }; return; }
      const went = C.list('next').filter(n => n.country === f.id && (n.type === 'country' || stg.staged.some(s => s.type === 'city' && s.name.toLowerCase() === n.name.toLowerCase())));
      for (const n of went) await C.remove(n.id);
      C.close(); C.sfx('scratch'); C.toast(lived ? 'Home' : first ? 'A new country' : 'Scratched a little more', `${f.properties.n}${stg.staged.length ? ` · ${C.plural(stg.staged.length, 'place')}` : ''}`, C.sealSvg('globe', true));
    };
  }
  function editTrip(id) {
    const t = C.get(id); if (!t) return;
    const ps = placesOnTrip(id);
    const b = C.open(`${C.head(t.lived ? `Living in ${e(t.name)}` : `Visit to ${e(t.name)}`)}${t.lived ? stayFields(t.date, t.until) : whenFields(t.date)}<label class="field"><span>Note</span><input class="plain" id="cno" value="${e(t.note || '')}"></label>
      <div class="field"><span>Regions and cities on this visit</span>${ps.length ? `<ul class="staged">${ps.map(p => `<li><i>${p.type === 'city' ? 'City' : 'Region'}</i>${e(p.name)}<button type="button" data-un="${e(p.id)}" aria-label="Take ${e(p.name)} off this visit">×</button></li>`).join('')}</ul>` : '<p class="sub" style="margin:4px 0 0">None yet.</p>'}</div>
      <div class="field"><span>Photos</span><div class="phedit">${(t.photos || []).map((p, i) => `<span class="ph"><img src="${e(C.photoUrl(p))}" alt=""><button type="button" data-rmph="${i}" aria-label="Remove photo ${i + 1}">×</button></span>`).join('')}<label class="phadd"><input type="file" accept="image/*" multiple aria-label="Add photos"><span>+ Photos</span></label></div></div>
      <p class="status"></p>
      <div class="actions"><button class="btn danger left" data-del>${t.lived ? 'Remove' : 'Remove visit'}</button><button class="btn ghost" data-places>Add places</button><button class="btn" data-save>Save</button></div>`);
    let photos = [...(t.photos || [])]; enterSaves(b); bindStay(b);
    const dates = () => t.lived ? { date: readWhen(b), until: readUntil(b) } : { date: readWhen(b) };
    b.querySelector('.phedit').addEventListener('click', ev => { const r = ev.target.closest('[data-rmph]'); if (!r) return; photos.splice(+r.dataset.rmph, 1); r.closest('.ph').remove(); b.querySelectorAll('[data-rmph]').forEach((x, i) => { x.dataset.rmph = i; }); });
    b.querySelector('.phadd input').addEventListener('change', async ev => {
      const files = [...ev.target.files].slice(0, 12), st = b.querySelector('.status'); ev.target.value = '';
      for (const [n, f] of files.entries()) {
        st.innerHTML = `<span class="spin"></span>Storing photo ${n + 1} of ${files.length}…`;
        const ref = await C.storePhoto(f).catch(() => null); if (!ref) continue; photos.push(ref);
        b.querySelector('.phadd').insertAdjacentHTML('beforebegin', `<span class="ph"><img src="${e(C.photoUrl(ref))}" alt=""><button type="button" data-rmph="${photos.length - 1}" aria-label="Remove photo">×</button></span>`);
      }
      st.textContent = '';
    });
    const unbound = new Set();
    b.querySelector('.staged')?.addEventListener('click', ev => { const x = ev.target.closest('[data-un]'); if (!x) return; unbound.add(x.dataset.un); x.closest('li').remove(); });
    const unbind = () => C.list('place').filter(p => unbound.has(p.id)).map(p => { const vis = p.visits.filter(v => v.trip !== id); return vis.length ? C.save(p.id, { ...p, visits: vis }) : C.remove(p.id); });
    b.querySelector('[data-save]').onclick = async () => { await Promise.all(unbind()); await C.save(id, { ...t, ...dates(), note: b.querySelector('#cno').value.trim(), photos }); C.close(); };
    b.querySelector('[data-places]').onclick = async () => { await Promise.all(unbind()); await C.save(id, { ...t, ...dates(), note: b.querySelector('#cno').value.trim(), photos }); addPlace(id); };
    b.querySelector('[data-del]').onclick = () => {
      const on = placesOnTrip(id), keep = on.filter(p => p.visits.length > 1), gone = on.filter(p => p.visits.length <= 1);
      C.removeMany([id, ...gone.map(p => p.id)], 'Visit removed', `${t.name}, ${C.fmtMonth(t.date)}. The foil grows back a little.`, { also: keep.map(p => [p.id, { ...p, visits: p.visits.filter(v => v.trip !== id) }]) });
    };
  }
  /* Add places to one of this country's visits (or a new one), several at a time. */
  function addPlace(tripId = null) {
    /* The sample's visits are not yours: saving starts your own collection, so a sample visit can't hold your places. */
    const iso = focus, cname = byId.get(iso).properties.n, trips = C.mode === 'sample' ? [] : visitsBy().get(iso) || [];
    const pick = (C.mode !== 'sample' && tripId) || trips[0]?.id || 'new';
    const b = C.open(`${C.head(`Places in ${e(cname)}`, 'Pick the visit, then add every region and city you saw on it.')}
      <div class="field"><span>Which visit</span><div class="visits" role="radiogroup">${trips.map(t => `<label><input type="radio" name="vt" value="${e(t.id)}"${t.id === pick ? ' checked' : ''}><span>${e(tripLabel(t))}</span></label>`).join('')}
        <label><input type="radio" name="vt" value="new"${pick === 'new' ? ' checked' : ''}><span>A new visit</span></label></div></div>
      <div id="newvisit"${pick === 'new' ? '' : ' hidden'}>${whenFields()}<label class="field"><span>Note <em class="opt">optional</em></span><input class="plain" id="cno" placeholder="Honeymoon, work trip…"></label></div>
      <div id="stage"></div>
      <p class="status"></p><div class="actions"><button class="btn" data-save>Log them</button></div>`);
    const stg = stager(b, iso);
    setTimeout(() => stg.focus(), 60); enterSaves(b);
    b.querySelector('.visits').onchange = () => { b.querySelector('#newvisit').hidden = b.querySelector('[name=vt]:checked').value !== 'new'; };
    let made = null;
    b.querySelector('[data-save]').onclick = async () => {
      const st = b.querySelector('.status');
      stg.flush();
      if (!stg.staged.length) { st.textContent = 'Add at least one region or city.'; stg.focus(); return; }
      let id = b.querySelector('[name=vt]:checked').value;
      b.querySelector('[data-save]').disabled = true;
      if (id === 'new') { id = made ||= C.id('t'); await C.save(id, { kind: 'trip', country: iso, name: cname, date: readWhen(b), note: b.querySelector('#cno').value.trim() }); }
      const n = stg.staged.length;
      if (await logPlaces(b, iso, id, stg)) { C.close(); C.toast('Logged', `${C.plural(n, 'place')} on ${tripLabel(C.get(id))}`, C.sealSvg('map', true)); }
      else b.querySelector('[data-save]').disabled = false;
    };
  }
  function editPlace(id) {
    const p = C.get(id); if (!p) return;
    const trips = visitsBy().get(p.country) || [], bound = new Set(p.visits.map(v => v.trip).filter(Boolean)), free = trips.filter(t => !bound.has(t.id));
    const b = C.open(`${C.head(e(p.name), `${p.type === 'city' ? 'City' : 'Region'} · ${C.plural(p.visits.length, 'visit')}`)}<ul class="checks">${p.visits.map((v, i) => `<li class="have" style="display:flex;justify-content:space-between;align-items:center;gap:10px">${e(v.trip ? (C.get(v.trip) ? tripLabel(C.get(v.trip)) : 'A removed visit') : C.fmtMonth(v.date) || 'Date unknown')}<button class="btn small ghost" data-rm="${i}">Remove</button></li>`).join('')}</ul>
      ${free.length ? `<div class="ta-form" style="margin-top:14px"><label class="sel" style="flex:1"><span>Also on</span><select id="pv">${free.map(t => `<option value="${e(t.id)}">${e(tripLabel(t))}</option>`).join('')}</select></label><button class="btn ghost" data-more>Add to visit</button></div>` : ''}
      <div class="actions"><button class="btn danger left" data-del>Remove ${p.type}</button></div>`);
    b.querySelector('[data-more]')?.addEventListener('click', async () => { await C.save(id, { ...p, visits: [...p.visits, { trip: b.querySelector('#pv').value }] }); C.close(); });
    b.querySelectorAll('[data-rm]').forEach(x => x.onclick = async () => { const vis = p.visits.filter((_, i) => i !== +x.dataset.rm); if (vis.length) await C.save(id, { ...p, visits: vis }); else await C.remove(id); C.close(); });
    b.querySelector('[data-del]').onclick = () => C.removeMany([id], `${p.name} removed`, 'It came off every visit.');
  }

  /* ---------- the globe unrolls ---------- */
  function morph(fromRot) {
    morphing = true;
    const ortho = d3.geoOrthographicRaw, ne = d3.geoNaturalEarth1Raw;
    let t = 0;
    const raw = (l, p) => { const a = ortho(l, p), b = ne(l, p); return [a[0] * (1 - t) + b[0] * t, a[1] * (1 - t) + b[1] * t]; };
    const m = d3.geoProjection(raw), s0 = Math.min(W, H) * .44, s1 = proj.scale(), t0 = [W / 2, H / 2], t1 = proj.translate();
    const p = d3.geoPath(m);
    const land = topojson.merge(window.__topo, window.__topo.objects.c.geometries);
    svg.attr('viewBox', `0 0 ${W} ${H}`).html(`<path class="sp" fill="#10201d" stroke="#3d5048"/><path class="gr" fill="none" stroke="#c9b58a" stroke-opacity=".14"/><path class="ld" fill="#b9945a" stroke="#6d5330" stroke-width=".5"/>`);
    const sp = svg.select('.sp'), gr = svg.select('.gr'), ld = svg.select('.ld'), grat = d3.geoGraticule10();
    const paint = (tt, rot) => { t = tt; m.scale(s0 * (1 - tt) + s1 * tt).translate([t0[0] * (1 - tt) + t1[0] * tt, t0[1] * (1 - tt) + t1[1] * tt]).rotate(rot).clipAngle(tt < .97 ? 90 + 88 * tt : null); m.precision(.5); sp.attr('d', p({ type: 'Sphere' })); gr.attr('d', p(grat)); ld.attr('d', p(land)); };
    const dur1 = 700, dur2 = 1100, start = performance.now(), r0 = fromRot ?? -10;
    const tick = now => {
      const el = now - start;
      if (el < dur1) { const q = d3.easeCubicInOut(el / dur1); paint(0, [r0 * (1 - q), -18 * (1 - q)]); requestAnimationFrame(tick); }
      else if (el < dur1 + dur2) { paint(d3.easeCubicInOut((el - dur1) / dur2), [0, 0]); requestAnimationFrame(tick); }
      else { morphing = false; build(); ledger(); head(); }
    };
    requestAnimationFrame(tick);
  }

  async function show(prev) {
    head();
    if (!window.d3 || !window.topojson) { $('#ledger').innerHTML ||= '<p class="sub"><span class="spin"></span>Unrolling the map…</p>'; await C.mapLibs().catch(() => {}); }
    if (window.d3) svg ||= d3.select('#map');
    if (!window.d3 || !window.topojson) { $('#ledger').innerHTML = '<p class="sub">The map library did not load. Check the connection and reopen the atlas.</p>'; return; }
    const topo = await C.topo().catch(() => null);
    if (!topo) { $('#ledger').innerHTML = '<p class="sub">The map could not be loaded.</p>'; return; }
    window.__topo = topo;
    if (!feats.length) { feats = topojson.feature(topo, topo.objects.c).features.filter(f => f.properties.n !== 'Antarctica'); byId = new Map(feats.map(f => [f.id, f])); }
    size(); fitProj();
    if ((prev === 'home' || !ready) && !matchMedia('(prefers-reduced-motion: reduce)').matches) { ledger(); head(); morph(C.globeRot?.()); }
    else { build(); ledger(); head(); }
  }
  function render() { if (!ready || morphing || C.view !== 'atlas') return; const t = d3.zoomTransform(svg.node()); build(); svg.call(zoom.transform, t); ledger(); head(); }
  const ro = new ResizeObserver(() => { if (C.view !== 'atlas' || !ready || morphing) return; const w = wrap.clientWidth, h = wrap.clientHeight; if (Math.abs(w - W) < 2 && Math.abs(h - H) < 2) return; size(); fitProj(); build(); if (focus) enter(focus); });
  ro.observe(wrap);
  $('#ledger').addEventListener('click', ev => {
    const c = ev.target.closest('[data-c]'); if (c) return enter(c.dataset.c);
    const ph = ev.target.closest('[data-ph]'); if (ph) { const [tid, i] = ph.dataset.ph.split(':'); return lightbox(tid, +i); }
    const nx = ev.target.closest('[data-n]'); if (nx) return nextDetail(nx.dataset.n);
    const t = ev.target.closest('[data-t]'); if (t) return C.readOnly ? null : editTrip(t.dataset.t);
    const p = ev.target.closest('[data-p]'); if (p) return editPlace(p.dataset.p);
    if (ev.target.closest('[data-visit]')) addCountry(focus);
    if (ev.target.closest('[data-lived]')) addCountry(focus, null, true);
  });
  $('#at-add').onclick = () => focus ? addPlace() : addCountry();
  $('#at-world').onclick = world;
  $('#at-time').onclick = () => { mode = mode === 'time' ? 'ledger' : 'time'; ledger(); head(); };
  $('#at-next').onclick = () => addNext(focus);
  C.logVisit = () => addCountry(focus);
  $('#zin').onclick = () => svg?.transition().duration(300).call(zoom.scaleBy, 1.7);
  $('#zout').onclick = () => svg?.transition().duration(300).call(zoom.scaleBy, 1 / 1.7);
  const open = id => { const p = C.get(id); const go = () => { if (p?.kind === 'place') { enter(p.country); editPlace(id); } else enter(id); }; if (ready) go(); else setTimeout(go, 2400); };
  C.mod.atlas = { render, show, open, hide: () => { tip.hidden = true; } };
})();
