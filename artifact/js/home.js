/* The living room: a lamplit study built from photographic textures, with the real bottles, sleeves and shirts
   from the collection in it. No labels: each piece of furniture is the way into its room. */
(() => {
  const { e, $ } = C;
  const host = $('#scene');
  let svg, globe = null, timer = null, stale = true, counts = {};
  const PIECES = [
    { go: 'whiskey', num: 'I', name: 'Whisky cabinet', short: 'Cabinet', cx: 285, cy: 470 },
    { go: 'vinyl', num: 'II', name: 'Record rack', short: 'Records', cx: 800, cy: 720 },
    { go: 'books', num: 'III', name: 'The library', short: 'Library', cx: 800, cy: 380 },
    { go: 'atlas', num: 'IV', name: 'The atlas', short: 'Globe', cx: 1470, cy: 580 },
    { go: 'wardrobe', num: 'V', name: 'The wardrobe', short: 'Wardrobe', cx: 1185, cy: 470 },
  ];
  const T = 'img/room/';

  /* A raised panel: textured face with a bevel (light top-left, shadow bottom-right). */
  const panel = (x, y, w, h, fill = 'url(#walV)', d = 7) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>
    <path d="M${x} ${y + h}V${y}H${x + w}" fill="none" stroke="#d9a46a" stroke-opacity=".22" stroke-width="2"/>
    <path d="M${x} ${y + h}H${x + w}V${y}" fill="none" stroke="#000" stroke-opacity=".7" stroke-width="2"/>
    <rect x="${x + d}" y="${y + d}" width="${w - 2 * d}" height="${h - 2 * d}" fill="${fill}"/>
    <rect x="${x + d}" y="${y + d}" width="${w - 2 * d}" height="${h - 2 * d}" fill="url(#bevelShade)"/>
    <path d="M${x + d} ${y + h - d}V${y + d}H${x + w - d}" fill="none" stroke="#000" stroke-opacity=".55" stroke-width="2"/>
    <path d="M${x + d} ${y + h - d}H${x + w - d}V${y + d}" fill="none" stroke="#e0aa70" stroke-opacity=".2" stroke-width="1.5"/>`;
  const brassKnob = (x, y, r = 5) => `<circle cx="${x}" cy="${y + 1.5}" r="${r}" fill="#000" opacity=".5" filter="url(#soft2)"/><circle cx="${x}" cy="${y}" r="${r}" fill="url(#brassBall)"/>`;
  const brassBar = (x, y, h) => `<rect x="${x - 3}" y="${y}" width="6" height="${h}" rx="3" fill="url(#brassV)"/><rect x="${x - 1}" y="${y + 3}" width="1.4" height="${h - 6}" rx=".7" fill="#fff3c8" opacity=".55"/>`;

  function featuredBottles() {
    const shelves = C.list('shelf').sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    const ids = [...shelves.flatMap(s => s.items || [])];
    const all = C.list('whiskey');
    all.sort((a, b) => String(b.added).localeCompare(String(a.added))).forEach(w => { if (!ids.includes(w.id)) ids.push(w.id); });
    return ids.map(C.get).filter(w => w && w.kind === 'whiskey');
  }
  /* One shelf of bottles, each standing on the glass with a soft contact shadow and a faint reflection. */
  function shelfRow(items, y, x0, x1, extra = '') {
    if (!items.length) return extra;
    const room = x1 - x0, step = Math.min(78, room / (items.length + (extra ? 1.2 : 0)));
    return items.map((w, i) => {
      const cx = x0 + step * i + step / 2;
      const ph = w.usePhoto !== false && C.photoUrl(w.photo);
      const { H } = C.bottleSize(w, 124);
      const shadow = `<ellipse cx="${cx.toFixed(1)}" cy="${y - 1}" rx="${Math.max(9, H * .16).toFixed(1)}" ry="3" fill="#000" opacity=".75" filter="url(#soft2)"/>`;
      if (ph) return `${shadow}<image href="${e(ph)}" x="${(cx - H * .3).toFixed(1)}" y="${(y - H).toFixed(1)}" width="${(H * .6).toFixed(1)}" height="${H}" preserveAspectRatio="xMidYMax meet"/>`;
      const art = C.bottleArt(w);
      if (art) {
        const W = H * .4;
        return `${shadow}${C.spriteSvg(art, cx - W / 2, y - H, W, H)}<g opacity=".16" transform="translate(0 ${2 * y}) scale(1 -1)">${C.spriteSvg(art, cx - W / 2, y - H, W, H)}</g>`;
      }
      const inner = C.bottle(w, 124);
      const m = inner.match(/width="(\d+)" height="(\d+)"/);
      const hh = m ? +m[2] : 100, ww = m ? +m[1] : 40;
      return shadow + inner.replace('<svg ', `<svg x="${(cx - ww / 2).toFixed(1)}" y="${(y - hh).toFixed(1)}" `);
    }).join('') + extra;
  }
  const coverIn = (v, n) => {
    const p = C.photoUrl(v.cover);
    if (p) return `<image href="${e(p)}" width="${n}" height="${n}" preserveAspectRatio="xMidYMid slice"/>`;
    const ref = C.coverArt(v);
    if (ref && C.spriteOk(ref)) return C.spriteSvg(ref, 0, 0, n, n, 'xMidYMid');
    return C.cover(v).replace('<svg ', `<svg width="${n}" height="${n}" `);
  };

  /* ---------- the coffee table: sleeves lying on the glass in true perspective ----------
     The glass top is a 120 x 60 cm plane; a homography maps it onto the trapezoid on screen, so every sleeve,
     its thickness and its shadow are projected rather than skewed. */
  const TOP = [[630, 664], [970, 664], [1028, 728], [572, 728]];
  function homography([[x0, y0], [x1, y1], [x2, y2], [x3, y3]]) {
    const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
    const den = dx1 * dy2 - dx2 * dy1, g = (dx3 * dy2 - dx2 * dy3) / den, h = (dx1 * dy3 - dx3 * dy1) / den;
    const a = x1 - x0 + g * x1, b = x3 - x0 + h * x3, d = y1 - y0 + g * y1, ee = y3 - y0 + h * y3;
    return (u, v) => { const w = g * u + h * v + 1; return [(a * u + b * v + x0) / w, (d * u + ee * v + y0) / w]; };
  }
  const HM = homography(TOP);
  const P = (X, Y, h = 0) => { const [x, y] = HM(X / 120, Y / 60), [x2] = HM((X + 1) / 120, Y / 60); return [x, y - h * Math.abs(x2 - x) * .92]; };
  const poly = pts => `M${pts.map(p => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('L')}Z`;
  const SL = 15.75;
  const quad = (cx, cy, rot, h, s = SL) => { const c = Math.cos(rot * Math.PI / 180), n = Math.sin(rot * Math.PI / 180); return [[-s, -s], [s, -s], [s, s], [-s, s]].map(([a, b]) => P(cx + a * c - b * n, cy + a * n + b * c, h)); };
  const ring = (cx, cy, r, h, from = 0, to = 360, k = 48) => Array.from({ length: k + 1 }, (_, i) => { const t = (from + (to - from) * i / k) * Math.PI / 180; return P(cx + r * Math.cos(t), cy + r * Math.sin(t), h); });
  const arc = pts => `M${pts.map(p => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('L')}`;
  let clipN = 0;
  function sleeve(v, cx, cy, rot, h) {
    const bot = quad(cx, cy, rot, h), top = quad(cx, cy, rot, h + .5), [tl, tr, , bl] = top, id = `slv${++clipN}`, n = 100;
    const m = [(tr[0] - tl[0]) / n, (tr[1] - tl[1]) / n, (bl[0] - tl[0]) / n, (bl[1] - tl[1]) / n, tl[0], tl[1]].map(x => x.toFixed(4)).join(' ');
    return `<path d="${poly(quad(cx + .8, cy + 1.6, rot, 0, SL + .6))}" fill="#000" opacity="${h ? .35 : .6}" filter="url(#soft2)"/>
      <path d="${poly(bot)}" fill="#171310"/><path d="${arc([bot[3], bot[2], top[2], top[3]])}Z" fill="#d9cfbf" opacity=".22"/>
      <clipPath id="${id}"><path d="${poly(top)}"/></clipPath><path d="${poly(top)}" fill="#26211b"/>
      <g clip-path="url(#${id})"><g transform="matrix(${m})">${coverIn(v, n)}</g><path d="${poly(top)}" fill="url(#sleeveSheen)"/></g>
      <path d="${poly(top)}" fill="none" stroke="#000" stroke-opacity=".45" stroke-width=".8"/><path d="${arc([top[3], top[2]])}" stroke="#f1e6d2" stroke-opacity=".3" stroke-width=".8"/>`;
  }
  function disc(v, cx, cy, h) {
    const lab = C.safeColor((v.colors || [])[2], '') || ['#c8553d', '#e9c46a', '#2a3d5a', '#efe1c0', '#7a2e48'][C.hash(v.id || v.title) % 5];
    const g = [14.2, 12.6, 11.1, 9.6, 8].map(r => `<path d="${poly(ring(cx, cy, r, h))}" fill="none" stroke="#262626" stroke-width=".5"/>`).join('');
    const sheen = [[200, 250], [20, 70]].map(([a, b]) => [13.4, 10.4].map(r => `<path d="${arc(ring(cx, cy, r, h, a, b, 12))}" fill="none" stroke="#b9b2a6" stroke-opacity=".22" stroke-width="2.2" stroke-linecap="round"/>`).join('')).join('');
    return `<path d="${poly(ring(cx + .6, cy + 1.4, 15.2, 0))}" fill="#000" opacity=".4" filter="url(#soft2)"/>
      <path d="${poly(ring(cx, cy, 15, h))}" fill="#0b0b0b"/>${g}${sheen}
      <path d="${poly(ring(cx, cy, 5, h))}" fill="${lab}"/><path d="${poly(ring(cx, cy, 5, h))}" fill="url(#sleeveSheen)"/><path d="${poly(ring(cx, cy, .45, h, 0, 360, 12))}" fill="#000"/>`;
  }
  function tableRecords(records) {
    if (!records.length) return '';
    const [top, ...rest] = records, under = rest.slice(0, 4).reverse();
    const r = C.rand(C.hash(records.map(x => x.id).join()));
    let out = '';
    const SX = 70, SY = 29;
    out += `<path d="${poly(quad(SX + 1, SY + 2, -5, 0, SL + 3))}" fill="#000" opacity=".45" filter="url(#soft8)"/>`;
    under.forEach((v, i) => { out += sleeve(v, SX + (r() - .5) * 9, SY + (r() - .3) * 7, -5 + (r() < .5 ? -1 : 1) * (5 + r() * 12), i * .5); });
    const h = under.length * .5, rot = -7, c = Math.cos(rot * Math.PI / 180), n = Math.sin(rot * Math.PI / 180), slide = 13;
    out += disc(top, SX + slide * c, SY + slide * n, h + .25);
    out += sleeve(top, SX, SY, rot, h);
    return out;
  }

  /* The books on the go, lying in a small stack on the glass, ribbon out of the top one. */
  function readingStack() {
    const books = C.list('book').filter(b => b.status === 'reading').slice(0, 3);
    if (!books.length) return '';
    let out = '', h = 0;
    books.forEach((bk, i) => {
      const rot = 92 + (C.hash(bk.id) % 13) - 6, cx = 103 + (i % 2 ? .8 : -.6), cy = 40 + i * .4, t = 2.2 + (C.hash(bk.title) % 10) / 10;
      const c = Math.cos(rot * Math.PI / 180), n = Math.sin(rot * Math.PI / 180), pts = hh => [[-10, -6.6], [10, -6.6], [10, 6.6], [-10, 6.6]].map(([a, b]) => P(cx + a * c - b * n, cy + a * n + b * c, hh));
      const bot = pts(h), top = pts(h + t), col = C.spineColor(bk);
      if (!i) out += `<path d="${poly(pts(0).map(([x, y]) => [x + 2, y + 3]))}" fill="#000" opacity=".5" filter="url(#soft2)"/>`;
      /* the page edges that face the room, then the board */
      [[0, 1], [1, 2], [2, 3], [3, 0]].forEach(([a, b]) => { if (bot[a][1] + bot[b][1] > top[a][1] + top[b][1] - 99) out += `<path d="${poly([bot[a], bot[b], top[b], top[a]])}" fill="${(a + b) % 2 ? '#e8dcc0' : col}" opacity="${(a + b) % 2 ? .9 : 1}"/>`; });
      out += `<path d="${poly(top)}" fill="${col}"/><path d="${poly(top)}" fill="url(#sleeveSheen)"/><path d="${poly(top)}" fill="none" stroke="#000" stroke-opacity=".4" stroke-width=".6"/>`;
      h += t;
      if (i === books.length - 1) { const [x, y] = P(cx, cy - 7, h); out += `<path d="M${x.toFixed(1)} ${y.toFixed(1)}l1.4 11 1.6-1.4 1.6 1.4-1.2-11z" fill="#9e2a2b"/>`; }
    });
    return `<g class="readstack"><title>On the go: ${e(books.map(b => b.title).join(', '))}</title>${out}</g>`;
  }
  /* A turntable on the coffee table, beside the records. When a record is on, it spins and the arm is in the groove. */
  function turntable() {
    const [tx, ty] = P(27, 33);
    const v = C.get(C.meta().nowPlaying), lab = v ? C.safeColor(v.colors?.[1] || v.colors?.[0], '#a8383a') : '';
    return `<g class="tt${v ? ' on' : ''}" transform="translate(${tx.toFixed(1)} ${(ty + 2).toFixed(1)}) scale(.64)" tabindex="0" role="button" aria-label="${v ? `Turntable, playing ${e(v.title)} by ${e(v.artist)}` : 'Turntable, nothing on'}">
      <ellipse cx="0" cy="2" rx="86" ry="6" fill="#000" opacity=".7" filter="url(#soft2)"/>
      <path d="M-70 -30H70L80 -12H-80Z" fill="url(#walH)"/><path d="M-70 -30H70L80 -12H-80Z" fill="#000" opacity=".25"/><path d="M-70 -30H70" stroke="#e0aa70" stroke-opacity=".45"/>
      <rect x="-80" y="-12" width="160" height="12" fill="url(#walV)"/><rect x="-80" y="-12" width="160" height="1" fill="#e0aa70" opacity=".35"/>
      <circle cx="58" cy="-6" r="2.2" fill="url(#brassBall)"/><circle cx="66" cy="-6" r="2.2" fill="url(#brassBall)"/>
      <g transform="translate(-12 -21) scale(1 .2)">
        <circle r="44" fill="#1b1b1b"/><circle r="44" fill="none" stroke="url(#brassH)" stroke-width="3"/>
        ${v ? `<g class="platter"><circle r="41" fill="#0c0c0c"/>${[36, 31, 26, 21].map(r => `<circle r="${r}" fill="none" stroke="#2a2a2a" stroke-width="1"/>`).join('')}<circle r="12" fill="${lab}"/><rect x="-1" y="-41" width="2" height="16" fill="#cfc6b6" opacity=".35"/><rect x="3" y="-10" width="5" height="4" fill="#fff" opacity=".5"/></g>` : '<circle r="40" fill="#2b2622"/><circle r="2.5" fill="#bbb"/>'}
      </g>
      <circle cx="46" cy="-24" r="4" fill="url(#brassBall)"/>
      <path class="arm" d="${v ? 'M46 -24L16 -20l-4 1' : 'M46 -24L52 -14l2 4'}" stroke="#d8d2c6" stroke-width="1.8" fill="none" stroke-linecap="round"/>
      ${v ? '<ellipse class="glow" cx="-12" cy="-21" rx="54" ry="16" fill="url(#warm)"/>' : ''}
    </g>`;
  }
  /* The window above the globe follows the clock: night, dawn, day or dusk. Postcards from the latest
     countries are tucked into its frame; in December the panes frost and snow falls past. */
  const tod = () => { if (C.forceTod) return C.forceTod; const h = new Date().getHours(); return h < 6 || h >= 21 ? 'night' : h < 9 ? 'dawn' : h < 17 ? 'day' : 'dusk'; };
  function windowPane(time, december) {
    const SKY = { night: ['#071226', '#13234a', '#1e2f5c'], dawn: ['#3b5a84', '#c99a7a', '#f2cf98'], day: ['#6f9ec4', '#a9c8de', '#dbe8ee'], dusk: ['#2b2e5a', '#a05a5a', '#e8a35c'] }[time];
    const stars = time === 'night' ? Array.from({ length: 22 }, (_, i) => { const r = C.rand(i + 3); return `<circle cx="${1404 + r() * 132}" cy="${154 + r() * 150}" r="${(.5 + r() * .9).toFixed(2)}" fill="#fff" opacity="${(.4 + r() * .6).toFixed(2)}" class="twinkle" style="animation-delay:-${(r() * 4).toFixed(1)}s"/>`; }).join('') + '<circle cx="1508" cy="196" r="13" fill="#f4ecd2"/><circle cx="1514" cy="191" r="12" fill="url(#skyG)"/>' : '';
    const sun = time === 'day' ? '<circle cx="1440" cy="200" r="60" fill="#fff7d6" opacity=".35"/>' : time === 'dawn' || time === 'dusk' ? '<circle cx="1470" cy="350" r="34" fill="#ffd9a0" opacity=".75"/><circle cx="1470" cy="350" r="70" fill="#ffd9a0" opacity=".22"/>' : '';
    const hills = `<path d="M1402 336q30-22 60-6t76-10V392H1402Z" fill="${time === 'night' ? '#0a1416' : time === 'day' ? '#5d7a5e' : '#3a3a40'}" opacity=".85"/><path d="M1402 360q40-16 80-2t56-6V392H1402Z" fill="${time === 'night' ? '#060c0d' : time === 'day' ? '#46624a' : '#2a2a30'}"/>`;
    const snow = december ? `<g class="snow">${Array.from({ length: 30 }, (_, i) => { const r = C.rand(i + 40); return `<circle cx="${1404 + r() * 132}" cy="${150 + r() * 240}" r="${(.8 + r() * 1.4).toFixed(1)}" fill="#fff" opacity=".8" style="animation-delay:-${(r() * 8).toFixed(1)}s;animation-duration:${(6 + r() * 5).toFixed(1)}s"/>`; }).join('')}</g><path d="M1402 392q34-10 68-4t68-4V392Z" fill="#eef3f6" opacity=".85"/>` : '';
    const cards = [...new Map(C.list('trip').sort((a, b) => String(b.date).localeCompare(String(a.date))).map(t => [t.country, t])).values()].slice(0, 5);
    const PC = ['#c98b7d', '#8fa58a', '#d1b06b', '#7f98a8', '#a48ba6'];
    const postcards = cards.map((t, i) => { const [x, y, r] = [[1388, 372, -14], [1526, 378, 11], [1394, 168, -8], [1522, 160, 9], [1400, 300, 6]][i]; const c = PC[C.hash(t.country) % PC.length];
      return `<g transform="translate(${x} ${y}) rotate(${r})" class="pc"><rect x="-17" y="-12" width="34" height="24" fill="#000" opacity=".4" transform="translate(1.5 2)"/><rect x="-17" y="-12" width="34" height="24" fill="#efe4cc"/><rect x="-15" y="-10" width="20" height="20" fill="${c}"/><path d="M-15 4q5-6 10-2t10-3V10H-15Z" fill="#000" opacity=".25"/><rect x="8" y="-9" width="7" height="8" fill="none" stroke="#9e2a2b" stroke-width=".8"/><text x="-5" y="3" text-anchor="middle" font-family="Jost,sans-serif" font-size="6" font-weight="500" fill="#fff" letter-spacing=".5">${e(t.country)}</text><title>${e(t.name)}, ${e(C.fmtMonth?.(t.date) || t.date)}</title></g>`; }).join('');
    return `<g class="window" data-tod="${time}">
      <rect x="1388" y="136" width="164" height="270" fill="#000" opacity=".6" filter="url(#soft8)" transform="translate(5 8)"/>
      <rect x="1388" y="136" width="164" height="270" fill="url(#walV)"/><rect x="1388" y="136" width="164" height="270" fill="url(#bevelShade)"/>
      <clipPath id="paneClip"><rect x="1402" y="150" width="136" height="242"/></clipPath>
      <g clip-path="url(#paneClip)"><rect x="1402" y="150" width="136" height="242" fill="url(#skyG)"/>${sun}${stars}${hills}${snow}</g>
      <rect x="1402" y="150" width="136" height="242" fill="url(#pane)" opacity=".5"/>
      <path d="M1470 150V392M1402 271H1538" stroke="url(#walV)" stroke-width="7"/><path d="M1402 150h136v242h-136z" fill="none" stroke="#000" stroke-opacity=".55" stroke-width="3"/>
      <rect x="1380" y="404" width="180" height="10" fill="url(#walH)"/><rect x="1380" y="404" width="180" height="1.4" fill="#e0aa70" opacity=".5"/>
      ${december ? '<path d="M1402 150h136v18q-10-8-22 0t-22 0-24 0-22 0-22 0-24 0Z" fill="#fff" opacity=".22"/>' : ''}
      ${postcards}
      <defs><linearGradient id="skyG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${SKY[0]}"/><stop offset=".6" stop-color="${SKY[1]}"/><stop offset="1" stop-color="${SKY[2]}"/></linearGradient></defs>
    </g>`;
  }
  /* A holly wreath on the wardrobe in December; a match ticket from the newest kit tucked into its door. */
  const wreath = () => `<g class="wreath" transform="translate(1185 318)"><circle r="34" fill="none" stroke="#173a24" stroke-width="15"/>${Array.from({ length: 22 }, (_, i) => { const a = i / 22 * Math.PI * 2; return `<ellipse cx="${(Math.cos(a) * 34).toFixed(1)}" cy="${(Math.sin(a) * 34).toFixed(1)}" rx="7" ry="3.4" fill="${i % 2 ? '#2a5a34' : '#1f4a2b'}" transform="rotate(${(a * 57.3 + 40).toFixed(0)} ${(Math.cos(a) * 34).toFixed(1)} ${(Math.sin(a) * 34).toFixed(1)})"/>`; }).join('')}${[[-20, -24], [24, -18], [-30, 10], [28, 16], [6, 33]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3" fill="#b3202a"/><circle cx="${x - 1}" cy="${y - 1}" r="1" fill="#fff" opacity=".5"/>`).join('')}<path d="M-12 30l12-6 12 6-6 14-6-8-6 8z" fill="#8e1b22"/><circle cy="27" r="4" fill="#a8232b"/></g>`;
  const ticket = k => !k ? '' : `<g class="ticket" transform="translate(1302 476) rotate(-9)"><rect x="0" y="0" width="52" height="24" fill="#000" opacity=".4" transform="translate(1.5 2)"/><rect width="52" height="24" fill="#ece1c4"/><path d="M38 2v20" stroke="#8a7a62" stroke-dasharray="2 2"/><text x="4" y="9" font-family="Jost,sans-serif" font-size="5" letter-spacing=".8" fill="#8e1b22">ADMIT ONE</text><text x="4" y="18" font-family="Cormorant Garamond,serif" font-style="italic" font-size="7.5" fill="#2c2014">${e(String(k.team || '').slice(0, 14))}</text><title>A ticket from ${e(k.team || '')}</title></g>`;

  /* ---------- the bookcase: the owner's books stand spine-out, with a few ornaments where the shelves run out ---------- */
  const spineW = bk => Math.max(6, Math.min(17, 4 + (bk.pages || 180 + C.hash(bk.title) % 320) / 38));
  function bookcase() {
    const surname = a => String(a || '').split(',')[0].trim().split(/\s+/).pop() || '';
    const books = C.list('book').sort((a, b) => surname(a.author).localeCompare(surname(b.author)) || (a.year || 0) - (b.year || 0));
    const rows = [252, 372, 492, 612], X0 = 648, X1 = 952;
    /* A small library is spread over every shelf rather than piled on the top one. */
    const per = Math.ceil(books.length / rows.length);
    let i = 0, out = '';
    rows.forEach((y, ri) => {
      let x = X0; const stop = Math.min(books.length, i + Math.max(per, 0));
      while (i < stop) {
        const bk = books[i], w = spineW(bk); if (x + w > X1) break;
        const hh = C.hash(`${bk.author}|${bk.title}`), paper = /paper|pocket/i.test(bk.format || ''), ht = paper ? 72 + hh % 12 : 82 + hh % 20;
        const col = C.spineColor(bk), ink = C.luminance(col) > .55 ? '#2a1d0c' : '#e8cf8e';
        const fs = Math.min(6.5, w * .52), chars = Math.floor((ht - 20) / (fs * .46));
        const t = String(bk.title || ''), label = t.length > chars ? `${t.slice(0, Math.max(1, chars - 1))}…` : t;
        out += `<g><rect x="${x.toFixed(1)}" y="${y - ht}" width="${w.toFixed(1)}" height="${ht}" fill="${col}"/><rect x="${x.toFixed(1)}" y="${y - ht}" width="${w.toFixed(1)}" height="${ht}" fill="url(#spineShade)"/>
          ${paper ? '' : `<rect x="${x.toFixed(1)}" y="${y - ht + 5}" width="${w.toFixed(1)}" height="1" fill="${ink}" opacity=".6"/><rect x="${x.toFixed(1)}" y="${y - 8}" width="${w.toFixed(1)}" height="1" fill="${ink}" opacity=".6"/>`}
          ${w >= 9 ? `<text transform="translate(${(x + w / 2 + fs * .34).toFixed(1)} ${y - ht + 11}) rotate(90)" font-family="Cormorant Garamond,serif" font-style="italic" font-size="${fs.toFixed(1)}" fill="${ink}" opacity=".9">${e(label)}</text>` : ''}
          ${bk.status === 'reading' ? `<path d="M${(x + w * .3).toFixed(1)} ${y - ht}v-9l1.6 1.6 1.6-1.6v9z" fill="#9e2a2b"/>` : ''}</g>`;
        x += w + .7; i++;
      }
      const left = X1 - x;
      if (x > X0 && left > 8) out += `<path d="M${(x + 1).toFixed(1)} ${y}v-34h3v31h12v3z" fill="url(#brassV)"/>`;
      if (left > 64) out += ornament(ri + (x > X0 ? 0 : 1), X1 - 6, y);
    });
    return out;
  }
  /* Small things on the shelves: a stack of old books with a brass ball, a candle, a leaning frame. */
  function ornament(k, right, y) {
    const kind = k % 3;
    if (kind === 0) return `<g transform="translate(${right - 62} ${y})">${[['#5b1e1c', 60, 10], ['#1f3326', 54, 9], ['#4a3820', 56, 8]].map(([c, w, h], i, a) => { const yy = -a.slice(0, i + 1).reduce((s, b) => s + b[2], 0); return `<rect x="${i * 2}" y="${yy}" width="${w}" height="${h}" fill="${c}"/><rect x="${i * 2}" y="${yy}" width="${w}" height="${h}" fill="url(#leather)" opacity=".4"/><rect x="${i * 2}" y="${yy + 1.5}" width="${w}" height=".8" fill="#c9a25a" opacity=".6"/>`; }).join('')}<circle cx="30" cy="-35" r="8" fill="url(#brassBall)"/></g>`;
    if (kind === 1) return `<g transform="translate(${right - 30} ${y})"><path d="M-12 0h24l-4-4h-16z" fill="url(#brassV)"/><rect x="-2" y="-30" width="4" height="26" fill="url(#brassV)"/><path d="M-8 -30h16l-3-3h-10z" fill="url(#brassV)"/><rect x="-3.5" y="-52" width="7" height="20" fill="#efe4c8"/><ellipse cx="0" cy="-58" rx="3" ry="6" fill="url(#flame)"/><ellipse cx="0" cy="-56" rx="30" ry="30" fill="url(#warm)"/></g>`;
    return `<g transform="translate(${right - 50} ${y}) rotate(-6)"><rect x="0" y="-58" width="44" height="58" fill="url(#gilt)"/><rect x="5" y="-53" width="34" height="48" fill="#1b1410"/><image href="${T}painting.webp" x="7" y="-51" width="30" height="44" preserveAspectRatio="xMidYMid slice" filter="url(#oil)" opacity=".85"/></g>`;
  }

  /* Fit the furniture (content box CB) into the part of the window beside the side panel; the room's
     wall and floor are drawn far past it, so whatever is left over is still room. Narrow screens show
     the room larger and let it be dragged sideways. */
  const CB = { x: 40, y: 112, w: 1540, h: 790 };
  function fit() {
    if (!svg) return;
    const W = host.clientWidth, H = host.clientHeight; if (!W || !H) return;
    /* Every piece of furniture is always in view: on a phone the whole room is shown, framed between the
       caption and the list of rooms, and nothing needs dragging sideways. */
    const narrow = W <= 860, side = narrow ? 0 : $('#side').getBoundingClientRect().width;
    const list = narrow ? $("#pieces").getBoundingClientRect().height : 0;
    const padX = narrow ? 6 : 48, padT = narrow ? 76 : 112, padB = narrow ? list + 8 : 24;
    const aw = W - side - 2 * padX, ah = H - padT - padB;
    const s = Math.min(aw / CB.w, ah / CB.h);
    const ox = side + padX + (aw - CB.w * s) / 2, oy = padT + (ah - CB.h * s) * (narrow ? .5 : .3);
    svg.setAttribute('viewBox', `${(CB.x - ox / s).toFixed(2)} ${(CB.y - oy / s).toFixed(2)} ${(W / s).toFixed(2)} ${(H / s).toFixed(2)}`);
  }
  addEventListener('resize', () => { if (C.view === 'home') fit(); });

  /* The caption in the corner: the collection at a glance, or the piece under the pointer. */
  function caption(go) {
    const p = PIECES.find(x => x.go === go);
    $('#roomcap').innerHTML = p ? `<span class="num">${p.num}</span><b>${e(p.name)}</b><p class="sub">${e(counts[p.go])}</p>`
      : `<b class="hello">Living <em>room</em></b><p class="idle">${PIECES.map(x => `<span style="white-space:nowrap">${e(counts[x.go])}</span>`).join(' &nbsp;·&nbsp; ')}</p>`;
  }
  host.addEventListener('pointerover', ev => { const h = ev.target.closest('.hot'); caption(h ? h.dataset.go : null); });
  host.addEventListener('pointerleave', () => caption(null));
  host.addEventListener('focusin', ev => { const h = ev.target.closest('.hot'); if (h) caption(h.dataset.go); });
  host.addEventListener('focusout', () => caption(null));

  function draw() {
    stale = false;
    const bottles = featuredBottles().slice(0, 12);
    const records = C.list('vinyl').sort((a, b) => String(b.added).localeCompare(String(a.added)));
    const kits = C.list('kit').sort((a, b) => String(b.added).localeCompare(String(a.added)));
    const countries = new Set(C.list('trip').map(t => t.country)).size;
    const r1 = bottles.slice(0, 3), r2 = bottles.slice(3, 7), r3 = bottles.slice(7, 12);
    const k0 = kits[0], time = tod(), month = new Date().getMonth();
    const wear = Math.min(1, (C.list('whiskey').length + records.length + C.list('book').length + kits.length + C.list('trip').length) / 160);
    const kitPeek = k0 ? `<g clip-path="url(#doorGap)"><g transform="translate(1095 250) scale(.62)">${C.shirt(k0, 'front').replace('<svg ', '<svg width="300" height="300" ')}</g><rect x="1150" y="230" width="80" height="300" fill="#000" opacity=".45"/></g>` : '';

    host.innerHTML = `<svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid meet" role="img" aria-label="A lamplit study with a whisky cabinet, a bookcase, a coffee table with records, a wardrobe and a floor globe">
      <defs>
        <pattern id="wall" patternUnits="userSpaceOnUse" width="420" height="420"><image href="${T}wall.webp" width="420" height="420"/></pattern>
        <pattern id="walH" patternUnits="userSpaceOnUse" width="300" height="300"><image href="${T}walnut.webp" width="300" height="300"/></pattern>
        <pattern id="walV" patternUnits="userSpaceOnUse" width="300" height="300" patternTransform="rotate(90)"><image href="${T}walnut.webp" width="300" height="300"/></pattern>
        <pattern id="floor" patternUnits="userSpaceOnUse" width="260" height="260" patternTransform="scale(1 .55)"><image href="${T}parquet.webp" width="260" height="260"/></pattern>
        <pattern id="velvet" patternUnits="userSpaceOnUse" width="240" height="240"><image href="${T}velvet.webp" width="240" height="240"/></pattern>
        <pattern id="leather" patternUnits="userSpaceOnUse" width="220" height="220"><image href="${T}leather.webp" width="220" height="220"/></pattern>
        <linearGradient id="bevelShade" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".07"/><stop offset=".5" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".35"/></linearGradient>
        <linearGradient id="brassV" x1="0" x2="1"><stop offset="0" stop-color="#6e4b1e"/><stop offset=".45" stop-color="#e6c37e"/><stop offset=".6" stop-color="#b88d47"/><stop offset="1" stop-color="#5a3c14"/></linearGradient>
        <linearGradient id="brassH" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f2d590"/><stop offset=".5" stop-color="#b88d47"/><stop offset="1" stop-color="#5a3c14"/></linearGradient>
        <radialGradient id="brassBall" cx=".35" cy=".3" r=".75"><stop offset="0" stop-color="#fff2c4"/><stop offset=".35" stop-color="#d4aa5e"/><stop offset="1" stop-color="#4e3410"/></radialGradient>
        <linearGradient id="gilt" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f3d896"/><stop offset=".3" stop-color="#a9803c"/><stop offset=".55" stop-color="#e9c97f"/><stop offset=".8" stop-color="#7c5a22"/><stop offset="1" stop-color="#c9a25a"/></linearGradient>
        <linearGradient id="wallTop" gradientUnits="userSpaceOnUse" x1="0" y1="-420" x2="0" y2="600"><stop offset="0" stop-color="#000" stop-opacity=".9"/><stop offset=".41" stop-color="#000" stop-opacity=".66"/><stop offset=".62" stop-color="#000" stop-opacity=".1"/><stop offset="1" stop-color="#000" stop-opacity=".35"/></linearGradient>
        <linearGradient id="floorShade" gradientUnits="userSpaceOnUse" x1="0" y1="770" x2="0" y2="1150"><stop offset="0" stop-color="#000" stop-opacity=".55"/><stop offset=".09" stop-color="#000" stop-opacity=".15"/><stop offset=".34" stop-color="#000" stop-opacity=".6"/><stop offset="1" stop-color="#000" stop-opacity=".88"/></linearGradient>
        <linearGradient id="rugShade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".55"/><stop offset=".25" stop-color="#000" stop-opacity=".15"/><stop offset="1" stop-color="#000" stop-opacity=".6"/></linearGradient>
        <radialGradient id="vignette" cx=".5" cy=".45" r=".78"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset=".55" stop-color="#000" stop-opacity=".18"/><stop offset="1" stop-color="#000" stop-opacity=".82"/></radialGradient>
        <radialGradient id="warm" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffcf87" stop-opacity=".42"/><stop offset=".4" stop-color="#ffb35c" stop-opacity=".14"/><stop offset="1" stop-color="#ffb35c" stop-opacity="0"/></radialGradient>
        <radialGradient id="flame" cx=".5" cy=".6" r=".5"><stop offset="0" stop-color="#fff6d8"/><stop offset=".5" stop-color="#ffc766"/><stop offset="1" stop-color="#ff9a2e" stop-opacity="0"/></radialGradient>
        <linearGradient id="cabLight" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffcc80" stop-opacity=".55"/><stop offset=".18" stop-color="#d08a3e" stop-opacity=".18"/><stop offset="1" stop-color="#000" stop-opacity=".2"/></linearGradient>
        <linearGradient id="glassShelf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#dff3ee" stop-opacity=".55"/><stop offset=".4" stop-color="#9fc9c0" stop-opacity=".25"/><stop offset="1" stop-color="#1b3a33" stop-opacity=".6"/></linearGradient>
        <linearGradient id="pane" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".09"/><stop offset=".28" stop-color="#fff" stop-opacity=".015"/><stop offset=".3" stop-color="#fff" stop-opacity=".07"/><stop offset=".36" stop-color="#fff" stop-opacity=".01"/><stop offset="1" stop-color="#fff" stop-opacity=".05"/></linearGradient>
        <linearGradient id="tableGlass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#cfe6e1" stop-opacity=".26"/><stop offset=".5" stop-color="#cfe6e1" stop-opacity=".08"/><stop offset="1" stop-color="#cfe6e1" stop-opacity=".2"/></linearGradient>
        <radialGradient id="sphereShade" cx=".36" cy=".3" r=".78"><stop offset="0" stop-color="#fff8e0" stop-opacity=".22"/><stop offset=".45" stop-color="#000" stop-opacity="0"/><stop offset=".85" stop-color="#000" stop-opacity=".35"/><stop offset="1" stop-color="#000" stop-opacity=".7"/></radialGradient>
        <radialGradient id="halo" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffd890" stop-opacity=".2"/><stop offset=".7" stop-color="#ffd890" stop-opacity=".05"/><stop offset="1" stop-color="#ffd890" stop-opacity="0"/></radialGradient>
        <linearGradient id="spineShade" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity=".55"/><stop offset=".22" stop-color="#fff" stop-opacity=".14"/><stop offset=".45" stop-color="#fff" stop-opacity=".02"/><stop offset=".8" stop-color="#000" stop-opacity=".18"/><stop offset="1" stop-color="#000" stop-opacity=".6"/></linearGradient>
        <linearGradient id="sleeveSheen" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".14"/><stop offset=".35" stop-color="#fff" stop-opacity=".02"/><stop offset=".7" stop-color="#000" stop-opacity=".08"/><stop offset="1" stop-color="#000" stop-opacity=".3"/></linearGradient>
        <linearGradient id="caseLight" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffcc80" stop-opacity=".4"/><stop offset=".3" stop-color="#d08a3e" stop-opacity=".1"/><stop offset="1" stop-color="#000" stop-opacity=".35"/></linearGradient>
        <filter id="soft2" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2"/></filter>
        <filter id="soft8" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="8"/></filter>
        <filter id="oil"><feColorMatrix type="matrix" values=".9 .08 0 0 .02  .05 .85 .05 0 .01  0 .1 .7 0 0  0 0 0 1 0"/></filter>
        <clipPath id="globeclip"><circle cx="1470" cy="520" r="78"/></clipPath>
        <clipPath id="doorGap"><path d="M1183 262L1196 258V470L1183 474Z"/></clipPath>
      </defs>

      <!-- room: drawn far past the frame so it fills any window -->
      <rect x="-4000" y="-3000" width="9600" height="3780" fill="url(#wall)"/>
      <rect x="-4000" y="-3000" width="9600" height="3600" fill="url(#wallTop)"/>
      <rect x="-4000" y="-3000" width="9600" height="3078" fill="#0a0f0c" opacity=".5"/>
      <rect x="-4000" y="78" width="9600" height="22" fill="url(#walH)"/><rect x="-4000" y="78" width="9600" height="22" fill="url(#bevelShade)"/><rect x="-4000" y="98" width="9600" height="3" fill="#000" opacity=".6"/><rect x="-4000" y="78" width="9600" height="1.5" fill="#e0aa70" opacity=".3"/>
      <rect x="-4000" y="584" width="9600" height="190" fill="url(#walH)"/>
      ${Array.from({ length: 56 }, (_, i) => panel(22 + (i - 24) * 178, 606, 152, 146, 'url(#walH)', 8)).join('')}
      <rect x="-4000" y="578" width="9600" height="14" fill="url(#walH)"/><rect x="-4000" y="578" width="9600" height="2" fill="#e0aa70" opacity=".35"/><rect x="-4000" y="590" width="9600" height="3" fill="#000" opacity=".55"/>
      <rect x="-4000" y="770" width="9600" height="2400" fill="url(#floor)"/>
      <rect x="-4000" y="764" width="9600" height="10" fill="url(#walH)"/><rect x="-4000" y="772" width="9600" height="4" fill="#000" opacity=".7"/>
      <rect x="-4000" y="770" width="9600" height="2400" fill="url(#floorShade)"/>

      <!-- painting under a picture light, on the wall past the globe -->
      <g transform="translate(990 0)">      <rect x="672" y="140" width="256" height="318" fill="#000" opacity=".6" filter="url(#soft8)" transform="translate(6 10)"/>
      <rect x="672" y="140" width="256" height="318" fill="url(#gilt)"/>
      <rect x="684" y="152" width="232" height="294" fill="#2a1d0c"/>
      <rect x="690" y="158" width="220" height="282" fill="url(#gilt)" opacity=".7"/>
      <image href="${T}painting.webp" x="694" y="162" width="212" height="274" preserveAspectRatio="xMidYMid slice" filter="url(#oil)"/>
      <rect x="694" y="162" width="212" height="274" fill="url(#pane)" opacity=".6"/>
      <path d="M694 162h212v274h-212z" fill="none" stroke="#000" stroke-opacity=".5" stroke-width="3"/>
      <ellipse cx="800" cy="200" rx="150" ry="80" fill="url(#warm)"/>
      <rect x="740" y="120" width="120" height="12" rx="6" fill="url(#brassH)"/><path d="M800 120v-14" stroke="url(#brassV)" stroke-width="5"/>

      </g>

      ${windowPane(time, month === 11)}
      <!-- sconces -->
      ${[560].map(x => `<ellipse cx="${x}" cy="300" rx="150" ry="190" fill="url(#warm)"/>
        <path d="M${x - 10} 330h20l-4 26h-12z" fill="url(#brassV)"/><rect x="${x - 5}" y="292" width="10" height="38" rx="2" fill="#efe4c8"/><rect x="${x - 5}" y="292" width="10" height="38" rx="2" fill="url(#bevelShade)"/>
        <ellipse cx="${x}" cy="282" rx="9" ry="16" fill="url(#flame)"/><ellipse cx="${x}" cy="285" rx="34" ry="34" fill="url(#warm)"/>
        <path d="M${x} 356q0 20 -22 26" stroke="url(#brassV)" stroke-width="5" fill="none"/><circle cx="${x - 24}" cy="384" r="8" fill="url(#brassBall)"/>`).join('')}

      <!-- bookcase -->
      <g class="hot" data-go="books" tabindex="0" role="button" aria-label="Bookcase, ${e(C.plural(C.list('book').length, 'book'))}">
        <ellipse class="halo" cx="800" cy="420" rx="260" ry="360" fill="url(#halo)"/>
        <ellipse cx="800" cy="776" rx="210" ry="12" fill="#000" opacity=".8" filter="url(#soft8)"/>
        <rect x="620" y="130" width="360" height="644" fill="#000" opacity=".55" filter="url(#soft8)" transform="translate(6 8)"/>
        <path d="M608 112H992L984 132H616Z" fill="url(#walH)"/><path d="M608 112H992" stroke="#e0aa70" stroke-opacity=".45"/>
        <rect x="620" y="132" width="360" height="12" fill="url(#walH)"/><rect x="620" y="142" width="360" height="3" fill="#000" opacity=".6"/>
        <rect x="640" y="144" width="320" height="478" fill="url(#leather)"/><rect x="640" y="144" width="320" height="478" fill="#0b0603" opacity=".62"/>
        <rect x="640" y="144" width="320" height="478" fill="url(#caseLight)"/>
        ${[252, 372, 492].map(y => `<rect x="640" y="${y - 96}" width="320" height="96" fill="url(#caseLight)" opacity=".5"/>`).join('')}
        ${bookcase()}
        ${[252, 372, 492, 612].map(y => `<rect x="640" y="${y}" width="320" height="10" fill="url(#walH)"/><rect x="640" y="${y}" width="320" height="1.2" fill="#e0aa70" opacity=".5"/><rect x="640" y="${y + 10}" width="320" height="8" fill="#000" opacity=".4" filter="url(#soft2)"/>`).join('')}
        <rect x="620" y="144" width="20" height="630" fill="url(#walV)"/><rect x="620" y="144" width="20" height="630" fill="url(#bevelShade)"/>
        <rect x="960" y="144" width="20" height="630" fill="url(#walV)"/><rect x="960" y="144" width="20" height="630" fill="url(#bevelShade)"/>
        ${panel(640, 622, 160, 146, 'url(#walV)')}${panel(800, 622, 160, 146, 'url(#walV)')}
        <rect x="616" y="766" width="368" height="10" fill="url(#walH)"/><rect x="616" y="774" width="368" height="3" fill="#000" opacity=".6"/>
        <ellipse cx="800" cy="178" rx="190" ry="70" fill="url(#warm)"/>
        <rect x="730" y="146" width="140" height="9" rx="4.5" fill="url(#brassH)"/><path d="M760 146v-10M840 146v-10" stroke="url(#brassV)" stroke-width="3"/>
      </g>

      <!-- velvet rug in perspective -->
      <path d="M470 798H1130L1250 894H350Z" fill="#000" opacity=".5" filter="url(#soft8)"/>
      <path d="M476 794H1124L1238 890H362Z" fill="url(#velvet)"/>
      <path d="M500 802H1100L1196 882H404Z" fill="none" stroke="#c9a25a" stroke-opacity=".55" stroke-width="2"/>
      <path d="M518 810H1082L1166 874H434Z" fill="none" stroke="#c9a25a" stroke-opacity=".3" stroke-width="1"/>
      <path d="M476 794H1124L1238 890H362Z" fill="url(#rugShade)" opacity=".6"/>
      ${wear > .05 ? `<g opacity="${wear.toFixed(2)}" style="mix-blend-mode:screen"><ellipse cx="800" cy="842" rx="210" ry="26" fill="#c79a86" opacity=".16" filter="url(#soft8)"/><ellipse cx="700" cy="826" rx="70" ry="10" fill="#d6b3a0" opacity=".12" filter="url(#soft8)"/><ellipse cx="930" cy="860" rx="90" ry="12" fill="#d6b3a0" opacity=".1" filter="url(#soft8)"/></g>` : ''}

      <!-- whisky cabinet -->
      <g class="hot" data-go="whiskey" tabindex="0" role="button" aria-label="Whisky cabinet, ${e(C.plural(C.list('whiskey').length, 'bottle'))}">
        <ellipse class="halo" cx="285" cy="470" rx="290" ry="380" fill="url(#halo)"/>
        <ellipse cx="285" cy="806" rx="230" ry="16" fill="#000" opacity=".8" filter="url(#soft8)"/>
        <rect x="58" y="132" width="454" height="18" fill="url(#walH)"/><rect x="58" y="132" width="454" height="18" fill="url(#bevelShade)"/><rect x="58" y="132" width="454" height="1.5" fill="#e0aa70" opacity=".4"/>
        <rect x="66" y="150" width="438" height="24" fill="url(#walH)"/><rect x="66" y="172" width="438" height="3" fill="#000" opacity=".6"/>
        <rect x="74" y="174" width="422" height="618" fill="url(#walV)"/><rect x="74" y="174" width="422" height="618" fill="url(#bevelShade)"/>
        <rect x="96" y="188" width="378" height="456" fill="url(#leather)"/>
        <rect x="96" y="188" width="378" height="456" fill="#0b0603" opacity=".55"/>
        <rect x="96" y="188" width="378" height="456" fill="url(#cabLight)"/>
        ${[336, 490].map(y => `<rect x="96" y="${y}" width="378" height="7" fill="url(#glassShelf)"/><rect x="96" y="${y}" width="378" height="1.2" fill="#f4fffb" opacity=".7"/><rect x="96" y="${y + 7}" width="378" height="14" fill="#000" opacity=".28" filter="url(#soft2)"/>`).join('')}
        <rect x="96" y="638" width="378" height="8" fill="url(#walH)"/><rect x="96" y="638" width="378" height="1.2" fill="#e0aa70" opacity=".45"/>
        ${shelfRow(r1, 337, 112, 352, `<g transform="translate(366 ${337 - 112})">${C.decanter(112)}</g><ellipse cx="400" cy="336" rx="26" ry="3" fill="#000" opacity=".6" filter="url(#soft2)"/>`)}
        ${shelfRow(r2, 491, 112, 460)}
        ${r3.length ? shelfRow(r3, 639, 112, 460) : `<g transform="translate(128 584)">${[['#5b1e1c', 18, 54], ['#1f3326', 14, 48], ['#4a3820', 16, 52], ['#1c2834', 12, 44]].map(([c, w, h], i, a) => { const x = a.slice(0, i).reduce((s, b) => s + b[1] + 2, 0); return `<rect x="${x}" y="${54 - h}" width="${w}" height="${h}" fill="${c}"/><rect x="${x}" y="${54 - h}" width="${w}" height="${h}" fill="url(#leather)" opacity=".35"/><rect x="${x}" y="${54 - h + 8}" width="${w}" height="2" fill="#c9a25a" opacity=".7"/><rect x="${x}" y="${54 - h + 13}" width="${w}" height="1" fill="#c9a25a" opacity=".5"/>`; }).join('')}</g>`}
        <rect x="96" y="188" width="378" height="456" fill="url(#pane)"/>
        <path d="M96 188h378v456h-378z M285 188v456" fill="none" stroke="#000" stroke-opacity=".45" stroke-width="10" transform="translate(2 3)" filter="url(#soft2)"/>
        <path d="M96 188h378v456h-378z M285 188v456" fill="none" stroke="url(#walV)" stroke-width="10"/>
        <path d="M96 188h378v456h-378z M285 188v456" fill="none" stroke="#e0aa70" stroke-opacity=".18" stroke-width="1"/>
        ${brassBar(273, 400, 44)}${brassBar(297, 400, 44)}
        ${panel(92, 654, 188, 126, 'url(#walV)')}${panel(290, 654, 188, 126, 'url(#walV)')}
        ${brassKnob(266, 716)}${brassKnob(304, 716)}
        <rect x="70" y="790" width="430" height="12" fill="url(#walH)"/><rect x="70" y="800" width="430" height="3" fill="#000" opacity=".6"/>
        <path d="M80 802h24l-4 10h-16z M466 802h24l-4 10h-16z" fill="#1a0e06"/>
      </g>

      <!-- coffee table and records -->
      <g class="hot" data-go="vinyl" tabindex="0" role="button" aria-label="Coffee table with records, ${e(C.plural(records.length, 'record'))}">
        <ellipse class="halo" cx="800" cy="720" rx="330" ry="140" fill="url(#halo)"/>
        <g transform="translate(800 800) scale(1.28) translate(-800 -800)">
        <ellipse cx="800" cy="818" rx="215" ry="14" fill="#000" opacity=".8" filter="url(#soft8)"/>
        ${[[614, 730, 12, 90], [974, 730, 12, 90], [652, 730, 10, 68], [938, 730, 10, 68]].map(([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#walV)"/><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#bevelShade)"/>`).join('')}
        <path d="M628 776H972L986 792H614Z" fill="url(#walH)"/><path d="M614 792H986V796H614Z" fill="#000" opacity=".55"/>
        <g transform="translate(662 740)">${[['#5b1e1c', 64, 18], ['#1f3326', 56, 14]].map(([c, w, h], i) => `<rect x="${i * 4}" y="${i ? 2 : 16}" width="${w}" height="${h}" fill="${c}"/><rect x="${i * 4}" y="${i ? 2 : 16}" width="${w}" height="${h}" fill="url(#leather)" opacity=".4"/><rect x="${i * 4}" y="${(i ? 2 : 16) + 2}" width="${w}" height="1.2" fill="#c9a25a" opacity=".7"/>`).join('')}</g>
        <rect x="878" y="758" width="72" height="16" fill="#4a3820"/><rect x="878" y="758" width="72" height="16" fill="url(#leather)" opacity=".5"/><rect x="878" y="761" width="72" height="1" fill="#c9a25a" opacity=".6"/>
        <path d="M572 728H1028V737H572Z" fill="url(#walH)"/><path d="M572 728H1028" stroke="#e0aa70" stroke-opacity=".4"/>
        <path d="M630 664H970L1028 728H572Z" fill="url(#tableGlass)"/>
        <path d="M630 664H970L1028 728H572Z" fill="none" stroke="#e8f6f2" stroke-opacity=".4"/>
        <path d="M640 667H960L964 671H636Z" fill="#fff" opacity=".05"/>
        <path d="M572 728H1028" stroke="#bfe0d8" stroke-opacity=".7" stroke-width="1.6"/>
        ${tableRecords(records)}
        ${readingStack()}
        ${turntable()}
        </g>
      </g>

      <!-- wardrobe -->
      <g class="hot" data-go="wardrobe" tabindex="0" role="button" aria-label="Wardrobe, ${e(C.plural(kits.length, 'kit'))}">
        <ellipse class="halo" cx="1185" cy="470" rx="230" ry="400" fill="url(#halo)"/>
        <ellipse cx="1185" cy="796" rx="175" ry="14" fill="#000" opacity=".8" filter="url(#soft8)"/>
        <path d="M1024 146H1346L1358 126H1012Z" fill="url(#walH)"/><path d="M1012 126H1358" stroke="#e0aa70" stroke-opacity=".4"/>
        <rect x="1030" y="146" width="310" height="34" fill="url(#walH)"/><rect x="1030" y="146" width="310" height="34" fill="url(#bevelShade)"/><rect x="1030" y="178" width="310" height="3" fill="#000" opacity=".6"/>
        <rect x="1040" y="180" width="290" height="600" fill="url(#walV)"/>
        ${panel(1054, 194, 129, 572, 'url(#walV)', 9)}${panel(1187, 194, 129, 572, 'url(#walV)', 9)}
        ${[1054, 1187].map(x => panel(x + 16, 222, 97, 232, 'url(#walV)', 6) + panel(x + 16, 498, 97, 242, 'url(#walV)', 6)).join('')}
        <path d="M1185 194V766" stroke="#000" stroke-width="3" stroke-opacity=".8"/>
        ${kitPeek}
        ${month === 11 ? wreath() : ''}${ticket(k0)}
        ${brassBar(1172, 448, 46)}${brassBar(1198, 448, 46)}
        <rect x="1036" y="778" width="298" height="10" fill="url(#walH)"/><rect x="1036" y="786" width="298" height="3" fill="#000" opacity=".6"/>
        <path d="M1046 788h26l-4 12h-18z M1298 788h26l-4 12h-18z" fill="#1a0e06"/>
      </g>

      <!-- floor globe -->
      <g class="hot" data-go="atlas" tabindex="0" role="button" aria-label="Globe, ${e(C.plural(countries, 'country', 'countries'))} visited">
        <ellipse class="halo" cx="1470" cy="560" rx="150" ry="300" fill="url(#halo)"/>
        <ellipse cx="1470" cy="802" rx="80" ry="10" fill="#000" opacity=".85" filter="url(#soft8)"/>
        <path d="M1470 616L1414 798M1470 616L1526 798M1470 616V804" stroke="url(#walV)" stroke-width="11" stroke-linecap="round"/>
        <path d="M1470 616L1414 798M1470 616L1526 798M1470 616V804" stroke="#000" stroke-opacity=".3" stroke-width="5" stroke-linecap="round" transform="translate(3 0)"/>
        <ellipse cx="1470" cy="742" rx="42" ry="7" fill="none" stroke="url(#brassH)" stroke-width="4"/>
        <circle cx="1470" cy="520" r="84" fill="#000" opacity=".55" filter="url(#soft8)" transform="translate(6 8)"/>
        <g clip-path="url(#globeclip)"><circle cx="1470" cy="520" r="78" fill="#3b5048"/><image id="globeimg" x="1392" y="442" width="156" height="156"/></g>
        <circle cx="1470" cy="520" r="78" fill="url(#sphereShade)"/>
        <ellipse cx="1446" cy="486" rx="24" ry="14" fill="#fff" opacity=".08" transform="rotate(-30 1446 486)"/>
        <ellipse cx="1470" cy="606" rx="98" ry="18" fill="url(#walH)"/><ellipse cx="1470" cy="606" rx="98" ry="18" fill="url(#bevelShade)"/>
        <ellipse cx="1470" cy="602" rx="98" ry="16" fill="none" stroke="url(#brassH)" stroke-width="3"/>
        <ellipse cx="1470" cy="520" rx="90" ry="90" fill="none" stroke="url(#brassH)" stroke-width="5" transform="rotate(-23 1470 520)" stroke-dasharray="390 180"/>
        <circle cx="1470" cy="430" r="4" fill="url(#brassBall)" transform="rotate(-23 1470 520)"/>
      </g>
      <rect class="tint" x="-4000" y="-3000" width="9600" height="6000" pointer-events="none"/>
    </svg>`.replace(/fill="url\(#warm\)"/g, 'class="lamp" fill="url(#warm)"').replace(/fill="url\(#flame\)"/g, 'class="flick" fill="url(#flame)"');
    host.dataset.tod = time;
    svg = host.firstElementChild;
    fit();
    startGlobe();
    counts = { whiskey: C.plural(C.list('whiskey').length, 'bottle'), vinyl: C.plural(records.length, 'record'), books: C.plural(C.list('book').length, 'book'), atlas: C.plural(countries, 'country', 'countries'), wardrobe: C.plural(kits.length, 'kit') };
    caption(null);
    $('#pieces').innerHTML = PIECES.map(p => `<li><button data-open="${p.go}"><i>${p.num}</i><b>${e(p.name)}</b><span>${e(counts[p.go])}</span></button></li>`).join('');
    requestAnimationFrame(fit);
    let yb = $('#yirbtn');
    if ([11, 0].includes(month) && !C.readOnly) {
      const y = month === 11 ? new Date().getFullYear() : new Date().getFullYear() - 1;
      if (!yb) { $('#v-home').insertAdjacentHTML('beforeend', '<button class="yirbtn" id="yirbtn"></button>'); yb = $('#yirbtn'); yb.onclick = () => C.yearInReview(yb.dataset.y); }
      yb.dataset.y = y; yb.innerHTML = `<small>The ledgers</small>Your ${y} in review`;
    } else yb?.remove();
  }

  /* The globe: an antique earth texture mapped onto a sphere, turning slowly.
     Each pixel's latitude/longitude is worked out once; a turn only shifts the longitude. */
  let tex = null;
  const loadTex = () => tex ||= new Promise((res, rej) => { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0); res({ w: c.width, h: c.height, d: x.getImageData(0, 0, c.width, c.height).data }); }; im.onerror = rej; im.src = `${T}earth.webp`; });
  async function startGlobe() {
    const img = svg?.querySelector('#globeimg'); if (!img) return;
    let t; try { t = await loadTex(); } catch { return; }
    if (!svg.contains(img)) return;
    const N = 240, R = N / 2, tilt = -18 * Math.PI / 180, ct = Math.cos(tilt), st = Math.sin(tilt);
    const cv = document.createElement('canvas'); cv.width = cv.height = N;
    const ctx = cv.getContext('2d'), out = ctx.createImageData(N, N), o = out.data;
    const lon = new Float32Array(N * N), lat = new Float32Array(N * N), shade = new Float32Array(N * N), inside = new Uint8Array(N * N);
    const L = [-.45, -.55, .7], ll = Math.hypot(...L); L[0] /= ll; L[1] /= ll; L[2] /= ll;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const nx = (x + .5 - R) / R, ny = (y + .5 - R) / R, rr = nx * nx + ny * ny, i = y * N + x;
      if (rr > 1) continue;
      inside[i] = 1;
      const nz = Math.sqrt(1 - rr);
      const Y = -ny * ct + nz * st, Z = ny * st + nz * ct;
      lat[i] = Math.asin(Math.max(-1, Math.min(1, Y)));
      lon[i] = Math.atan2(nx, Z);
      shade[i] = .35 + .8 * Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]);
    }
    globe = { rot: globe?.rot ?? -10 };
    let url = null, busy = false;
    const paint = () => {
      if (busy) return; busy = true;
      const r = globe.rot * Math.PI / 180;
      for (let i = 0; i < N * N; i++) {
        const j = i * 4;
        if (!inside[i]) { o[j + 3] = 0; continue; }
        let u = (lon[i] - r) / (2 * Math.PI) + .5; u -= Math.floor(u);
        const tx = Math.min(t.w - 1, (u * t.w) | 0), ty = Math.min(t.h - 1, ((.5 - lat[i] / Math.PI) * t.h) | 0), k = (ty * t.w + tx) * 4, s = shade[i];
        o[j] = Math.min(255, t.d[k] * s); o[j + 1] = Math.min(255, t.d[k + 1] * s); o[j + 2] = Math.min(255, t.d[k + 2] * s); o[j + 3] = 255;
      }
      ctx.putImageData(out, 0, 0);
      cv.toBlob(b => { busy = false; if (!b || !svg?.contains(img)) return; const next = URL.createObjectURL(b); img.setAttribute('href', next); if (url) URL.revokeObjectURL(url); url = next; }, 'image/webp', .85);
    };
    paint();
    clearInterval(timer);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    timer = setInterval(() => { if (C.view !== 'home' || document.hidden || !svg?.contains(img)) return; globe.rot = (globe.rot + .5) % 360; paint(); }, 70);
  }

  function open(go) {
    const p = PIECES.find(x => x.go === go);
    if (!p || matchMedia('(prefers-reduced-motion: reduce)').matches) { C.go(go); return; }
    const m = svg.getScreenCTM(), r = host.getBoundingClientRect();
    host.style.transformOrigin = m ? `${m.a * p.cx + m.e - r.left}px ${m.d * p.cy + m.f - r.top}px` : '50% 50%';
    if (m) C.foldFrom = [m.a * p.cx + m.e, m.d * p.cy + m.f];
    host.querySelectorAll('.hot').forEach(h => h.classList.toggle('lit', h.dataset.go === go)); host.classList.add('opening');
    setTimeout(() => { host.classList.add('zooming'); host.style.transform = 'scale(2.2)'; }, 160);
    setTimeout(() => { C.go(go); host.classList.remove('zooming', 'opening'); host.style.transform = ''; }, 640);
  }
  const act = target => {
    const tt = target.closest('.tt');
    if (tt) { const id = C.meta().nowPlaying; if (id && C.get(id)) C.openItem('vinyl', id); else open('vinyl'); return true; }
    const h = target.closest('.hot'); if (!h) return false;
    if (h.dataset.go === 'vinyl' && C.list('vinyl').length && C.tableStack) { C.sfx('flip'); C.tableStack(); return true; }
    open(h.dataset.go); return true;
  };
  host.addEventListener('click', ev => act(ev.target));
  host.addEventListener('keydown', ev => { if ((ev.key === 'Enter' || ev.key === ' ') && (ev.target.closest('.hot') || ev.target.closest('.tt'))) { ev.preventDefault(); act(ev.target); } });
  /* The clock moves on: redraw when the light changes. */
  setInterval(() => { if (C.view === 'home' && host.dataset.tod && host.dataset.tod !== tod()) draw(); }, 60000);
  $('#pieces').addEventListener('click', ev => { const b = ev.target.closest('[data-open]'); if (b) C.go(b.dataset.open); });

  C.globeRot = () => globe?.rot;
  C.mod.home = { render: draw, show: () => { if (stale || !svg) draw(); else fit(); requestAnimationFrame(fit); }, hide: () => {}, dirty: () => { stale = true; } };
})();
