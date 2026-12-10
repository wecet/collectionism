/* The barcode scanner: a live camera feed with a guide box. Each barcode it sees is outlined on the feed;
   once an ISBN reads cleanly (valid check digit, read twice) the frame freezes and the book pops up.
   Where the page may not open the camera, the same scanner takes a photo instead and outlines the barcode on it. */
(() => {
  const { e } = C;
  const ZX_URL = 'https://unpkg.com/@zxing/library@0.21.3/umd/index.min.js';
  let zxLoad = null;
  const loadZX = () => zxLoad ||= (window.ZXing ? Promise.resolve() : new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = ZX_URL; s.onload = res; s.onerror = () => { zxLoad = null; rej(new Error('zxing')); }; document.head.append(s);
  }));
  let native = null;
  const nativeDet = async () => {
    if (native !== null) return native;
    native = false;
    try { if ('BarcodeDetector' in window && (await window.BarcodeDetector.getSupportedFormats()).includes('ean_13')) native = new window.BarcodeDetector({ formats: ['ean_13', 'upc_a', 'ean_8'] }); } catch {}
    return native;
  };
  let zxReader = null;
  const zx = () => {
    if (zxReader) return zxReader;
    const Z = window.ZXing, hints = new Map();
    hints.set(Z.DecodeHintType.POSSIBLE_FORMATS, [Z.BarcodeFormat.EAN_13, Z.BarcodeFormat.UPC_A, Z.BarcodeFormat.EAN_8]);
    hints.set(Z.DecodeHintType.TRY_HARDER, true);
    zxReader = new Z.MultiFormatReader(); zxReader.setHints(hints);
    return zxReader;
  };
  /* An ISBN is an EAN-13 starting 978 or 979 whose check digit adds up. */
  const isIsbn = s => {
    if (!/^97[89]\d{10}$/.test(s)) return false;
    const sum = [...s.slice(0, 12)].reduce((t, c, i) => t + (+c) * (i % 2 ? 3 : 1), 0);
    return (10 - sum % 10) % 10 === +s[12];
  };
  C.isIsbn = isIsbn;

  /* Find a barcode in a canvas or image. Returns { code, pts } with pts in the source's pixels. */
  async function detect(src, w, h) {
    const det = await nativeDet();
    if (det) {
      try {
        const r = (await det.detect(src)).find(x => /^\d+$/.test(x.rawValue));
        if (r) return { code: r.rawValue, pts: r.cornerPoints?.length ? r.cornerPoints : [{ x: r.boundingBox.x, y: r.boundingBox.y }, { x: r.boundingBox.right, y: r.boundingBox.y }, { x: r.boundingBox.right, y: r.boundingBox.bottom }, { x: r.boundingBox.x, y: r.boundingBox.bottom }] };
        return null;
      } catch {}
    }
    await loadZX();
    const Z = window.ZXing;
    let cv = src;
    if (!(src instanceof HTMLCanvasElement)) { cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d').drawImage(src, 0, 0, w, h); }
    try {
      const r = zx().decode(new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.HTMLCanvasElementLuminanceSource(cv))));
      const p = r.getResultPoints().map(q => ({ x: q.getX(), y: q.getY() }));
      /* A 1-D reader finds a line across the bars: widen it into a box the height of a book barcode. */
      const xs = p.map(q => q.x), y = p.reduce((t, q) => t + q.y, 0) / p.length;
      const x0 = Math.min(...xs), x1 = Math.max(...xs), pad = (x1 - x0) * .08, bh = (x1 - x0) * .42;
      return { code: r.getText(), pts: [{ x: x0 - pad, y: y - bh / 2 }, { x: x1 + pad, y: y - bh / 2 }, { x: x1 + pad, y: y + bh / 2 }, { x: x0 - pad, y: y + bh / 2 }] };
    } catch { return null; }
  }

  /**
   * C.scanner({ title, multi, lookup, onPick, onAdd })
   * lookup(code) → { title, sub, art, owned } or null (not in the catalogue).
   * Single: the found book pops up with onPick(code) behind its button. Multi: each new book goes to onAdd(code, found) and scanning carries on.
   */
  C.scanner = ({ title = 'Scan the barcode', multi = false, lookup, onPick, onAdd, onClose, onSpines } = {}) => {
    const dlg = document.createElement('dialog');
    dlg.className = 'scanner';
    dlg.setAttribute('aria-label', title);
    dlg.innerHTML = `<div class="sc-top"><h2>${e(title)}</h2><button class="sc-x" aria-label="Close the scanner">×</button></div>
      <div class="sc-stage"><video playsinline muted aria-hidden="true"></video><img alt="" hidden><canvas class="sc-ov" aria-hidden="true"></canvas><i class="sc-line" aria-hidden="true"></i>
        <div class="sc-off" hidden><svg class="sc-cam" viewBox="0 0 48 48" aria-hidden="true"><path d="M6 15h8l3.5-5h13l3.5 5h8v24H6z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="24" cy="26" r="8" fill="none" stroke="currentColor" stroke-width="2"/></svg><p></p><label class="btn"><input type="file" accept="image/*" capture="environment" ${multi ? 'multiple' : ''}><span class="sc-take"></span></label>${onSpines ? '<button type="button" class="link sc-spines">Or photograph the spines of the whole stack at once</button>' : ''}</div>
        <div class="sc-card" role="status" aria-live="polite" hidden></div></div>
      <p class="sc-tip">Hold the barcode on the back cover inside the box.</p>${multi ? '<p class="sc-count" aria-live="polite"></p>' : ''}`;
    document.body.append(dlg);
    const stage = dlg.querySelector('.sc-stage'), video = dlg.querySelector('video'), img = dlg.querySelector('img'), ov = dlg.querySelector('.sc-ov'), card = dlg.querySelector('.sc-card'), off = dlg.querySelector('.sc-off'), tip = dlg.querySelector('.sc-tip'), ctx = ov.getContext('2d');
    const work = document.createElement('canvas'), wctx = work.getContext('2d', { willReadFrequently: true });
    let stream = null, live = false, busy = false, frozen = false, closed = false, last = null, lastCode = '', lastAt = 0, mark = null, raf = 0, added = 0;
    const seen = new Set();

    /* Geometry: the guide box in stage pixels, and the mapping from source pixels to the stage (object-fit: cover for video, contain for photos). */
    const guide = () => { const W = stage.clientWidth, H = stage.clientHeight, w = Math.min(W * .8, 440), h = w * .46; return { x: (W - w) / 2, y: (H - h) / 2 - H * .04, w, h }; };
    const mapping = (sw, sh, fit) => { const W = stage.clientWidth, H = stage.clientHeight, s = (fit === 'cover' ? Math.max : Math.min)(W / sw, H / sh); return { s, ox: (W - sw * s) / 2, oy: (H - sh * s) / 2 }; };

    const draw = () => {
      const W = stage.clientWidth, H = stage.clientHeight, d = devicePixelRatio || 1;
      if (ov.width !== Math.round(W * d) || ov.height !== Math.round(H * d)) { ov.width = Math.round(W * d); ov.height = Math.round(H * d); }
      ctx.setTransform(d, 0, 0, d, 0, 0); ctx.clearRect(0, 0, W, H);
      const g = guide();
      /* Dim everything outside the box, then brass corners: on the live feed, and as a viewfinder while a photo is awaited. */
      if (live || (!img.src || img.hidden) && !frozen) {
      ctx.fillStyle = 'rgba(5,8,6,.58)'; ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.roundRect?.(g.x, g.y, g.w, g.h, 6) ?? ctx.rect(g.x, g.y, g.w, g.h); ctx.fill('evenodd');
      const c = 22; ctx.strokeStyle = mark?.ok ? '#8fd19e' : '#d9b46a'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      [[g.x, g.y, 1, 1], [g.x + g.w, g.y, -1, 1], [g.x + g.w, g.y + g.h, -1, -1], [g.x, g.y + g.h, 1, -1]].forEach(([x, y, sx, sy]) => { ctx.beginPath(); ctx.moveTo(x, y + c * sy); ctx.lineTo(x, y); ctx.lineTo(x + c * sx, y); ctx.stroke(); });
      }
      /* The barcode it found, outlined where it sits on the feed, with the digits it read. */
      if (mark && (frozen || performance.now() - mark.t < 450)) {
        const ok = mark.ok; ctx.beginPath(); mark.pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.closePath();
        ctx.fillStyle = ok ? 'rgba(143,209,158,.18)' : 'rgba(217,180,106,.14)'; ctx.fill(); ctx.strokeStyle = ok ? '#8fd19e' : '#d9b46a'; ctx.lineWidth = 2.5; ctx.stroke();
        const top = Math.min(...mark.pts.map(p => p.y)), mid = mark.pts.reduce((t, p) => t + p.x, 0) / mark.pts.length;
        ctx.font = '600 13px Jost, system-ui, sans-serif'; const label = ok ? `ISBN ${mark.code}` : mark.code, tw = ctx.measureText(label).width + 16;
        const lx = Math.max(4, Math.min(W - tw - 4, mid - tw / 2)), ly = Math.max(4, top - 30);
        ctx.fillStyle = ok ? '#8fd19e' : '#d9b46a'; ctx.beginPath(); ctx.roundRect?.(lx, ly, tw, 22, 3) ?? ctx.rect(lx, ly, tw, 22); ctx.fill();
        ctx.fillStyle = '#0b100d'; ctx.textBaseline = 'middle'; ctx.fillText(label, lx + 8, ly + 11.5);
      }
      if (!closed) raf = requestAnimationFrame(draw);
    };

    const setMark = (hit, sw, sh, fit, ox0 = 0, oy0 = 0, ok = false) => {
      const m = mapping(sw, sh, fit);
      mark = { code: hit.code, ok, t: performance.now(), pts: hit.pts.map(p => ({ x: (p.x + ox0) * m.s + m.ox, y: (p.y + oy0) * m.s + m.oy })) };
    };

    /* Live: read the part of the frame under the guide box (with a margin), several times a second. */
    const tick = async () => {
      if (closed || !live) return;
      if (!frozen && !busy && video.readyState >= 2) {
        busy = true;
        try {
          const vw = video.videoWidth, vh = video.videoHeight, m = mapping(vw, vh, 'cover'), g = guide();
          const sx = Math.max(0, (g.x - g.w * .15 - m.ox) / m.s), sy = Math.max(0, (g.y - g.h * .5 - m.oy) / m.s);
          const sw = Math.min(vw - sx, g.w * 1.3 / m.s), sh = Math.min(vh - sy, g.h * 2 / m.s);
          const k = Math.min(1, 900 / sw); work.width = Math.round(sw * k); work.height = Math.round(sh * k);
          wctx.drawImage(video, sx, sy, sw, sh, 0, 0, work.width, work.height);
          const hit = await detect(work, work.width, work.height);
          if (hit && !frozen) {
            const scaled = { code: hit.code, pts: hit.pts.map(p => ({ x: p.x / k, y: p.y / k })) };
            const valid = isIsbn(hit.code);
            const again = valid && hit.code === lastCode && performance.now() - lastAt < 1500;
            lastCode = hit.code; lastAt = performance.now();
            setMark(scaled, vw, vh, 'cover', sx, sy, again);
            if (again && !(multi && seen.has(hit.code))) found(hit.code);
            else if (!valid) tip.textContent = 'That barcode is not an ISBN. Books carry theirs on the back, starting 978 or 979.';
          }
        } catch {}
        busy = false;
      }
      setTimeout(tick, 120);
    };

    const resume = () => {
      frozen = false; mark = null; card.hidden = true; card.innerHTML = ''; card.classList.remove('up'); lastCode = '';
      stage.classList.remove('hit');
      if (live) { video.play().catch(() => {}); tip.textContent = 'Hold the barcode on the back cover inside the box.'; }
      else {
        img.hidden = true; img.removeAttribute('src'); photoMode();
        /* photo by photo through a stack: one tap per book */
        if (multi && seen.size) { off.querySelector('.sc-take').textContent = 'Take the next photo'; off.querySelector('p').textContent = `${C.plural(added, 'book')} so far. Photograph the next barcode, or close the scanner when the stack is done.`; }
      }
    };

    /* A clean read: freeze, outline in green, then pop up the book. */
    async function found(code) {
      frozen = true; stage.classList.add('hit');
      if (live) video.pause();
      C.sfx('clink');
      tip.textContent = `Read ISBN ${code}. Looking it up…`;
      let info = null; try { info = await lookup(code); } catch {}
      if (closed) return;
      if (multi) {
        seen.add(code);
        if (info) { added++; onAdd?.(code, info); }
        else onAdd?.(code, null);
        card.innerHTML = popup(code, info, true); card.hidden = false; place();
        const n = dlg.querySelector('.sc-count'); if (n) n.textContent = `${C.plural(added, 'book')} found so far. Close the scanner when the stack is done.`;
        setTimeout(() => { if (!closed && frozen) resume(); }, info ? 1500 : 2400);
        return;
      }
      card.innerHTML = popup(code, info, false); card.hidden = false; place();
      tip.textContent = info ? 'Found it.' : 'Read the barcode, but the catalogue does not hold that ISBN.';
      card.querySelector('[data-take]')?.focus();
      card.querySelector('[data-take]')?.addEventListener('click', () => { close(); onPick?.(code, info); });
      card.querySelector('[data-again]')?.addEventListener('click', resume);
    }
    /* Keep the pop-up clear of the outlined barcode: below it if there is room, otherwise above. */
    const place = () => {
      card.classList.remove('up');
      if (!mark) return;
      const ys = mark.pts.map(p => p.y), H = stage.clientHeight;
      if (Math.max(...ys) + 34 > H - card.offsetHeight - 12) card.classList.add('up');
    };
    const popup = (code, info, quick) => info
      ? `<div class="sc-book"><span class="bcover">${info.art || ''}</span><p><small>${info.owned ? 'Already on your shelf' : quick ? 'Added to the stack' : 'Found it'}</small><b>${e(info.title)}</b><span>${e(info.sub || '')}</span><em>ISBN ${e(code)}</em></p></div>
        ${quick ? '' : `<div class="sc-acts"><button class="btn ghost" data-again>Scan another</button><button class="btn" data-take>${info.owned ? 'Add another copy' : 'Add this book'}</button></div>`}`
      : `<div class="sc-book"><span class="bcover blank"></span><p><small>Not in the catalogue</small><b>ISBN ${e(code)}</b><span>${quick ? 'It will wait in the list for you to look up.' : 'Claude can look it up for you.'}</span></p></div>
        ${quick ? '' : '<div class="sc-acts"><button class="btn ghost" data-again>Scan another</button><button class="btn" data-take>Ask Claude</button></div>'}`;

    /* Photo mode, where the page may not open a live feed (as inside claude.ai): the phone's own camera takes one shot,
       or on a computer a photo is chosen or dropped here, and the barcode is read and outlined on it just the same. */
    const phone = matchMedia('(pointer: coarse)').matches;
    const photoMode = () => {
      live = false; video.hidden = true; off.hidden = false; stage.classList.add('still');
      off.querySelector('p').textContent = phone ? 'Photograph the barcode on the back cover, close up and flat on. It is read straight from the shot.' : 'Choose or drop a photo of the barcode on the back cover. It is read straight from the photo.';
      off.querySelector('.sc-take').textContent = phone ? 'Open the camera' : 'Choose a photo';
      tip.textContent = phone ? 'The book pops up as soon as the barcode is read.' : 'Drop a photo anywhere on the dark area, or choose one.';
    };
    stage.addEventListener('dragover', ev => { if (!live) { ev.preventDefault(); stage.classList.add('drop'); } });
    stage.addEventListener('dragleave', () => stage.classList.remove('drop'));
    stage.addEventListener('drop', ev => {
      if (live) return; ev.preventDefault(); stage.classList.remove('drop');
      const files = [...(ev.dataTransfer?.files || [])].filter(f => f.type.startsWith('image/')); if (!files.length) return;
      const input = off.querySelector('input'), dt = new DataTransfer(); files.forEach(f => dt.items.add(f)); input.files = dt.files; input.dispatchEvent(new Event('change'));
    });
    off.querySelector('input').addEventListener('change', async ev => {
      const files = [...ev.target.files]; ev.target.value = '';
      for (const f of files) {
        if (closed) return;
        let im; try { im = await C.loadImage(f); } catch { continue; }
        img.src = im.src; img.hidden = false; off.hidden = true; mark = null;
        tip.textContent = 'Reading the barcode…';
        const k = Math.min(1, 1600 / Math.max(im.naturalWidth, im.naturalHeight)), w = Math.round(im.naturalWidth * k), h = Math.round(im.naturalHeight * k);
        let hit = null; try { hit = await detect(im, w, h); } catch {}
        if (hit && !(await nativeDet())) hit = { code: hit.code, pts: hit.pts.map(p => ({ x: p.x / k, y: p.y / k })) };
        if (!hit) { tip.textContent = 'No barcode in that photo. Try again closer, flat on and in good light.'; off.hidden = false; img.hidden = true; img.removeAttribute('src'); continue; }
        const ok = isIsbn(hit.code);
        setMark(hit, im.naturalWidth, im.naturalHeight, 'contain', 0, 0, ok);
        if (!ok) { frozen = true; tip.textContent = 'That barcode is not an ISBN. Books carry theirs on the back, starting 978 or 979.'; setTimeout(() => { if (!closed) resume(); }, 2200); continue; }
        if (multi && seen.has(hit.code)) { tip.textContent = 'That one is already in the list.'; continue; }
        await found(hit.code);
        if (multi && files.length > 1) await new Promise(r => setTimeout(r, 1600));
      }
    });

    function close() {
      if (closed) return; closed = true; cancelAnimationFrame(raf);
      stream?.getTracks().forEach(t => t.stop());
      if (dlg.open) dlg.close(); dlg.remove(); onClose?.();
    }
    dlg.querySelector('.sc-x').onclick = close;
    dlg.querySelector('.sc-spines')?.addEventListener('click', () => { close(); onSpines(); });
    dlg.addEventListener('cancel', ev => { ev.preventDefault(); close(); });
    dlg.showModal();
    raf = requestAnimationFrame(draw);

    /* A page in a frame that may not use the camera (claude.ai's) goes straight to photo mode, and on a phone opens the camera at once. */
    const policy = document.permissionsPolicy || document.featurePolicy;
    let blocked = false; try { blocked = policy?.allowsFeature?.('camera') === false; } catch {}
    if (blocked || !navigator.mediaDevices?.getUserMedia) {
      photoMode();
      if (phone) try { off.querySelector('input').click(); } catch {}
      return { close };
    }
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
        if (closed) { stream.getTracks().forEach(t => t.stop()); return; }
        /* Focus close up where the camera allows it. */
        try { const t = stream.getVideoTracks()[0], cap = t.getCapabilities?.(); if (cap?.focusMode?.includes('continuous')) await t.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }); } catch {}
        video.srcObject = stream; await video.play(); live = true;
        if (!(await nativeDet())) loadZX().catch(() => {});
        tick();
      } catch (err) {
        photoMode();
      }
    })();
    return { close };
  };
})();
