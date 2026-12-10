/* The ledgers: the study desk where the collection is totted up. Cream ledger pages with bars ruled in ink —
   reading by year, records by decade, countries by year, the authors and labels you keep coming back to —
   and, each December, the year in review. */
(() => {
  const { e, $ } = C;
  const yr = s => String(s || '').slice(0, 4);
  const count = (arr, f) => { const m = new Map(); arr.forEach(x => { const k = f(x); if (k) m.set(k, (m.get(k) || 0) + 1); }); return m; };
  /* One ruled list: a label, a bar in ink, the figure. */
  const bars = (rows, { unit = '', max = null, empty = 'Nothing to count yet.' } = {}) => {
    if (!rows.length) return `<p class="lnone">${e(empty)}</p>`;
    const top = max || Math.max(...rows.map(r => r[1]), 1);
    return `<ol class="lbars">${rows.map(([k, v, sub]) => `<li><span class="lk">${e(k)}</span><span class="lb"><i style="width:${Math.max(2, v / top * 100).toFixed(1)}%"></i></span><span class="lv">${e(v)}${unit}</span>${sub ? `<small>${e(sub)}</small>` : ''}</li>`).join('')}</ol>`;
  };
  const page = (title, sub, body, wide = false) => `<article class="lpage${wide ? ' wide' : ''}"><header><h2>${title}</h2>${sub ? `<p>${e(sub)}</p>` : ''}</header>${body}</article>`;

  function render() {
    const books = C.list('book'), recs = C.list('vinyl'), trips = C.list('trip'), bottles = C.list('whiskey'), kits = C.list('kit');
    const now = new Date().getFullYear(), years = Array.from({ length: 8 }, (_, i) => String(now - 7 + i));
    $('#le-sub').textContent = `${C.plural(books.length + recs.length + bottles.length + kits.length, 'thing')} kept · ${C.plural(new Set(trips.map(t => t.country)).size, 'country', 'countries')}`;
    const read = count(books.filter(b => b.finished), b => yr(b.finished)), addedB = count(books, b => yr(b.added));
    const firstVisit = new Map(); [...trips].sort((a, b) => String(a.date).localeCompare(String(b.date))).forEach(t => { if (!firstVisit.has(t.country)) firstVisit.set(t.country, yr(t.date)); });
    const newC = count([...firstVisit.values()].map(y => ({ y })), x => x.y), visits = count(trips, t => yr(t.date));
    const decades = count(recs.filter(r => r.year), r => `${Math.floor(r.year / 10) * 10}s`);
    const authors = [...count(books, b => b.author)].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 6);
    const labels = [...count(recs.filter(r => r.label), r => r.label)].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 6);
    const played = recs.filter(r => r.plays?.length).sort((a, b) => b.plays.length - a.plays.length).slice(0, 6);
    const rooms = [['Bottles', bottles.length], ['Records', recs.length], ['Books', books.length], ['Countries', firstVisit.size], ['Kits', kits.length]].filter(r => r[1]);
    const goal = +(C.meta().readingGoal?.[now] || 0), readNow = read.get(String(now)) || 0;
    $('#desk').innerHTML = !rooms.length ? `<p class="empty">The ledgers are blank. They fill themselves as the collection grows.</p>` : [
      page('Reading', goal ? `${readNow} of ${goal} this year` : 'Books finished each year', bars(years.map(y => [y, read.get(y) || 0, addedB.get(y) ? `${addedB.get(y)} added` : '']).filter((r, i, a) => r[1] || r[2] || i === a.length - 1), { empty: 'No finished dates yet. Mark a book as finished to start the count.' })),
      page('Travel', 'New countries, and every visit, by year', bars(years.map(y => [y, visits.get(y) || 0, newC.get(y) ? `${C.plural(newC.get(y), 'new country', 'new countries')}` : '']).filter(r => r[1]), { empty: 'No visits logged yet.' })),
      page('Records by decade', 'When the music was made', bars([...decades].sort((a, b) => a[0].localeCompare(b[0])), { empty: 'No records with a year yet.' })),
      page('Most played', 'Wearing in the sleeves', bars(played.map(r => [r.title, r.plays.length, r.artist]), { empty: 'Nothing played yet. Put a record on from its page.' })),
      page('Authors', 'The ones you keep coming back to', bars(authors, { empty: 'No books yet.' })),
      page('Labels', 'Who pressed the records', bars(labels, { empty: 'No labels recorded yet.' })),
      page('The whole house', 'Everything kept, room by room', bars(rooms), true),
    ].join('');
    $('#le-year').hidden = !rooms.length;
  }

  /* ---------- the year in review ---------- */
  function yearData(y) {
    y = String(y);
    const books = C.list('book'), recs = C.list('vinyl'), trips = C.list('trip').filter(t => yr(t.date) === y);
    const before = new Set(C.list('trip').filter(t => yr(t.date) < y).map(t => t.country));
    const finished = books.filter(b => yr(b.finished) === y), plays = recs.flatMap(r => (r.plays || []).filter(p => yr(p) === y).map(() => r));
    const top = [...count(plays, r => r.id)].sort((a, b) => b[1] - a[1])[0];
    const pages = finished.reduce((n, b) => n + (+b.pages || 0), 0);
    return {
      y, finished, pages, best: finished.filter(b => b.rating === 5)[0] || finished[0],
      countries: [...new Set(trips.map(t => t.name))], fresh: [...new Set(trips.filter(t => !before.has(t.country)).map(t => t.name))], trips,
      places: C.list('place').filter(p => p.visits.some(v => trips.some(t => t.id === v.trip))),
      recsAdded: recs.filter(r => yr(r.added) === y), plays: plays.length, topRec: top ? [C.get(top[0]), top[1]] : null,
      bottles: C.list('whiskey').filter(w => yr(w.added) === y), kits: C.list('kit').filter(k => yr(k.added) === y), booksAdded: books.filter(b => yr(b.added) === y),
    };
  }
  function card(d) {
    const line = (n, what, rest = '') => n ? `<li><b>${n}</b><span>${what}${rest ? `<small>${rest}</small>` : ''}</span></li>` : '';
    return `<div class="yir" id="yir"><p class="yk">Collectionism</p><h2>${e(d.y)}<em>in review</em></h2><ul>
      ${line(d.finished.length, d.finished.length === 1 ? 'book finished' : 'books finished', [d.pages && `${d.pages.toLocaleString()} pages`, d.best && `best: ${e(d.best.title)}`].filter(Boolean).join(' · '))}
      ${line(d.countries.length, d.countries.length === 1 ? 'country visited' : 'countries visited', [d.fresh.length && `${d.fresh.length} for the first time`, d.places.length && C.plural(d.places.length, 'place')].filter(Boolean).join(' · ') || e(d.countries.join(', ')))}
      ${line(d.plays, d.plays === 1 ? 'record played' : 'records played', d.topRec ? `most: ${e(d.topRec[0]?.title || '')}, ${C.plural(d.topRec[1], 'time')}` : '')}
      ${line(d.recsAdded.length, d.recsAdded.length === 1 ? 'record added' : 'records added')}
      ${line(d.booksAdded.length, d.booksAdded.length === 1 ? 'book shelved' : 'books shelved')}
      ${line(d.bottles.length, d.bottles.length === 1 ? 'bottle added' : 'bottles added')}
      ${line(d.kits.length, d.kits.length === 1 ? 'kit hung' : 'kits hung')}
      </ul>${d.countries.length ? `<p class="yplaces">${e(d.countries.join(' · '))}</p>` : ''}</div>`;
  }
  /* The card as a picture: drawn on a canvas so it can be saved and sent. */
  async function toImage(d) {
    await document.fonts?.ready;
    const W = 1080, H = 1350, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d');
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#13201a'); bg.addColorStop(1, '#0a110d'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#c9a25a'; g.lineWidth = 2; g.strokeRect(48, 48, W - 96, H - 96); g.globalAlpha = .4; g.strokeRect(62, 62, W - 124, H - 124); g.globalAlpha = 1;
    g.fillStyle = '#a39a85'; g.font = '500 24px Jost, sans-serif'; g.textAlign = 'center'; g.fillText('C O L L E C T I O N I S M', W / 2, 150);
    g.fillStyle = '#ece3cf'; g.font = '500 210px "Cormorant Garamond", serif'; g.fillText(d.y, W / 2, 380);
    g.fillStyle = '#e3c67e'; g.font = 'italic 400 64px "Cormorant Garamond", serif'; g.fillText('in review', W / 2, 460);
    const rows = [[d.finished.length, 'books finished'], [d.countries.length, 'countries visited'], [d.plays, 'records played'], [d.recsAdded.length, 'records added'], [d.booksAdded.length, 'books shelved'], [d.bottles.length, 'bottles added'], [d.kits.length, 'kits hung']].filter(r => r[0]).slice(0, 6);
    let yy = 590; g.textAlign = 'left';
    rows.forEach(([n, what]) => {
      g.fillStyle = '#e3c67e'; g.font = '500 92px "Cormorant Garamond", serif'; g.textAlign = 'right'; g.fillText(String(n), 400, yy);
      g.fillStyle = '#ece3cf'; g.font = 'italic 400 54px "Cormorant Garamond", serif'; g.textAlign = 'left'; g.fillText(what, 440, yy - 6);
      g.strokeStyle = 'rgba(201,162,90,.25)'; g.lineWidth = 1; g.beginPath(); g.moveTo(140, yy + 34); g.lineTo(W - 140, yy + 34); g.stroke();
      yy += 112;
    });
    if (d.countries.length) { g.fillStyle = '#a39a85'; g.font = '400 30px Jost, sans-serif'; g.textAlign = 'center'; g.fillText(d.countries.slice(0, 6).join('  ·  '), W / 2, H - 120); }
    return cv.toDataURL('image/png');
  }
  C.yearInReview = (y = new Date().getFullYear()) => {
    const years = [...new Set([...C.list('book').flatMap(b => [yr(b.finished), yr(b.added)]), ...C.list('trip').map(t => yr(t.date)), ...C.list('vinyl').flatMap(r => [yr(r.added), ...(r.plays || []).map(yr)])].filter(Boolean))].sort().reverse();
    if (!years.includes(String(y))) years.unshift(String(y));
    const b = C.open(`${C.head('Year in review', 'The collection, one year at a time.')}<label class="sel"><span>Year</span><select id="yy">${years.map(x => `<option${x === String(y) ? ' selected' : ''}>${x}</option>`).join('')}</select></label>
      <div id="yc"></div><div class="actions"><button class="btn ghost" data-img>Make it a picture</button></div><div id="yimg"></div>`);
    const draw = () => { b.querySelector('#yc').innerHTML = card(yearData(b.querySelector('#yy').value)); b.querySelector('#yimg').innerHTML = ''; };
    b.querySelector('#yy').onchange = draw; draw();
    b.querySelector('[data-img]').onclick = async () => {
      const url = await toImage(yearData(b.querySelector('#yy').value)), name = `collectionism-${b.querySelector('#yy').value}.png`;
      b.querySelector('#yimg').innerHTML = `<p class="fine">Here it is as a picture. Save it with the link, or right-click (long-press on a phone) to save or share.</p><img class="yirimg" src="${url}" alt="The year in review as a picture"><p><a class="link" href="${url}" download="${name}">Save the picture</a></p>`;
    };
  };
  $('#le-year').onclick = () => C.yearInReview();
  C.mod.ledgers = { render, show: render };
})();
