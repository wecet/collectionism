/* Milestones: experience from every entry, a rank for the collector, and wax seals pressed as milestones fall. */
(() => {
  const { e, $ } = C;
  const LEVELS = [[0, 'Curious Lodger'], [100, 'Apprentice Collector'], [250, 'Keeper of Trifles'], [500, 'Cabinet Archivist'], [900, 'Curator of the Study'], [1400, 'Fellow of the Society'], [2000, 'Antiquarian'], [2800, 'Master of the House'], [3800, 'Grand Curator'], [5000, 'Legend of the Library']];
  const facts = () => {
    const w = C.list('whiskey'), v = C.list('vinyl'), t = C.list('trip'), p = C.list('place'), k = C.list('kit'), sets = C.list('set'), b = C.list('book');
    const byC = new Map(); t.forEach(x => byC.set(x.country, (byC.get(x.country) || 0) + 1));
    const conts = new Set(t.map(x => C.continentOf?.(x.country)).filter(Boolean));
    return {
      w: w.length, jw: w.filter(x => C.brandOf(x) === 'jw').length, jd: w.filter(x => C.brandOf(x) === 'jd').length, minis: w.filter(x => C.ml(x) <= 100).length, cans: w.filter(x => /can|cocktail/i.test(x.format || '')).length,
      sets: sets.filter(s => C.setProgress(s).complete).length, v: v.length, decades: new Set(v.filter(x => x.year).map(x => Math.floor(x.year / 10))).size,
      countries: byC.size, trips: t.length, maxVisits: Math.max(0, ...byC.values()), conts: conts.size, regions: p.filter(x => x.type === 'region').length, cities: p.filter(x => x.type === 'city').length,
      cleanCountries: [...byC.values()].filter(n => n >= 4).length, k: k.length, named: k.filter(x => x.player).length, teams: new Set(k.map(x => x.team)).size,
      b: b.length, bRead: b.filter(x => (x.status || 'read') === 'read').length, authors: new Set(b.map(x => x.author)).size, bGenres: new Set(b.map(x => x.genre).filter(Boolean)).size,
      classics: b.filter(x => x.year && x.year < 1900).length, firsts: b.filter(x => x.edYear && x.year && x.edYear === x.year).length,
      kitDecades: new Set(k.map(x => { const m = String(x.season || '').match(/(\d{4})|(\d{2})\/\d{2}/); if (!m) return null; const y = m[1] ? +m[1] : (+m[2] > 50 ? 1900 : 2000) + +m[2]; return Math.floor(y / 10); }).filter(Boolean)).size,
    };
  };
  const M = [
    ['first-dram', 'bottle', 'First dram', 'Add a first bottle', f => [f.w, 1]],
    ['dozen', 'bottle', 'A dozen on the shelves', '12 bottles', f => [f.w, 12]],
    ['both-houses', 'key', 'Both houses', 'Own Johnnie Walker and Jack Daniel\'s', f => [Math.min(1, f.jw) + Math.min(1, f.jd), 2]],
    ['tiny-measures', 'bottle', 'Tiny measures', '5 miniatures of 10cl or less', f => [f.minis, 5]],
    ['set-complete', 'crown', 'Set complete', 'Finish a whole set', f => [f.sets, 1]],
    ['three-sets', 'crown', 'Three full sets', 'Complete 3 sets', f => [f.sets, 3]],
    ['fifty-bottles', 'bottle', 'The long cabinet', '50 bottles', f => [f.w, 50]],
    ['first-needle', 'record', 'First needle drop', 'Add a first record', f => [f.v, 1]],
    ['crate-digger', 'record', 'Crate digger', '25 records', f => [f.v, 25]],
    ['decades', 'record', 'Through the decades', 'Records from 5 decades', f => [f.decades, 5]],
    ['hundred-records', 'record', 'The hundred', '100 records', f => [f.v, 100]],
    ['first-book', 'book', 'Ex libris', 'Shelve a first book', f => [f.b, 1]],
    ['bookworm', 'book', 'Bookworm', 'Read 12 books', f => [f.bRead, 12]],
    ['many-voices', 'book', 'Many voices', 'Books by 20 different authors', f => [f.authors, 20]],
    ['well-read', 'book', 'Well read', 'Books in 6 genres', f => [f.bGenres, 6]],
    ['old-masters', 'book', 'Old masters', '5 books first published before 1900', f => [f.classics, 5]],
    ['first-edition', 'book', 'First printing', 'Own a book in the year of its first edition', f => [f.firsts, 1]],
    ['full-shelf', 'book', 'A full bookcase', '100 books', f => [f.b, 100]],
    ['first-stamp', 'globe', 'First stamp', 'Scratch a first country', f => [f.countries, 1]],
    ['ten-flags', 'globe', 'Ten flags', '10 countries', f => [f.countries, 10]],
    ['continents', 'map', 'Five continents', 'Visit 5 of the 6 inhabited continents', f => [f.conts, 5]],
    ['well-worn', 'map', 'A well-worn path', 'Visit one country 4 times and scratch it clean', f => [f.maxVisits, 4]],
    ['off-road', 'map', 'Off the main road', 'Log 10 regions', f => [f.regions, 10]],
    ['city-hopper', 'map', 'City hopper', 'Log 25 cities', f => [f.cities, 25]],
    ['thirty', 'globe', 'Thirty countries', '30 countries', f => [f.countries, 30]],
    ['first-kit', 'shirt', 'First kit hung', 'Hang a first shirt', f => [f.k, 1]],
    ['name-on-back', 'shirt', 'Name on the back', '5 shirts with a name printed', f => [f.named, 5]],
    ['starting-eleven', 'shirt', 'Starting eleven', '11 shirts', f => [f.k, 11]],
    ['eras', 'shirt', 'Across the eras', 'Shirts from 3 different decades', f => [f.kitDecades, 3]],
    ['full-house', 'star', 'Full house', 'Something in every room', f => [[f.w, f.v, f.b, f.countries, f.k].filter(Boolean).length, 5]],
  ];
  C.xp = () => {
    const f = facts();
    return f.w * 10 + f.sets * 50 + f.v * 8 + f.countries * 30 + (f.trips - f.countries) * 10 + f.regions * 12 + f.cities * 6 + f.k * 15 + f.named * 5 + f.b * 8 + f.bRead * 4;
  };
  C.rank = xp => { let i = 0; LEVELS.forEach(([min], j) => { if (xp >= min) i = j; }); const next = LEVELS[i + 1]; return { i, title: LEVELS[i][1], min: LEVELS[i][0], next: next?.[0], nextTitle: next?.[1] }; };
  const unlocked = () => { const f = facts(); return M.filter(m => { const [h, n] = m[4](f); return h >= n; }).map(m => m[0]); };
  C.roman = n => [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']].reduce((o, [v, r]) => { while (n >= v) { o += r; n -= v; } return o; }, '');
  C.renderLevel = () => {
    const xp = C.xp(), r = C.rank(xp), pct = r.next ? Math.round((xp - r.min) / (r.next - r.min) * 100) : 100;
    $('#level').innerHTML = `<b class="t">${e(r.title)}</b><span class="k">Rank ${C.roman(r.i + 1)} · ${xp.toLocaleString()} xp</span><span class="bar"><i style="width:${pct}%"></i></span>`;
    $('#pseal').textContent = C.roman(r.i + 1);
    $('#pnext').textContent = r.next ? `${(r.next - xp).toLocaleString()} xp to ${r.nextTitle}` : 'The highest rank';
  };
  C.afterLoad = () => {
    if (C.mode === 'sample') return;
    const seen = C.meta().seen;
    if (!Array.isArray(seen)) C.setMetaQuiet({ seen: unlocked() });
  };
  C.afterChange = () => {
    if (C.mode === 'sample') return;
    const seen = new Set(C.meta().seen || []), now = unlocked(), fresh = now.filter(id => !seen.has(id));
    if (!fresh.length) return;
    const before = C.rank(C.xp());
    fresh.forEach((id, i) => { const m = M.find(x => x[0] === id); setTimeout(() => C.toast(`Milestone · ${m[2]}`, m[3], C.sealSvg(m[1], true)), 400 + i * 700); });
    C.setMetaQuiet({ seen: now });
    void before;
  };
  function render() {
    const f = facts(), xp = C.xp(), r = C.rank(xp), done = new Set(unlocked());
    const pct = r.next ? Math.round((xp - r.min) / (r.next - r.min) * 100) : 100;
    $('#mi-sub').textContent = `${done.size} of ${M.length} seals pressed`;
    const next = M.filter(m => !done.has(m[0])).map(m => { const [h, n] = m[4](f); return { m, h, n, p: h / n }; }).sort((a, b) => b.p - a.p).slice(0, 3);
    const seal = (m, on, h, n) => `<div class="seal${on ? '' : ' locked'}">${C.sealSvg(m[1], on)}<div><b>${e(m[2])}</b><span>${e(m[3])}</span>${on ? '' : `<div class="bar"><i style="width:${Math.min(100, Math.round(h / n * 100))}%"></i></div><span>${Math.min(h, n)} of ${n}</span>`}</div></div>`;
    const group = (title, icons) => { const ms = M.filter(m => icons.includes(m[1])); return `<section><div class="mshead"><h2>${title}</h2><span class="sub">${ms.filter(m => done.has(m[0])).length} of ${ms.length}</span></div><div class="seals">${ms.map(m => { const [h, n] = m[4](f); return seal(m, done.has(m[0]), h, n); }).join('')}</div></section>`; };
    const sets = C.list('set').map(s => ({ s, p: C.setProgress(s) })).filter(x => x.p.total);
    $('#ms').innerHTML = `<div class="lvcard"><svg class="medal" viewBox="-60 -60 120 120" aria-hidden="true"><circle r="56" fill="#2a1d10" stroke="#c49a52" stroke-width="3"/><circle r="56" fill="none" stroke="#e8cb8a" stroke-width="8" stroke-dasharray="${(pct / 100 * 351.9).toFixed(1)} 400" transform="rotate(-90)"/><circle r="44" fill="#7a2528"/><text y="14" text-anchor="middle" font-family="Cormorant Garamond,serif" font-weight="700" font-size="44" fill="#e8cb8a">${r.i + 1}</text></svg>
      <div><h2>${e(r.title)}</h2><p>${xp.toLocaleString()} experience${r.next ? ` · ${(r.next - xp).toLocaleString()} more to become ${e(r.nextTitle)}` : ''}</p><div class="bar"><i style="width:${pct}%"></i></div>
      <p style="font-size:15px">Bottles 10 xp · full sets 50 · records 8 · books 8, +4 once read · new countries 30, return visits 10 · regions 12 · cities 6 · kits 15, +5 with a name on the back.</p></div></div>
      ${next.length ? `<section><div class="mshead"><h2>Closest to hand</h2></div><div class="seals">${next.map(x => seal(x.m, false, x.h, x.n)).join('')}</div></section>` : ''}
      ${sets.length ? `<section><div class="mshead"><h2>Sets</h2><span class="sub">${sets.filter(x => x.p.complete).length} of ${sets.length} complete</span></div><div class="seals">${sets.map(({ s, p }) => `<div class="seal${p.complete ? '' : ' locked'}">${C.sealSvg('crown', p.complete)}<div><b>${e(s.name)}</b><div class="bar"><i style="width:${Math.round(p.have / p.total * 100)}%"></i></div><span>${p.have} of ${p.total}</span></div></div>`).join('')}</div></section>` : ''}
      ${group('The cabinet', ['bottle', 'key', 'crown'])}${group('The rack', ['record'])}${group('The library', ['book'])}${group('The atlas', ['globe', 'map'])}${group('The wardrobe', ['shirt'])}${group('The house', ['star'])}`;
  }
  C.mod.milestones = { render, show: render };
})();
