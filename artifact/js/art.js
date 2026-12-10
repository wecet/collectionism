/* Drawn objects: bottles and cans, record sleeves, football shirts on hangers, wax seals. All return markup strings. */
(() => {
  const { e } = C;
  let uid = 0;
  const brandOf = it => { const b = `${it.brand || ''} ${it.name || ''}`.toLowerCase(); return /walker/.test(b) ? 'jw' : /jack|daniel|gentleman jack/.test(b) ? 'jd' : 'other'; };
  C.brandOf = brandOf;
  C.brandName = k => ({ jw: 'Johnnie Walker', jd: "Jack Daniel's", other: 'Other' }[k]);
  const JW = [[/double black/, '#1c1a19', '#9a8a6a'], [/black ruby/, '#6d1424', '#e3c27a'], [/black/, '#141414', '#d4b05f'], [/red/, '#b1252b', '#f1e3c4'], [/green/, '#2c6a43', '#e8d29a'], [/gold/, '#c9a347', '#2a1d0c'], [/blue/, '#1d3d8e', '#e8d29a'], [/18|platinum/, '#a9abb0', '#1e1e1e'], [/swing/, '#2a2a2a', '#d4b05f'], [/blonde/, '#e8c97a', '#3a280e'], [/ink|air/, '#23262c', '#9fc3d8']];
  const JD = [[/mclaren/, '#141414', '#ff8000'], [/honey/, '#141414', '#e0a93a'], [/fire/, '#141414', '#d23b2b'], [/apple/, '#141414', '#7fbf4d'], [/gentleman/, '#151515', '#c9c9c9'], [/single barrel/, '#1a1a1a', '#c9c9c9'], [/bonded|rye/, '#141414', '#e9e2d0'], [/.*/, '#141414', '#f2f0ea']];
  C.labelColors = it => {
    const n = `${it.line || ''} ${it.name || ''} ${it.edition || ''}`.toLowerCase();
    const table = brandOf(it) === 'jw' ? JW : brandOf(it) === 'jd' ? JD : [];
    const hit = table.find(([re]) => re.test(n));
    return [C.safeColor(it.labelColor, hit?.[1] || '#5a2a1a'), C.safeColor(it.accentColor, hit?.[2] || '#e8d29a')];
  };
  C.ml = it => { const m = +it.ml || 0; if (m) return m; const s = String(it.size || '').toLowerCase().replace(',', '.'); const n = parseFloat(s); if (!n) return 700; return /ml/.test(s) ? n : /cl/.test(s) ? n * 10 : /l/.test(s) ? n * 1000 : n; };
  const scaleFor = it => {
    const ml = C.ml(it);
    if (/can|cocktail|rtd/i.test(it.format || '')) return .42 + Math.min(.12, ml / 5000);
    return Math.max(.38, Math.min(1.25, Math.cbrt(ml / 700)));
  };
  C.sizeLabel = it => { const ml = C.ml(it); return it.size || (ml >= 1000 ? `${ml / 1000}L` : ml % 10 === 0 ? `${ml / 10}cl` : `${ml}ml`); };
  const short = it => String(it.line || it.name || '').replace(/johnnie walker|jack daniel'?s/ig, '').trim().slice(0, 22) || 'Whisky';

  /* The real product shot for a bottle: its own catalogue picture, or the closest catalogue match by name. */
  /* A bottle with its own label colours (a drawn catalogue edition) is drawn, not given a lookalike's photo. */
  C.bottleArt = it => { const r = C.spriteOk(it.art) ? it.art : it.labelColor ? null : C.whiskyFor?.(it)?.r; return r && C.spriteOk(r) ? r : null; };
  C.bottleSize = (it, h) => { const H = Math.round(h * scaleFor(it)); return { H, W: Math.round(H * .4) }; };
  /* A bottle standing on a shelf, front face on. h = pixel height of a full-size (70cl) bottle. */
  C.bottle = (it, h = 150) => {
    const s = scaleFor(it), H = Math.round(h * s), W = Math.round(H * 60 / 170);
    const photo = it.usePhoto !== false && C.photoUrl(it.photo);
    if (photo && it.photo?.cut) return `<img class="bottle cutpic" src="${e(photo)}" alt="" style="height:${H}px;width:${Math.round(H * .4)}px;object-fit:contain;object-position:50% 100%" draggable="false">`;
    if (photo) return `<img src="${e(photo)}" alt="" style="height:${H}px;width:auto;max-width:${Math.round(W * 1.6)}px;object-fit:contain;-webkit-mask-image:radial-gradient(ellipse 55% 52% at 50% 50%,#000 62%,transparent 100%);mask-image:radial-gradient(ellipse 55% 52% at 50% 50%,#000 62%,transparent 100%)" draggable="false">`;
    const art = C.bottleArt(it);
    if (art) return C.sprite(art, 'bottle', `height:${H}px`);
    const [lab, acc] = C.labelColors(it), b = brandOf(it), id = `b${++uid}`;
    const can = /can|cocktail|rtd/i.test(it.format || '');
    const ceramic = /air-?ink/i.test(`${it.name} ${it.edition}`), smoky = !ceramic && /double black|ink/i.test(`${it.line} ${it.name}`);
    const glass = `<linearGradient id="${id}g" x1="0" x2="1"><stop offset="0" stop-color="${ceramic ? '#cfcac0' : smoky ? '#2a160a' : '#6b2f0e'}"/><stop offset=".45" stop-color="${ceramic ? '#f7f5f0' : smoky ? '#4a2a12' : '#c0702a'}"/><stop offset="1" stop-color="${ceramic ? '#bdb8ad' : smoky ? '#1a0d05' : '#5a240a'}"/></linearGradient>`;
    const shine = `<rect x="11" y="64" width="4" height="98" rx="2" fill="#fff" opacity=".22"/>`;
    let body = '';
    if (can) {
      body = `<defs><linearGradient id="${id}c" x1="0" x2="1"><stop offset="0" stop-color="${lab}" stop-opacity=".75"/><stop offset=".4" stop-color="${lab}"/><stop offset="1" stop-color="#000" stop-opacity=".9"/></linearGradient></defs>
        <rect x="10" y="62" width="40" height="106" rx="5" fill="url(#${id}c)"/><rect x="12" y="58" width="36" height="7" rx="3" fill="#bfbfbf"/><rect x="10" y="150" width="40" height="5" fill="#000" opacity=".25"/>
        <rect x="10" y="100" width="40" height="22" fill="${acc}" opacity=".9"/><text x="30" y="115" text-anchor="middle" font-size="7" font-family="Jost,sans-serif" fill="${lab}">${e(short(it).slice(0, 12))}</text>
        <text x="30" y="88" text-anchor="middle" font-size="9" font-weight="700" font-family="Cormorant Garamond,serif" fill="${acc}">${b === 'jd' ? 'JD' : b === 'jw' ? 'JW' : '✦'}</text><rect x="14" y="66" width="4" height="96" rx="2" fill="#fff" opacity=".2"/>`;
    } else if (b === 'jw') {
      const capc = /blue|18|gold/i.test(`${it.line} ${it.name}`) ? '#c9a347' : '#1a1a1a';
      body = `<defs>${glass}</defs>
        <path d="M6 64Q6 50 19 46L24 42V16H36V42L41 46Q54 50 54 64V164Q54 168 50 168H10Q6 168 6 164Z" fill="url(#${id}g)"/>
        <rect x="23" y="4" width="14" height="14" rx="1.5" fill="${capc}"/><rect x="23" y="16" width="14" height="3" fill="#000" opacity=".4"/>
        <path d="M6 116L54 96V132L6 152Z" fill="${lab}"/><path d="M6 118.5L54 98.5M6 149.5L54 129.5" stroke="${acc}" stroke-width=".8"/>
        <text transform="translate(30 126) rotate(-22.6)" text-anchor="middle" font-size="7.2" letter-spacing=".4" font-family="Jost,sans-serif" fill="${acc}">JOHNNIE WALKER</text>
        <text transform="translate(31 136) rotate(-22.6)" text-anchor="middle" font-size="6" font-family="Jost,sans-serif" fill="${acc}">${e(short(it).toUpperCase().slice(0, 16))}</text>
        <circle cx="30" cy="80" r="6" fill="none" stroke="${acc}" stroke-width=".7" opacity=".8"/>${shine}`;
    } else if (b === 'jd') {
      body = `<defs>${glass}</defs>
        <path d="M7 62L13 50L24 44V18H36V44L47 50L53 62V166Q53 168 51 168H9Q7 168 7 166Z" fill="url(#${id}g)"/>
        <path d="M13 50L24 44H36L47 50Z" fill="#000" opacity=".15"/>
        <rect x="22" y="4" width="16" height="16" rx="1" fill="#141414"/><rect x="24" y="24" width="12" height="11" fill="#141414"/><rect x="25" y="26" width="10" height="7" fill="none" stroke="${acc}" stroke-width=".5"/>
        <rect x="11" y="84" width="38" height="56" fill="${lab}"/><rect x="13" y="86" width="34" height="52" fill="none" stroke="${acc}" stroke-width=".6"/>
        <text x="30" y="99" text-anchor="middle" font-size="8" font-style="italic" font-family="Cormorant Garamond,serif" fill="${acc}">Jack</text>
        <text x="30" y="108" text-anchor="middle" font-size="8" font-style="italic" font-family="Cormorant Garamond,serif" fill="${acc}">Daniel's</text>
        <text x="30" y="121" text-anchor="middle" font-size="5.6" font-family="Jost,sans-serif" fill="${acc}">${e(short(it).toUpperCase().slice(0, 14) || 'OLD No.7')}</text>
        <path d="M17 127H43" stroke="${acc}" stroke-width=".4"/>${shine}`;
    } else {
      body = `<defs>${glass}</defs>
        <path d="M10 70Q10 52 22 46V16H38V46Q50 52 50 70V162Q50 168 44 168H16Q10 168 10 162Z" fill="url(#${id}g)"/>
        <rect x="21" y="5" width="18" height="13" rx="2" fill="#3a2414"/>
        <rect x="13" y="96" width="34" height="42" rx="2" fill="${lab}"/><text x="30" y="120" text-anchor="middle" font-size="6.5" font-family="Jost,sans-serif" fill="${acc}">${e(short(it).slice(0, 14))}</text>${shine}`;
    }
    return `<svg viewBox="0 0 60 170" width="${W}" height="${H}" aria-hidden="true">${body}</svg>`;
  };

  /* A crystal decanter, for decoration on the shelves. */
  C.decanter = (h = 120) => `<svg viewBox="0 0 80 130" width="${Math.round(h * 80 / 130)}" height="${h}" aria-hidden="true">
    <defs><linearGradient id="dcl" x1="0" x2="1"><stop offset="0" stop-color="#7a3a10"/><stop offset=".5" stop-color="#d0883a"/><stop offset="1" stop-color="#6a300c"/></linearGradient></defs>
    <path d="M24 34Q6 48 6 80Q6 122 40 126Q74 122 74 80Q74 48 56 34Z" fill="#cfe3e0" opacity=".16" stroke="#e8f2ef" stroke-opacity=".45"/>
    <path d="M9 76Q9 120 40 123Q71 120 71 76Z" fill="url(#dcl)" opacity=".85"/>
    <path d="M28 20H52V34H28Z" fill="#cfe3e0" opacity=".2" stroke="#e8f2ef" stroke-opacity=".4"/>
    <path d="M30 4L40 0L50 4L46 20H34Z" fill="#dff0ec" opacity=".35" stroke="#fff" stroke-opacity=".5"/>
    <path d="M16 60Q14 90 22 110" stroke="#fff" stroke-opacity=".35" stroke-width="3" fill="none"/>
    <path d="M14 96L66 96M18 106L62 106" stroke="#fff" stroke-opacity=".12"/></svg>`;

  /* Record sleeve: the owner's photo, or a printed sleeve drawn from the record's colours. */
  /* ---------- books ---------- */
  const BOOK_TONES = ['#5b1e1c', '#1f3a2c', '#1d2c44', '#4a3820', '#3a1f3a', '#6b4a1e', '#22303a', '#7a2e2a', '#2c2c2c', '#41502e'];
  C.bookCat = bk => C.bookFor?.(bk.title, bk.author) || null;
  C.bookArt = bk => { if (C.spriteOk(bk.art)) return bk.art; const m = C.bookCat(bk); return m && C.spriteOk(`b:${m.x}`) ? `b:${m.x}` : null; };
  /* The spine colour: the owner's choice, else the catalogue cover's main colour, else a bookbinder's cloth. */
  C.spineColor = bk => C.safeColor(bk.color, '') || C.safeColor(C.bookCat(bk)?.c, '') || BOOK_TONES[C.hash(`${bk.title}|${bk.author}`) % BOOK_TONES.length];
  /* An edition's own cover, looked up by ISBN on Open Library, laid over a fallback that shows if there is none. */
  const isbnOk = s => /^\d{9}[\dX]$|^\d{13}$/.test(String(s || ''));
  C.isbnCoverUrl = isbn => isbnOk(isbn) ? `https://covers.openlibrary.org/b/isbn/${isbn}-M.jpg?default=false` : '';
  C.isbnCover = (isbn, fallback) => isbnOk(isbn) ? `<span class="edcov">${fallback}<img class="olc" src="${C.isbnCoverUrl(isbn)}" alt="" loading="lazy" draggable="false" data-isbn="${e(isbn)}"></span>` : fallback;
  C.coversSeen = new Set();
  /* A missing cover answers 404 (or a blank pixel): drop the image so the fallback shows. */
  document.addEventListener('error', ev => { if (ev.target?.classList?.contains('olc')) ev.target.remove(); }, true);
  document.addEventListener('load', ev => { const t = ev.target; if (!t?.classList?.contains('olc')) return; if (t.naturalWidth < 20) t.remove(); else { t.classList.add('ok'); C.coversSeen.add(t.dataset.isbn); } }, true);
  C.bookCover = bk => {
    const p = C.photoUrl(bk.cover);
    if (p) return `<img src="${e(p)}" alt="" loading="lazy" draggable="false">`;
    if (bk.isbnCover && bk.isbn) return C.isbnCover(bk.isbn, C.bookCover({ ...bk, isbnCover: false }));
    const ref = C.bookArt(bk);
    if (ref && C.spriteOk(ref)) return C.sprite(ref, 'cover');
    const c = C.spineColor(bk), ink = luminance(c) > .5 ? '#1b1712' : '#efe4cb';
    return `<svg viewBox="0 0 120 180" preserveAspectRatio="xMidYMid slice"><rect width="120" height="180" fill="${c}"/><rect x="8" y="8" width="104" height="164" fill="none" stroke="${ink}" stroke-opacity=".45"/>
      <text x="60" y="78" text-anchor="middle" font-family="Cormorant Garamond,serif" font-style="italic" font-size="${Math.max(11, Math.min(17, 190 / Math.max(8, String(bk.title || '').length)))}" fill="${ink}">${e(String(bk.title || '').slice(0, 40))}</text>
      <path d="M44 96h32" stroke="${ink}" stroke-opacity=".6"/><text x="60" y="118" text-anchor="middle" font-family="Jost,sans-serif" font-size="7" letter-spacing="1.4" fill="${ink}" opacity=".8">${e(String(bk.author || '').toUpperCase().slice(0, 26))}</text></svg>`;
  };
  C.coverArt = v => { if (C.spriteOk(v.art)) return v.art; const m = C.albumFor?.(v.artist, v.title, v.discogs); return m && C.spriteOk(`a:${m.x}`) ? `a:${m.x}` : null; };
  C.cover = v => {
    const p = C.photoUrl(v.cover);
    if (p) return `<img src="${e(p)}" alt="" loading="lazy" draggable="false">`;
    const ref = C.coverArt(v);
    if (ref && C.spriteOk(ref)) return C.sprite(ref, 'cover');
    const r = C.rand(C.hash(`${v.artist}|${v.title}`));
    const cols = (Array.isArray(v.colors) ? v.colors : []).map(c => C.safeColor(c, '')).filter(Boolean);
    const pal = cols.length >= 2 ? cols : [['#c8553d', '#f2e3c6', '#1f2a2e'], ['#2a3d5a', '#e9c46a', '#f4efe2'], ['#1d1d1d', '#e05a47', '#eee3cf'], ['#5b7c5a', '#efe1c0', '#2b2118'], ['#7a2e48', '#f0b67f', '#1c1a2e']][Math.floor(r() * 5)];
    const [a, b, c = '#111'] = pal, style = Math.floor(r() * 4), id = `cv${++uid}`;
    let art = '';
    if (style === 0) art = `<circle cx="${30 + r() * 40}" cy="${35 + r() * 25}" r="${18 + r() * 14}" fill="${b}"/>`;
    else if (style === 1) art = Array.from({ length: 6 }, (_, i) => `<rect x="0" y="${16 + i * 10}" width="100" height="${4 + r() * 5}" fill="${i % 2 ? b : c}" opacity=".9"/>`).join('');
    else if (style === 2) art = Array.from({ length: 16 }, (_, i) => `<rect x="${10 + (i % 4) * 20}" y="${12 + Math.floor(i / 4) * 16}" width="16" height="12" fill="${r() > .5 ? b : c}" opacity="${.5 + r() * .5}"/>`).join('');
    else art = `<path d="M0 ${60 + r() * 20}Q50 ${20 + r() * 30} 100 ${50 + r() * 20}V100H0Z" fill="${b}"/><path d="M0 ${80 + r() * 10}Q50 ${55 + r() * 20} 100 ${78}V100H0Z" fill="${c}" opacity=".8"/>`;
    return `<svg viewBox="0 0 100 100" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".08"/><stop offset="1" stop-color="#000" stop-opacity=".18"/></linearGradient></defs><rect width="100" height="100" fill="${a}"/>${art}
      <text x="7" y="89" font-size="8.5" font-family="Cormorant Garamond,serif" font-weight="700" fill="${b === a ? '#fff' : b}" paint-order="stroke" stroke="${a}" stroke-width="2">${e(String(v.title || '').slice(0, 26))}</text>
      <text x="7" y="96" font-size="5.5" font-family="Jost,sans-serif" fill="${b === a ? '#fff' : b}" paint-order="stroke" stroke="${a}" stroke-width="1.5">${e(String(v.artist || '').slice(0, 34))}</text><rect width="100" height="100" fill="url(#${id})"/></svg>`;
  };

  /* A football shirt on a wooden hanger. side: front | back. */
  const SHIRT = 'M104 52L76 60L40 96L64 128L84 112V284Q150 294 216 284V112L236 128L260 96L224 60L196 52Q150 74 104 52Z';
  C.hanger = `<defs><linearGradient id="hgw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9a6a3e"/><stop offset=".45" stop-color="#6e4526"/><stop offset="1" stop-color="#3e2412"/></linearGradient><linearGradient id="hgm" x1="0" x2="1"><stop offset="0" stop-color="#8d8f88"/><stop offset=".5" stop-color="#e4e3dc"/><stop offset="1" stop-color="#7d7f78"/></linearGradient></defs><path d="M150 32V19Q150 6 161 6Q171 6 171 15" fill="none" stroke="url(#hgm)" stroke-width="3.4" stroke-linecap="round"/><path d="M150 30Q100 44 60 62Q53 66 58 70Q150 64 242 70Q247 66 240 62Q200 44 150 30Z" fill="url(#hgw)"/><path d="M64 64Q150 52 236 64" stroke="#c08a55" stroke-opacity=".55" stroke-width="1.2" fill="none"/><circle cx="150" cy="31" r="4" fill="url(#hgm)"/>`;
  /* For real photos the hanger goes inside the shirt: drawn first, lower and narrower, so only the hook and neck show. */
  const hangerIn = () => `<g transform="translate(150 16) scale(.84 1) translate(-150 0)">${C.hanger}</g>`;
  C.shirt = (k, side = 'front') => {
    const pic = side === 'back' ? k.back : k.front, ph = C.photoUrl(pic);
    if (ph && pic.cut) return `<svg viewBox="0 0 300 300" aria-hidden="true">${hangerIn()}<image href="${e(ph)}" x="34" y="46" width="232" height="252" preserveAspectRatio="xMidYMin meet"/></svg>`;
    if (ph) return `<svg viewBox="0 0 300 300" aria-hidden="true">${hangerIn()}<image href="${e(ph)}" x="30" y="44" width="240" height="252" preserveAspectRatio="xMidYMin meet"/></svg>`;
    const ax = Number.isInteger(k.art) ? k.art : C.kitFor?.(k)?.x;
    if (Number.isInteger(ax) && C.spriteOk(`kf:${ax}`)) return `<svg viewBox="0 0 300 300" aria-hidden="true">${hangerIn()}${C.spriteSvg(`${side === 'back' ? 'kb' : 'kf'}:${ax}`, 34, 46, 232, 252, 'xMidYMin')}</svg>`;
    const cols = (Array.isArray(k.colors) ? k.colors : []).map(c => C.safeColor(c, ''));
    const p = cols[0] || '#b51f2d', s = cols[1] || '#f4efe4', t = cols[2] || s, id = `sh${++uid}`;
    const pat = String(k.pattern || '').toLowerCase();
    let fill = '';
    if (/stripe/.test(pat)) fill = Array.from({ length: 9 }, (_, i) => i % 2 ? `<rect x="${60 + i * 21}" y="40" width="21" height="260" fill="${s}"/>` : '').join('');
    else if (/hoop/.test(pat)) fill = Array.from({ length: 9 }, (_, i) => i % 2 ? `<rect x="30" y="${50 + i * 28}" width="240" height="28" fill="${s}"/>` : '').join('');
    else if (/half|halves/.test(pat)) fill = `<rect x="150" y="40" width="130" height="260" fill="${s}"/>`;
    else if (/sash/.test(pat)) fill = `<path d="M60 60L110 50L270 250L250 300Z" fill="${s}"/>`;
    else if (/chevron/.test(pat)) fill = `<path d="M84 110L150 160L216 110V140L150 190L84 140Z" fill="${s}"/>`;
    const plain = !fill, light = c => c && luminance(c) > .45;
    const text = luminance(p) > .6 ? '#1b1b1b' : plain ? (light(s) ? s : '#f5efe0') : (light(t) && t !== s ? t : '#f5efe0');
    const front = `<circle cx="${side === 'back' ? 0 : 118}" cy="116" r="10" fill="${s}" stroke="${t}" stroke-width="2" ${side === 'back' ? 'display="none"' : ''}/>
      <path d="M176 110l6 4 6-4" stroke="${text}" stroke-width="2.4" fill="none" ${side === 'back' ? 'display="none"' : ''}/>
      <text x="150" y="176" text-anchor="middle" font-family="Cormorant Garamond,serif" paint-order="stroke" stroke="#0008" stroke-width="2" font-weight="700" font-size="${Math.min(30, 300 / Math.max(6, String(k.sponsor || '').length))}" fill="${text}">${side === 'front' ? e(String(k.sponsor || '').slice(0, 18)) : ''}</text>`;
    const back = side === 'back' ? `<text x="150" y="122" text-anchor="middle" font-family="Jost,sans-serif" font-weight="600" font-size="19" letter-spacing="2" paint-order="stroke" stroke="#0008" stroke-width="2.5" fill="${text}">${e(String(k.player || '').toUpperCase().split(' ').slice(-1)[0] || '')}</text>
      <text x="150" y="214" text-anchor="middle" font-family="Cormorant Garamond,serif" font-weight="700" font-size="84" paint-order="stroke" stroke="#0009" stroke-width="3" fill="${text}">${e(String(k.number ?? '').slice(0, 2))}</text>` : '';
    return `<svg viewBox="0 0 300 300" aria-hidden="true"><defs><clipPath id="${id}"><path d="${SHIRT}"/></clipPath>
      <linearGradient id="${id}l" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity=".35"/><stop offset=".5" stop-color="#fff" stop-opacity=".08"/><stop offset="1" stop-color="#000" stop-opacity=".4"/></linearGradient></defs>
      <g clip-path="url(#${id})"><rect x="20" y="40" width="260" height="260" fill="${p}"/>${fill}
      <path d="M40 96L64 128L84 112" stroke="${t}" stroke-width="8" fill="none"/><path d="M260 96L236 128L216 112" stroke="${t}" stroke-width="8" fill="none"/>
      ${back || front}<rect x="20" y="40" width="260" height="260" fill="url(#${id}l)"/></g>
      <path d="${side === 'back' ? 'M110 54Q150 66 190 54' : 'M104 52Q150 82 196 52'}" stroke="${t}" stroke-width="6" fill="none"/>${C.hanger}</svg>`;
  };
  C.luminance = hex => luminance(hex);
  function luminance(hex) { const h = hex.replace('#', ''); const n = h.length === 3 ? h.split('').map(x => parseInt(x + x, 16)) : [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); return (.299 * n[0] + .587 * n[1] + .114 * n[2]) / 255; }

  /* Wax seals for milestones. */
  const ICON = {
    bottle: 'M-4-14h8v5l3 4v17h-14v-17l3-4z', record: 'M0-13a13 13 0 1 0 .01 0zM0-3a3 3 0 1 1-.01 0z', globe: 'M0-13a13 13 0 1 0 .01 0zM-13 0h26M0-13c-7 7-7 19 0 26M0-13c7 7 7 19 0 26',
    shirt: 'M-6-12l-9 5 4 7 4-2v14h14v-14l4 2 4-7-9-5c-1 3-3 4-6 4s-5-1-6-4z', star: 'M0-14l4 9 10 1-8 7 3 10-9-6-9 6 3-10-8-7 10-1z',
    key: 'M-10 0a5 5 0 1 0 10 0a5 5 0 1 0-10 0M0 0h14v5M10 0v4', crown: 'M-13 8l-2-16 8 7 7-11 7 11 8-7-2 16z', book: 'M-13-10c5-2 9-2 13 1 4-3 8-3 13-1v19c-5-2-9-2-13 1-4-3-8-3-13-1zM0-9v19', map: 'M-13-9l8-3 10 3 8-3v21l-8 3-10-3-8 3z',
  };
  C.sealSvg = (icon, on) => {
    const r = C.rand(C.hash(icon)), pts = Array.from({ length: 24 }, (_, i) => { const a = i / 24 * Math.PI * 2, rr = 27 + r() * 3.5; return `${(Math.cos(a) * rr).toFixed(1)},${(Math.sin(a) * rr).toFixed(1)}`; });
    const f = on ? '#8a2a2c' : '#3a3f3a', ring = on ? '#5e1a1c' : '#2a2e2a', ic = on ? '#e8cb8a' : '#6f756c';
    return `<svg viewBox="-32 -32 64 64" aria-hidden="true"><polygon points="${pts.join(' ')}" fill="${f}"/><circle r="21" fill="none" stroke="${ring}" stroke-width="3"/><circle r="23.5" fill="none" stroke="#fff" stroke-opacity="${on ? .12 : .05}"/><path d="${ICON[icon] || ICON.star}" fill="${icon === 'globe' || icon === 'key' ? 'none' : ic}" stroke="${ic}" stroke-width="${icon === 'globe' || icon === 'key' ? 2 : .5}" fill-rule="evenodd"/></svg>`;
  };
  /* ---------- extracting a bottle or a shirt from a photo ----------
     The item is cut out of its background and set into the same frame as the catalogue's product shots:
     bottles stand bottom-centred in a 2:5 cell, shirts sit top-centred in an 8:9 cell.
     A plain background is flooded away from the edges. Any other background: Claude traces the outline,
     then each pixel near that outline is decided by whether its colour belongs with the item or with the background. */
  const FRAME = { bottle: { w: 240, h: 600 }, shirt: { w: 320, h: 360 } };
  const toCanvas = async (src, max = 1000) => {
    const blob = typeof src === 'string' ? await fetch(src).then(r => r.blob()) : src;
    const im = await C.loadImage(blob), k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
    const w = Math.max(1, Math.round(im.naturalWidth * k)), h = Math.max(1, Math.round(im.naturalHeight * k));
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const x = cv.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, w, h);
    return { cv, x, w, h, d: x.getImageData(0, 0, w, h).data };
  };
  const edgePixels = (w, h) => { const out = []; for (let i = 0; i < w; i++) out.push(i, (h - 1) * w + i); for (let j = 1; j < h - 1; j++) out.push(j * w, j * w + w - 1); return out; };
  /* 1 = item, 0 = background, or null when the background is not plain. */
  function plainMask(d, w, h) {
    const edge = edgePixels(w, h); let r = 0, g = 0, b = 0;
    edge.forEach(p => { r += d[p * 4]; g += d[p * 4 + 1]; b += d[p * 4 + 2]; }); r /= edge.length; g /= edge.length; b /= edge.length;
    const near = p => Math.abs(d[p * 4] - r) + Math.abs(d[p * 4 + 1] - g) + Math.abs(d[p * 4 + 2] - b) < 60;
    if (edge.filter(near).length / edge.length < .8) return null;
    const m = new Uint8Array(w * h).fill(1), stack = edge.filter(near); stack.forEach(p => { m[p] = 0; });
    while (stack.length) { const p = stack.pop(), px = p % w, py = (p - px) / w;
      for (const q of [px > 0 ? p - 1 : -1, px < w - 1 ? p + 1 : -1, py > 0 ? p - w : -1, py < h - 1 ? p + w : -1]) if (q >= 0 && m[q] && near(q)) { m[q] = 0; stack.push(q); } }
    return m;
  }
  /* Distance (in pixels, chamfer) from each pixel to the nearest pixel of the other class. */
  function distTo(m, w, h, cls) {
    const D = new Float32Array(w * h), INF = 1e9;
    for (let i = 0; i < w * h; i++) D[i] = m[i] === cls ? INF : 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (!D[i]) continue; let v = D[i];
      if (x > 0) v = Math.min(v, D[i - 1] + 1); if (y > 0) { v = Math.min(v, D[i - w] + 1); if (x > 0) v = Math.min(v, D[i - w - 1] + 1.414); if (x < w - 1) v = Math.min(v, D[i - w + 1] + 1.414); } D[i] = v; }
    for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; if (!D[i]) continue; let v = D[i];
      if (x < w - 1) v = Math.min(v, D[i + 1] + 1); if (y < h - 1) { v = Math.min(v, D[i + w] + 1); if (x < w - 1) v = Math.min(v, D[i + w + 1] + 1.414); if (x > 0) v = Math.min(v, D[i + w - 1] + 1.414); } D[i] = v; }
    return D;
  }
  /* Colour clusters, seeded far apart so a small but distinct colour still gets its own centre. */
  function kmeans(px, k = 14, it = 8) {
    if (!px.length) return [];
    const dist2 = (p, c) => (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2;
    let cs = [px[0].slice()];
    const best = px.map(p => dist2(p, cs[0]));
    while (cs.length < Math.min(k, px.length)) { let bi = 0; for (let i = 1; i < px.length; i++) if (best[i] > best[bi]) bi = i; if (!best[bi]) break; cs.push(px[bi].slice()); for (let i = 0; i < px.length; i++) best[i] = Math.min(best[i], dist2(px[i], px[bi])); }
    for (let t = 0; t < it; t++) {
      const sum = cs.map(() => [0, 0, 0, 0]);
      for (const p of px) { let bi = 0, bd = 1e9; cs.forEach((c, i) => { const dd = (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2; if (dd < bd) { bd = dd; bi = i; } }); const s = sum[bi]; s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3]++; }
      cs = cs.map((c, i) => sum[i][3] ? [sum[i][0] / sum[i][3], sum[i][1] / sum[i][3], sum[i][2] / sum[i][3]] : c);
    }
    return cs;
  }
  const nearest = (cs, r, g, b) => { let bd = 1e9; for (const c of cs) { const dd = (r - c[0]) ** 2 + (g - c[1]) ** 2 + (b - c[2]) ** 2; if (dd < bd) bd = dd; } return Math.sqrt(bd); };
  /* Claude traces the outline; the edge band is then settled pixel by pixel by colour. */
  async function tracedMask(src, kind) {
    const { cv, w, h, d } = src;
    const jpg = await new Promise(res => cv.toBlob(res, 'image/jpeg', .9));
    const what = kind === 'shirt' ? 'the football shirt (body and both sleeves, not the hanger or the person wearing it)' : 'the main bottle or can (including its cap and neck, not its box or other objects)';
    const r = await C.ask(`Trace the silhouette of ${what} in this photo. Return {"outline":[[x,y],...]} with 40 to 80 points in order around its edge, following every change of direction (shoulders, neck, cap, sleeves), where x and y are integers from 0 to 1000 measured across the image's width and down its height. Return {"outline":[]} if there is no such item.`, [jpg], 'complex');
    const pts = (r?.outline || []).filter(p => Array.isArray(p) && isFinite(p[0]) && isFinite(p[1])).map(([px, py]) => [Math.max(0, Math.min(1000, px)) * w / 1000, Math.max(0, Math.min(1000, py)) * h / 1000]);
    if (pts.length < 8) return null;
    const mc = document.createElement('canvas'); mc.width = w; mc.height = h; const mx = mc.getContext('2d', { willReadFrequently: true });
    mx.fillStyle = '#fff'; mx.beginPath(); pts.forEach(([px, py], i) => i ? mx.lineTo(px, py) : mx.moveTo(px, py)); mx.closePath(); mx.fill();
    const md = mx.getImageData(0, 0, w, h).data, m = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) m[i] = md[i * 4 + 3] > 127 ? 1 : 0;
    const band = Math.max(4, Math.round(Math.max(w, h) * .03)), dIn = distTo(m, w, h, 1), dOut = distTo(m, w, h, 0);
    const inBand = i => (m[i] ? dIn[i] : dOut[i]) <= band;
    /* Local colour models: each tile of the edge compares with the item and background colours right beside it. */
    const T = Math.max(24, band * 1.5 | 0), tw = Math.ceil(w / T), th = Math.ceil(h / T), models = new Map();
    const model = (tx, ty) => {
      const key = ty * tw + tx; if (models.has(key)) return models.get(key);
      const fgS = [], bgS = [];
      for (let y = Math.max(0, (ty - 1) * T); y < Math.min(h, (ty + 2) * T); y += 2) for (let x = Math.max(0, (tx - 1) * T); x < Math.min(w, (tx + 2) * T); x += 2) {
        const i = y * w + x, c = [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]];
        if (m[i] && dIn[i] > band && dIn[i] <= band * 3) fgS.push(c); else if (!m[i] && dOut[i] > band && dOut[i] <= band * 3) bgS.push(c);
      }
      const r = fgS.length > 12 && bgS.length > 12 ? [kmeans(fgS, 5, 6), kmeans(bgS, 5, 6)] : null;
      models.set(key, r); return r;
    };
    /* evidence > 0 means item; outside the band the traced line decides */
    const ev = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) {
      if (!inBand(i)) { ev[i] = m[i] ? 60 : -60; continue; }
      const x = i % w, y = (i / w) | 0, md = model((x / T) | 0, (y / T) | 0);
      if (!md) { ev[i] = m[i] ? 20 : -20; continue; }
      const df = nearest(md[0], d[i * 4], d[i * 4 + 1], d[i * 4 + 2]), db = nearest(md[1], d[i * 4], d[i * 4 + 1], d[i * 4 + 2]);
      ev[i] = Math.max(-60, Math.min(60, db - df)) + (m[i] ? 8 : -8);
    }
    /* smooth the evidence over a small window so a thin seam that happens to match cannot survive on its own */
    const R = Math.max(2, Math.round(band / 8)), tmp = new Float32Array(w * h);
    for (let y = 0; y < h; y++) { let acc = 0; for (let x = -R; x < w; x++) { if (x + R < w) acc += ev[y * w + x + R]; if (x - R - 1 >= 0) acc -= ev[y * w + x - R - 1]; if (x >= 0) tmp[y * w + x] = acc; } }
    for (let x = 0; x < w; x++) { let acc = 0; for (let y = -R; y < h; y++) { if (y + R < h) acc += tmp[(y + R) * w + x]; if (y - R - 1 >= 0) acc -= tmp[(y - R - 1) * w + x]; if (y >= 0 && inBand(y * w + x)) m[y * w + x] = acc > 0 ? 1 : 0; } }
    return m;
  }
  /* Keep the largest piece and fill its holes. */
  function tidy(m, w, h) {
    const lab = new Int32Array(w * h); let best = 0, bestN = 0, n = 0;
    for (let s = 0; s < w * h; s++) { if (!m[s] || lab[s]) continue; n++; let cnt = 0; const st = [s]; lab[s] = n;
      while (st.length) { const p = st.pop(), px = p % w; cnt++; for (const q of [px > 0 ? p - 1 : -1, px < w - 1 ? p + 1 : -1, p - w, p + w]) if (q >= 0 && q < w * h && m[q] && !lab[q]) { lab[q] = n; st.push(q); } }
      if (cnt > bestN) { bestN = cnt; best = n; } }
    const out = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) out[i] = lab[i] === best ? 1 : 0;
    const outside = new Uint8Array(w * h), st = edgePixels(w, h).filter(p => !out[p]); st.forEach(p => { outside[p] = 1; });
    while (st.length) { const p = st.pop(), px = p % w; for (const q of [px > 0 ? p - 1 : -1, px < w - 1 ? p + 1 : -1, p - w, p + w]) if (q >= 0 && q < w * h && !out[q] && !outside[q]) { outside[q] = 1; st.push(q); } }
    for (let i = 0; i < w * h; i++) if (!outside[i]) out[i] = 1;
    return bestN ? out : null;
  }
  /* The tilt of the item's long axis away from vertical, in degrees. */
  function tilt(m, w, h) {
    let n = 0, sx = 0, sy = 0; for (let i = 0; i < w * h; i++) if (m[i]) { n++; sx += i % w; sy += (i / w) | 0; }
    const cx = sx / n, cy = sy / n; let xx = 0, yy = 0, xy = 0;
    for (let i = 0; i < w * h; i++) if (m[i]) { const dx = i % w - cx, dy = ((i / w) | 0) - cy; xx += dx * dx; yy += dy * dy; xy += dx * dy; }
    let a = .5 * Math.atan2(2 * xy, xx - yy) * 180 / Math.PI - 90; while (a <= -90) a += 180; while (a > 90) a -= 180;
    return a;
  }
  const bounds = (cv) => { const x = cv.getContext('2d', { willReadFrequently: true }), { width: w, height: h } = cv, d = x.getImageData(0, 0, w, h).data;
    let x0 = w, y0 = h, x1 = -1, y1 = -1; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (d[(j * w + i) * 4 + 3] > 40) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j; }
    return x1 < 0 ? null : { x0, y0, w: x1 - x0 + 1, h: y1 - y0 + 1 }; };
  /* src: a File, Blob or picture URL. kind: bottle | shirt. Resolves to a PNG blob in the catalogue frame, or null. */
  C.extract = async (src, kind = 'bottle', say = () => {}) => {
    const img = await toCanvas(src); const { w, h, x, d } = img;
    let m = plainMask(d, w, h);
    if (!m) { say(kind === 'shirt' ? 'Finding the shirt in the photo…' : 'Finding the bottle in the photo…'); m = await tracedMask(img, kind).catch(() => null); }
    m = m && tidy(m, w, h); if (!m) return null;
    /* soft edge: each alpha is the average of its 3x3 neighbourhood */
    const out = x.getImageData(0, 0, w, h), od = out.data;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { let s = 0, c = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const ii = i + dx, jj = j + dy; if (ii >= 0 && jj >= 0 && ii < w && jj < h) { s += m[jj * w + ii]; c++; } } od[(j * w + i) * 4 + 3] = Math.round(255 * s / c); }
    x.putImageData(out, 0, 0);
    let piece = img.cv;
    const t = kind === 'bottle' ? tilt(m, w, h) : 0;
    if (Math.abs(t) > 1.5 && Math.abs(t) < 40) {
      const r = -t * Math.PI / 180, cw = Math.ceil(Math.abs(w * Math.cos(r)) + Math.abs(h * Math.sin(r))), ch = Math.ceil(Math.abs(w * Math.sin(r)) + Math.abs(h * Math.cos(r)));
      const rc = document.createElement('canvas'); rc.width = cw; rc.height = ch; const rx = rc.getContext('2d');
      rx.translate(cw / 2, ch / 2); rx.rotate(r); rx.drawImage(piece, -w / 2, -h / 2); piece = rc;
    }
    const bb = bounds(piece); if (!bb || bb.w < 8 || bb.h < 8) return null;
    const F = FRAME[kind] || FRAME.bottle, fc = document.createElement('canvas'); fc.width = F.w; fc.height = F.h; const fx = fc.getContext('2d');
    fx.imageSmoothingQuality = 'high';
    if (kind === 'shirt') { const s = Math.min(F.w * .96 / bb.w, F.h * .96 / bb.h); fx.drawImage(piece, bb.x0, bb.y0, bb.w, bb.h, (F.w - bb.w * s) / 2, F.h * .02, bb.w * s, bb.h * s); }
    else { const s = Math.min(F.w * .92 / bb.w, F.h * .97 / bb.h); fx.drawImage(piece, bb.x0, bb.y0, bb.w, bb.h, (F.w - bb.w * s) / 2, F.h * .995 - bb.h * s, bb.w * s, bb.h * s); }
    return new Promise(res => fc.toBlob(res, 'image/png'));
  };
})();
