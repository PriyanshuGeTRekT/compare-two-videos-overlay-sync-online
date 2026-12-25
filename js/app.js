/* MoveGhost: the page. */
(function () {
  'use strict';
  const E = window.MG, $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], app = $('#app'), box = $('#stagebox'), glc = $('#gl'), ink = $('#ink'), ig = ink.getContext('2d');
  const CA = '#22e6ff', CB = '#ff5a48', small = matchMedia('(max-width:860px)');
  const store = { get(k, d) { try { const v = JSON.parse(localStorage.getItem('moveghost.' + k)); return v && typeof v === 'object' && !Array.isArray(v) ? v : d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('moveghost.' + k, JSON.stringify(v)); } catch (e) { /* private mode: nothing is remembered */ } } };
  let stage = null, why = 'This browser has no WebGL 2, which MoveGhost needs to lay the clips over each other. Try a current Chrome, Edge, Firefox or Safari.';
  try { stage = window.MGStage(glc); } catch (e) { why = 'The graphics part could not start: ' + e.message; }

  const S = Object.assign({ mode: 'ghost', style: 'body', mix: .5, wipe: 0, back: .42, trail: .6, sens: 50, speed: .5, loopOn: true, sync: 'mark', ink: '#ffffff' }, store.get('settings', {}));
  S.sync = 'mark'; S.wipe = 0; S.mix = .5;
  { const num = (k, lo, hi, d) => { S[k] = Number.isFinite(S[k]) ? E.clamp(S[k], lo, hi) : d; }, one = (k, l, d) => { if (!l.includes(S[k])) S[k] = d; }; num('speed', .1, 1, .5); num('back', 0, 1, .42); num('trail', 0, 1, .6); num('sens', 1, 100, 50); one('mode', ['side', 'ghost', 'wipe', 'diff'], 'ghost'); one('style', ['body', 'whole', 'true'], 'body'); one('ink', ['#ffffff', '#ffe45c', '#7dff9b', '#c9a2ff'], '#ffffff'); S.loopOn = S.loopOn !== false; }
  const clips = { a: null, b: null };
  let T = 0, playing = false, holding = false, fit = { ...E.FIT0 }, shapes = [], loop = { lo: -1, hi: 1 }, mark = null, tool = 'look', tab = 'fit', sel = -1, view = { z: 1, x: 0, y: 0 }, demoKey = null, dirty = true, uiDirty = true, exporting = null, word = 'the moment', whint = '';
  let base = 0, t0 = 0, token = 0, bins = [], binT = [], binDone = 0, scanAt = 0, lastSteer = 0, needTrail = false;
  const hist = E.History(80), LAT = .075;

  /* ---------- small helpers ---------- */
  let toastT; function toast(m, bad) { const t = $('#toast'); t.textContent = m; t.className = 'on' + (bad ? ' bad' : ''); clearTimeout(toastT); toastT = setTimeout(() => t.className = '', bad ? 7000 : 2600); }
  const draw = () => { dirty = true; }, ui = () => { uiDirty = true; dirty = true; };
  const A = () => clips.a, B = () => clips.b, two = () => !!(clips.a && clips.b), isVid = () => !!((clips.a && clips.a.kind === 'video') || (clips.b && clips.b.kind === 'video'));
  const bClock = () => (S.sync === 'start' && two() ? E.startTogether(A(), B()) : B());
  const NIL = { dur: 0, fps: 30, mark: 0, k: 1 }, R = () => { const a = A() || B() || NIL, b = A() && B() ? bClock() : null; return E.ranges(a, b); };
  const grid = () => E.gridFps(A() || B(), two() ? B() : null);
  const tA = t => E.clipTime(A(), t), tB = t => E.clipTime(bClock(), t);
  const snapState = () => ({ ma: A() && A().mark, mb: B() && B().mark, kb: B() ? B().k : 1, fit: { ...fit }, shapes: shapes.map(s => ({ ...s })), loop: { ...loop } });
  const remember = () => hist.push(snapState());
  function restore(s) { if (!s) return; if (A()) A().mark = s.ma; if (B()) { B().mark = s.mb; B().k = s.kb; } fit = s.fit; shapes = s.shapes; loop = s.loop; sel = -1; changed(); go(E.clamp(T, R().both.min, R().both.max)); }
  const boxes = () => { const a = A() ? A().aspect : B() ? B().aspect : 16 / 9; return { asp: a, a: { w: a, h: 1 }, b: B() ? E.boxOf(B().aspect, a) : { w: a, h: 1 } }; };
  function mats() { const q = boxes(), ma = E.matrix(q.a, E.FIT0), mb = E.matrix(q.b, fit); return { ...q, ma, mb, ia: E.invert(ma), ib: E.invert(mb) }; }
  function save() {
    store.set('settings', { mode: S.mode, style: S.style, back: S.back, trail: S.trail, sens: S.sens, speed: S.speed, loopOn: S.loopOn, ink: S.ink });
    if (two() && A().key && B().key) { const all = store.get('pairs', {}); all[A().key + '#' + B().key] = { at: Date.now(), ma: A().mark, mb: B().mark, kb: B().k, fit, shapes, loop, style: S.style }; const ks = Object.keys(all).sort((x, y) => all[y].at - all[x].at); ks.slice(24).forEach(k => delete all[k]); store.set('pairs', all); }
  }
  let saveT; function changed() { resetGap(); ui(); clearTimeout(saveT); saveT = setTimeout(save, 400); }

  /* ---------- time ---------- */
  const bounds = () => { const r = R().both; if (!S.loopOn || mark) return [r.min, r.max]; const lo = E.clamp(loop.lo, r.min, r.max), hi = E.clamp(loop.hi, lo, r.max); return hi - lo < .04 ? [r.min, r.max] : [lo, hi]; };
  let seekJob = null;
  function go(t, soft) {                                           // stop and show time t
    if (playing) stop(true); T = E.toGrid(E.clamp(t, R().both.min, R().both.max), grid()); const r = R().both; if (T < r.min) T += 1 / grid(); if (T > r.max) T -= 1 / grid();
    uiDirty = true; return showT(soft);
  }
  function showT() {
    if (!isVid()) { dirty = true; needTrail = performance.now() + 140; return Promise.resolve(); }
    const jobs = []; if (A()) jobs.push(A().seek(tA(T))); if (B()) jobs.push(B().seek(tB(T))); seekJob = Promise.all(jobs).then(() => { dirty = true; }); return seekJob;
  }
  async function play() {
    if (playing || mark || !A() && !B()) return; const [lo, hi] = bounds(); if (T >= hi - .6 / grid() || T < lo - 1e-3) T = lo; playing = true; app.classList.add('playing'); uiDirty = true; await run();
  }
  /* start both clips from T; the shared clock starts when both really move */
  async function run() {
    const me = ++token; holding = true;
    if (isVid()) {
      const list = [[A(), tA], [B(), tB]].filter(x => x[0]); await Promise.all(list.map(([c, f]) => c.seek(f(T)))); if (me !== token) return; pose(T); pairT = T; pairAt = performance.now(); dirty = true;
      try { await Promise.all(list.map(([c]) => c.play(S.speed * c.k))); } catch (e) { if (me === token) { stop(); toast('The browser stopped the playback. Press play again.', true); } return; }
      if (me !== token) return;
    }
    base = T; t0 = pairAt = performance.now() + (isVid() ? LAT * 1000 : 0); holding = false;
  }
  function stop(quiet) { if (!playing) return; playing = false; holding = false; token++; for (const c of [A(), B()]) if (c) c.pause(); app.classList.remove('playing'); T = E.toGrid(T, grid()); if (!quiet) { showT(); needTrail = 0; } uiDirty = true; }
  const toggle = () => (playing ? stop() : play());
  function rebase() { if (playing && !holding) { base = T; t0 = performance.now(); for (const c of [A(), B()]) if (c) c.rate(S.speed * c.k); } }
  function advance(now) {
    if (!playing || holding) return; const [lo, hi] = bounds(); let t = Math.max(base, base + ((now - t0) / 1000) * S.speed);
    if (isVid()) {                                                 // never run ahead of the pictures: both clips wait for the slower one
      let most = Infinity; for (const c of [A(), B()]) if (c && !c.el.ended) most = Math.min(most, E.sharedTime(c === B() ? bClock() : c, c.latest + 1 / c.fps) - 2e-4);
      if (t > most) { t = Math.max(T, most); base = t; t0 = now; }
    }
    if (t >= hi) {
      if (exporting) { T = hi; exporting.end(); return; }
      if (!S.loopOn) { T = hi; stop(); return; }
      if (isVid()) { T = lo; run(); return; }
      t = E.wrap(t, lo, hi); base = t; t0 = now; loops++;
    }
    if (t !== T) { T = t; dirty = true; uiDirty = true; }
    if (isVid() && now - lastSteer > 110) { lastSteer = now; for (const [c, f] of [[A(), tA], [B(), tB]]) if (c && !c.el.ended && !c.el.seeking) { const want = f(T + LAT * S.speed); if (want < c.dur - .05) c.rate(E.steer(S.speed * c.k, c.el.currentTime - want)); } }
  }
  let loops = 0;
  function step(n) { if (mark) { mark.t = E.midOf(E.clamp(E.frameOf(mark.t, mark.c.fps) + n, 0, E.frameOf(mark.c.dur - 1e-3, mark.c.fps)), mark.c.fps); showMark(); return; } if (playing) stop(true); go(E.stepT(T, n, grid(), R().both)); }

  /* ---------- how far apart are the bodies ---------- */
  function resetGap() { if (!two()) { bins = []; return; } const r = R().both, n = E.clamp(Math.ceil((r.max - r.min) * 30), 2, 600); bins = new Array(n).fill(null); binT = bins.map((_, i) => r.min + ((i + .5) / n) * (r.max - r.min)); binDone = 0; scanAt = performance.now() + 500; }
  const binOf = t => { const r = R().both; return E.clamp(Math.floor(((t - r.min) / Math.max(1e-6, r.max - r.min)) * bins.length), 0, bins.length - 1); };
  function measure(t) { if (!bins.length || !A().layer.plate || !B().layer.plate) return; const i = binOf(t); if (bins[i] != null) return; const m = mats(), p = stage.readPair(A().layer, B().layer, m.ia, m.ib, m.asp * 1.0, 96); bins[i] = E.gap(p.a, p.b); binDone++; uiDirty = true; }
  function scan() {                                                // examples: measure the whole curve while nothing else happens
    if (!two() || isVid() || mark || exporting || binDone >= bins.length || performance.now() < scanAt || dragging) return; let n = playing ? 1 : 4; const lay = [A(), B()];
    for (let i = 0; i < bins.length && n; i++) if (bins[i] == null) { lay[0].show(tA(binT[i])); lay[1].show(tB(binT[i])); measure(binT[i]); n--; }
    lay[0].show(tA(T)); lay[1].show(tB(T));
  }
  function worst() { let k = -1, [lo, hi] = [E.clamp(loop.lo, R().both.min, R().both.max), E.clamp(loop.hi, R().both.min, R().both.max)]; bins.forEach((v, i) => { if (v != null && binT[i] >= lo && binT[i] <= hi && (k < 0 || v > bins[k])) k = i; }); return k; }

  /* ---------- picture ---------- */
  let dpr = 1;
  function resize() {
    const n = $('#stagebox'); if (small.matches) { const q = boxes(), w = innerWidth, side = S.mode === 'side' && !mark && q.asp > 1.05 ? 2 : 1; n.style.setProperty('--sh', Math.round(E.clamp((w / q.asp) * side + 44, 236, innerHeight * .54)) + 'px'); }
    if (exporting) return; dpr = Math.min(2, devicePixelRatio || 1); const r = n.getBoundingClientRect(), w = Math.max(2, Math.round(r.width * dpr)), h = Math.max(2, Math.round(r.height * dpr));
    if (glc.width !== w || glc.height !== h) { glc.width = ink.width = w; glc.height = ink.height = h; } const wc = $('#wheel'), wr = wc.getBoundingClientRect(); wc.width = Math.round(wr.width * dpr); wc.height = Math.round(wr.height * dpr); const cv = $('#curve'), cr = cv.getBoundingClientRect(); if (cr.width > 1) { cv.width = Math.round(cr.width * dpr); cv.height = Math.round(cr.height * dpr); } ui();
  }
  function cells(w, h, clean) {
    const q = boxes(), pad = clean ? 0 : (small.matches ? 6 : 16) * dpr, top = clean ? 0 : (small.matches ? 40 : 62) * dpr, z = view.z, mk = (x, y, cw, ch, mode) => { const tp = y > 0 ? pad : top, s = Math.min((cw - 2 * pad) / q.asp, ch - pad - tp) * z, oy = y + (tp - pad) / 2; return { x: Math.round(x), y: Math.round(y), w: Math.round(cw), h: Math.round(ch), mode, s, world: [view.x - cw / 2 / s, view.y - (ch / 2 + (oy - y)) / s, 1 / s, 1 / s] }; };
    if (mark) return [mk(0, 0, w, h, mark.which === 'a' ? 3 : 4)];
    if (S.mode === 'side' || !two()) {
      const across = Math.min((w / 2 - 2 * pad) / q.asp, h - pad - top), down = Math.min((w - 2 * pad) / q.asp, (h - 3 * pad - top) / 2);
      if (clean ? q.asp < 1.05 || !clean.stack : across >= down) return [mk(0, 0, w / 2, h, 3), mk(w / 2, 0, w / 2, h, 4)]; const cut = Math.round((h + top - pad) / 2); return [mk(0, 0, w, cut, 3), mk(0, cut, w, h - cut, 4)];   // clip A gives room to the name tags: both pictures stay the same size
    }
    return [mk(0, 0, w, h, { ghost: 0, wipe: 1, diff: 2 }[S.mode])];
  }
  const toPx = (c, x, y) => [c.x + (x - c.world[0]) * c.s, c.y + (y - c.world[1]) * c.s], toWorld = (c, x, y) => [c.world[0] + (x - c.x) / c.s, c.world[1] + (y - c.y) / c.s];
  let cur = [];
  const viewOf = m => ({ ia: mark ? E.invert(E.matrix(mark.which === 'b' ? m.b : m.a, E.FIT0)) : m.ia, ib: mark ? E.invert(E.matrix(m.b, E.FIT0)) : m.ib, asp: m.asp, style: { body: 0, whole: 1, true: 2 }[S.style], darkA: A() && A().dark, darkB: B() && B().dark, mix: S.mix, wipe: S.wipe, back: Math.min(1.3, S.back * (isVid() && !(A() && A().own && B() && B().own) ? 1.9 : 1)), trail: S.style === 'whole' ? 0 : S.trail });
  function pose(t) {                                               // both clips at time t; leaves the trail outlines
    if (A()) { if (A().kind === 'demo' || playing) A().show(tA(t)); A().layer.stamp(t, .06, .9); } if (B()) { if (B().kind === 'demo' || playing) B().show(tB(t)); B().layer.stamp(t, .06, .9); }
  }
  /* playing files: only show pairs in which both pictures are really there. A device that cannot keep up shows the last good pair,
     and when that takes too long both clips stop, go to the same time and start again together: never two pictures that do not belong together */
  let pairT = null, pairAt = 0;
  function posePlaying() {
    const now = performance.now(), sets = [[A(), tA], [B(), tB]].filter(x => x[0]).map(([c, f]) => ({ ring: c.ring, fps: c.fps, at: f })), t = E.pairedTime(sets, T, .35, .25 / grid());
    if (t != null && (pairT == null || t >= pairT - 1e-6)) { pairT = t; pairAt = now; pose(t); } else if (now - pairAt > 350) { T = Math.max(T, pairT == null ? T : pairT); run(); }
  }
  function rebuildTrail() { if (isVid() || playing || mark || !two()) return; for (const c of [A(), B()]) c.layer.clearTrail(); const n = 12, r = R().both; for (let i = n; i >= 0; i--) { const t = T - i * .06; if (t < r.min) continue; pose(t); } dirty = true; }
  function render() {
    if (mark) { if (mark.c.kind === 'demo') mark.c.show(mark.t); } else if (!isVid() || !playing) { pairT = null; pose(T); } else if (!holding) posePlaying();
    cur = cells(glc.width, glc.height, exporting && exporting.clean); stage.draw(A() && A().layer, B() && B().layer, viewOf(mats()), cur); shownNow();
    if (two() && !mark && !exporting) measure(T); if (exporting) exporting.frame(); else paintInk(ig, cur, true);
    if (window.MoveGhost.onRender) window.MoveGhost.onRender();
  }
  const shown = { T: 0, a: 0, b: 0 }; function shownNow() { shown.T = playing && pairT != null ? pairT : T; shown.a = A() ? A().time : 0; shown.b = B() ? B().time : 0; }

  function paintInk(g, cs, live) {
    if (live) g.clearRect(0, 0, ink.width, ink.height); const m = mats(), k = live ? dpr : g.canvas.width / 1100;
    for (const c of cs) {
      g.save(); g.beginPath(); g.rect(c.x, c.y, c.w, c.h); g.clip(); g.lineCap = 'round'; g.lineJoin = 'round';
      if (live && !(c.mode === 3 && !A()) && !(c.mode === 4 && !B())) {  // film corners around clip A's picture
        const h = c.mode === 4 && !mark ? m.a : m.a, [x0, y0] = toPx(c, -h.w / 2, -h.h / 2), [x1, y1] = toPx(c, h.w / 2, h.h / 2), l = 16 * k; g.strokeStyle = c.mode === 3 ? CA : c.mode === 4 ? CB : '#7f98c8'; g.lineWidth = 1.5 * k; g.globalAlpha = .8; g.beginPath(); for (const [x, y, sx, sy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x1, y1, -1, -1], [x0, y1, 1, -1]]) { g.moveTo(x + sx * l, y); g.lineTo(x, y); g.lineTo(x, y + sy * l); } g.stroke(); g.globalAlpha = 1;
      }
      if (c.mode === 1) { const [x, y0] = toPx(c, S.wipe, -.5), y1 = toPx(c, 0, .5)[1]; g.strokeStyle = '#fff'; g.lineWidth = 2 * k; g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y1); g.stroke(); if (live) { const y = y1 - 46 * k; g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 19 * k, 0, 7); g.fill(); g.strokeStyle = '#061022'; g.lineWidth = 2.4 * k; g.beginPath(); for (const s of [-1, 1]) { g.moveTo(x + s * 5 * k, y - 5 * k); g.lineTo(x + s * 10 * k, y); g.lineTo(x + s * 5 * k, y + 5 * k); } g.stroke(); } }
      if (!mark) shapes.forEach((s, i) => {
        const p = toPx(c, s.x1, s.y1), q = toPx(c, s.x2, s.y2), r = Math.hypot(p[0] - q[0], p[1] - q[1]), path = () => { g.beginPath(); if (s.type === 'line') { g.moveTo(...p); g.lineTo(...q); } else g.arc(p[0], p[1], r, 0, 7); g.stroke(); };
        g.strokeStyle = '#020713b0'; g.lineWidth = 6 * k; path(); g.strokeStyle = s.c; g.lineWidth = 3 * k; path();
        if (live && i === sel) { g.fillStyle = '#fff'; for (const h of s.type === 'line' ? [p, q] : [q]) { g.beginPath(); g.arc(h[0], h[1], 7 * k, 0, 7); g.fill(); g.strokeStyle = '#061022'; g.lineWidth = 2 * k; g.stroke(); } if (s.type === 'line') { const t = E.lean(s).toFixed(0) + '\u00b0'; g.font = `700 ${14 * k}px Archivo,system-ui`; const x = (p[0] + q[0]) / 2 + 14 * k, y = (p[1] + q[1]) / 2 - 12 * k; g.fillStyle = '#050b18e0'; g.beginPath(); g.roundRect(x - 6 * k, y - 15 * k, g.measureText(t).width + 12 * k, 21 * k, 6 * k); g.fill(); g.fillStyle = s.c; g.fillText(t, x, y); } }
      });
      if (live && fitting() && c.mode !== 3) { const h = handles(c, m); g.strokeStyle = CB; g.lineWidth = 1.5 * k; g.setLineDash([6 * k, 5 * k]); g.beginPath(); h.c.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.closePath(); g.stroke(); g.setLineDash([]); g.beginPath(); g.moveTo(...h.top); g.lineTo(...h.r); g.stroke(); g.fillStyle = '#fff'; for (const p of h.c) { g.beginPath(); g.arc(p[0], p[1], 7 * k, 0, 7); g.fill(); g.stroke(); } g.fillStyle = CB; g.beginPath(); g.arc(h.r[0], h.r[1], 9 * k, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2 * k; g.beginPath(); g.arc(h.r[0], h.r[1], 4 * k, .6, 5.4); g.stroke(); }
      g.restore();
    }
  }
  const fitting = () => tab === 'fit' && fitOpen && two() && !mark && !playing; let fitOpen = false;
  /* B's frame can be larger than the stage: keep the handles where a finger reaches them */
  function handles(c, m) { const q = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([x, y]) => { const w = E.apply(m.mb, x, y), p = toPx(c, w[0], w[1]), e = 16 * dpr; return [E.clamp(p[0], c.x + e, c.x + c.w - e), E.clamp(p[1], c.y + e, c.y + c.h - e)]; }); const top = [(q[0][0] + q[1][0]) / 2, (q[0][1] + q[1][1]) / 2], mid = [(q[0][0] + q[2][0]) / 2, (q[0][1] + q[2][1]) / 2], d = Math.hypot(top[0] - mid[0], top[1] - mid[1]) || 1, n = 34 * dpr; return { c: q, top, mid, r: [top[0] - ((top[0] - mid[0]) / d) * n, top[1] - ((top[1] - mid[1]) / d) * n] }; }

  /* ---------- wheel, time line, words ---------- */
  const pxPerFrame = () => { const f = mark ? mark.c.fps : grid(); return E.clamp(14 * Math.sqrt(30 / f), 6.5, 18); };
  const vars = { ink: '#e6efff' };
  function paintWheel() {
    const cv = $('#wheel'), g = cv.getContext('2d'), w = cv.width, h = cv.height, k = dpr, f = mark ? mark.c.fps : grid(), pp = pxPerFrame() * k, Rw = w * .56, pos = mark ? mark.t * f - .5 : T * f, col = mark ? (mark.which === 'a' ? CA : CB) : null; g.clearRect(0, 0, w, h);
    const bg = g.createLinearGradient(0, 0, w, 0); bg.addColorStop(0, '#050b18'); bg.addColorStop(.18, '#0d1a33'); bg.addColorStop(.5, '#1b2f57'); bg.addColorStop(.82, '#0d1a33'); bg.addColorStop(1, '#050b18'); g.fillStyle = bg; g.beginPath(); g.roundRect(0, 4 * k, w, h - 8 * k, 10 * k); g.fill(); g.save(); g.clip();
    const X = n => { const a = ((n - pos) * pp) / Rw; return Math.abs(a) < 1.5 ? w / 2 + Rw * Math.sin(a) : a < 0 ? -9 : w + 9; }, span = Math.ceil((Rw * 1.2) / pp), r = mark ? { min: 0, max: mark.c.dur } : R().both, lo = mark ? 0 : r.min * f, hi = mark ? r.max * f - 1 : r.max * f;
    if (!mark && S.loopOn) { const x0 = X(loop.lo * f), x1 = X(loop.hi * f); g.fillStyle = '#ffffff12'; g.fillRect(x0, 0, x1 - x0, h); g.fillStyle = '#e6efff'; for (const x of [x0, x1]) g.fillRect(x - 1.5 * k, 4 * k, 3 * k, h); }
    const every = Math.max(1, Math.round(f / 10)), i0 = Math.max(Math.ceil(lo - 1e-3), Math.floor(pos - span)), i1 = Math.min(Math.floor(hi + 1e-3), Math.ceil(pos + span));
    g.textAlign = 'center'; g.font = `600 ${11 * k}px Archivo,system-ui`;
    for (let i = i0; i <= i1; i++) { const x = X(i), big = i % every === 0, a = Math.cos(((i - pos) * pp) / Rw); if (a < .1) continue; g.globalAlpha = Math.pow(a, 1.6) * (big ? 1 : .55); g.fillStyle = col || '#b8cdf5'; const l = big ? h * .4 : h * .23; g.fillRect(x - (big ? 1 : .6) * k, 4 * k, (big ? 2 : 1.2) * k, l); g.fillRect(x - (big ? 1 : .6) * k, h - 4 * k - l * .55, (big ? 2 : 1.2) * k, l * .55); }
    if (!mark) { const x = X(0); g.globalAlpha = 1; g.fillStyle = '#fff'; g.shadowColor = '#fff'; g.shadowBlur = 14 * k; g.fillRect(x - 1.5 * k, 4 * k, 3 * k, h); g.shadowBlur = 0; g.save(); g.translate(x, 13 * k); g.rotate(Math.PI / 4); g.fillRect(-6 * k, -6 * k, 12 * k, 12 * k); g.restore(); }
    g.restore(); g.globalAlpha = 1; g.fillStyle = col || '#fff'; g.beginPath(); g.moveTo(w / 2 - 8 * k, 0); g.lineTo(w / 2 + 8 * k, 0); g.lineTo(w / 2, 11 * k); g.fill();
  }
  const tlRange = () => (mark ? { min: 0, max: mark.c.dur } : R().all), tlX = t => { const r = tlRange(); return ((t - r.min) / Math.max(1e-6, r.max - r.min)) * 100; };
  function paintUi() {
    if (!A() && !B()) return; const r = R(), pc = v => v.toFixed(3) + '%';
    for (const w of ['a', 'b']) { const c = clips[w], lane = $('.lane.' + w), i = lane.firstElementChild; lane.style.visibility = c ? '' : 'hidden'; if (!c) continue; let x0, x1, mk = c.mark;
      if (mark) { x0 = 0; x1 = 100; lane.firstElementChild.style.opacity = mark.which === w ? 1 : 0; if (mark.which === w) mk = mark.t; } else { const s = w === 'a' ? r.a : r.b; x0 = tlX(s.min); x1 = tlX(s.max); i.style.opacity = 1; }
      i.style.left = pc(x0); i.style.width = pc(x1 - x0); i.firstElementChild.style.left = pc((mk / c.dur) * 100); }
    $('#ph').style.left = pc(E.clamp(tlX(mark ? mark.t : T), 0, 100)); const lp = $('#lp'), lo = E.clamp(loop.lo, r.both.min, r.both.max), hi = E.clamp(loop.hi, r.both.min, r.both.max); lp.style.left = pc(tlX(lo)); lp.style.width = pc(tlX(hi) - tlX(lo)); lp.classList.toggle('off', !S.loopOn);
    const f = grid(); if (mark) { $('#rt').innerHTML = E.fmtClock(mark.t); $('#rf').textContent = 'frame ' + (E.frameOf(mark.t, mark.c.fps) + 1) + ' of ' + (E.frameOf(mark.c.dur - 1e-3, mark.c.fps) + 1); } else { const n = Math.round(T * f); $('#rt').innerHTML = E.fmtT(T, 2) + '<small>s</small>'; $('#rf').textContent = n === 0 ? 'on ' + word : E.fmtFrames(n) + (small.matches ? '' : ' ' + word); }
    const wh = $('#wheel'), txt = $('#rt').textContent + ', ' + $('#rf').textContent; for (const e of [wh, $('#tl')]) { e.setAttribute('aria-valuetext', txt); e.setAttribute('aria-valuenow', (mark ? mark.t : T).toFixed(3)); e.setAttribute('aria-valuemin', tlRange().min.toFixed(3)); e.setAttribute('aria-valuemax', tlRange().max.toFixed(3)); }
    $('#hub').classList.toggle('hit', !mark && Math.abs(T * f) < .6); paintWheel(); paintCurve();
  }
  function paintCurve() {
    const cv = $('#curve'), g = cv.getContext('2d'), w = cv.width, h = cv.height; g.clearRect(0, 0, w, h); if (!bins.length) { const b = $('#worst'); b.disabled = true; b.textContent = 'Gaps need two clips'; } if (mark || !bins.length) return; const n = bins.length, X = t => (tlX(t) / 100) * w, gr = g.createLinearGradient(0, h, 0, 0); gr.addColorStop(0, '#5f7fc040'); gr.addColorStop(1, '#ffffff'); g.fillStyle = gr; const bw = X(binT[1]) - X(binT[0]); let top = .25; for (const v of bins) if (v > top) top = v;
    for (let i = 0; i < n; i++) if (bins[i] != null) { const v = Math.max(1.5 * dpr, Math.pow(bins[i] / top, 1.7) * (h - 7 * dpr)); g.fillRect(X(binT[i]) - bw / 2, h - v, Math.max(1, bw - (bw > 4 ? 1.5 : 0)), v); }
    const done = binDone / n, k = worst(), b = $('#worst'), here = bins[binOf(T)]; b.disabled = done < .5 || k < 0; b.textContent = !A().layer.plate || !B().layer.plate ? 'No body picked up' : b.disabled ? (isVid() ? 'Play once to find the gaps' : 'Measuring the gaps') : `Biggest gap: ${E.fmtT(binT[k], 2)} s`; b.title = here == null ? '' : `Here the bodies cover ${Math.round((1 - here) * 100)}% of each other`;
    if (!b.disabled) { const x = X(binT[k]); g.fillStyle = CB; g.beginPath(); g.moveTo(x - 5 * dpr, 0); g.lineTo(x + 5 * dpr, 0); g.lineTo(x, 6 * dpr); g.fill(); }
  }
  /* everything that does not change with every frame */
  const press = (el, on) => el.setAttribute('aria-pressed', !!on), out = (id, t) => { const e = $('#' + id); e.nextElementSibling.textContent = t; };
  function panel() {
    app.dataset.mode = S.mode; app.dataset.tool = tool; app.classList.toggle('marking', !!mark); app.classList.toggle('ma', !!mark && mark.which === 'a'); app.classList.toggle('mb', !!mark && mark.which === 'b');
    $$('#modes button').forEach(b => b.setAttribute('aria-selected', b.dataset.mode === S.mode)); $$('.tabs button').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === tab)); $$('.pane').forEach(p => p.classList.toggle('on', p.dataset.pane === tab));
    $$('#style button').forEach(b => b.setAttribute('aria-checked', b.dataset.style === S.style)); $$('#tools button').forEach(b => b.setAttribute('aria-checked', b.dataset.draw === tool)); $$('.inks button').forEach(b => b.setAttribute('aria-checked', b.dataset.ink === (sel >= 0 ? shapes[sel].c : S.ink))); $$('#sync button').forEach(b => b.setAttribute('aria-checked', b.dataset.sync === S.sync)); $$('#examples button').forEach(b => b.classList.toggle('on', b.dataset.ex === demoKey));
    $$('[data-for]').forEach(e => e.hidden = !e.dataset.for.split(' ').includes(S.style)); $('#plates').hidden = S.style !== 'body' || !isVid();
    $('#stylehint').textContent = S.style === 'body' ? 'Everything that moves is coloured: A cyan, B coral, white where both are. The camera has to stand still.' : S.style === 'whole' ? 'Each clip becomes light of one colour. Equal brightness turns white. Works with a moving camera too.' : 'Both clips as filmed, see-through. Use the slider under the picture.';
    $('#mix').value = Math.round(S.mix * 100); $('#back').value = Math.round(S.back * 100); out('back', Math.round(S.back * 100) + '%'); $('#trail').value = Math.round(S.trail * 100); out('trail', Math.round(S.trail * 100) + '%'); $('#sens').value = S.sens; out('sens', S.sens); $('#speed').value = S.speed; $('#speedout').textContent = E.fmtSpeed(S.speed); press($('#loop'), S.loopOn);
    if (B()) { $('#fs').value = Math.round(Math.log2(fit.s) * 50); out('fs', Math.round(fit.s * 100) + '%'); $('#fr').value = fit.r; out('fr', fit.r.toFixed(1).replace('.0', '') + '\u00b0'); $('#fx').value = fit.x * 100; out('fx', Math.round(fit.x * 100)); $('#fy').value = fit.y * 100; out('fy', Math.round(fit.y * 100)); $('#fk').value = Math.round(Math.log2(B().k) * 100); out('fk', B().k.toFixed(2) + '\u00d7'); } press($('#mirror'), fit.m); press($('#darkA'), A() && A().dark); press($('#darkB'), B() && B().dark);
    $('#drawhint').textContent = tool === 'look' ? (shapes.length ? 'Tap a line or circle to move it or change its ends.' : 'Pick Line or Circle and drag in the picture. In side by side it appears in both pictures at the same spot.') : tool === 'line' ? 'Drag from one end to the other. The angle against the ground is shown.' : 'Drag from the middle outwards, for example around the head.';
    $('#delshape').disabled = sel < 0; $('#clearshapes').disabled = !shapes.length; $('#undo').disabled = !hist.canUndo; $('#redo').disabled = !hist.canRedo; [...$$('[data-save]'), $('#savepic'), $('#savevid')].forEach(b => b.disabled = !two() || !!mark); $$('#panel .pane button, #panel .pane input').forEach(e => { if (!two()) e.disabled = true; else if (!['delshape', 'clearshapes'].includes(e.id)) e.disabled = false; });
    for (const w of ['a', 'b']) { const c = clips[w], s = $('.slot.' + w); s.hidden = !c; if (!c) continue; s.querySelector('.nm').textContent = c.name; s.querySelector('.nm').title = c.name; s.querySelector('.mt').textContent = `${E.fmtClock(c.mark)} of ${E.fmtClock(c.dur)}, ${Math.round(c.fps)} fps`; s.classList.toggle('on', !!mark && mark.which === w); }
    $('#hub').setAttribute('aria-label', mark ? $('#hubt').textContent : playing ? 'Pause' : 'Play'); $('#zoomed').hidden = view.z <= 1.01 || !!mark; $('#extag').hidden = !demoKey;
    const co = $('#coach'); co.hidden = !mark; $('#hubt').textContent = mark && mark.plate ? 'Nobody here' : 'This is it'; $$('[data-plate]').forEach(b => { const w = b.dataset.plate; b.textContent = clips[w] && clips[w].own ? `${w.toUpperCase()}: automatic background` : `Pick an empty frame in ${w.toUpperCase()}`; }); if (mark) co.innerHTML = `<p><b>${mark.plate ? 'Clip ' + mark.which.toUpperCase() : !mark.both && !mark.saved ? 'Clip ' + mark.which.toUpperCase() : mark.which === 'a' ? '1 of 2: clip A' : '2 of 2: clip B'}</b><span>Turn the wheel ${mark.plate ? 'to a frame with nobody in the picture' : 'until ' + (whint || 'you see the moment both clips share')}.</span></p><button class="bt" id="mcancel">Cancel</button>`;
    empty();
  }
  function empty() {
    const e = $('#empty'); if (two() || !stage) { if (stage) e.hidden = true; return; } const w = A() ? 'b' : 'a', c = cells(glc.width, glc.height)[w === 'a' ? 0 : 1], k = 1 / dpr; e.hidden = false; const m = small.matches ? 8 : 18; e.style.cssText = `left:${c.x * k + m}px;top:${c.y * k + m + (small.matches ? 30 : 46)}px;width:${c.w * k - 2 * m}px;height:${c.h * k - 2 * m - (small.matches ? 30 : 46)}px`;
    e.innerHTML = `<div><h2>Now clip ${w.toUpperCase()}</h2><p>${w === 'b' ? 'The move you want to lay over clip A.' : 'The move you want to compare with.'}</p><button class="bt go" data-open="${w}">Choose a file</button></div>`;
  }

  /* ---------- the moment ---------- */
  function startMark(which, both, plate) { if (!clips[which]) return; if (playing) stop(true); fitOpen = false; view = { z: 1, x: 0, y: 0 }; mark = { which, c: clips[which], t: plate ? E.midOf(0, clips[which].fps) : clips[which].mark, both, plate }; app.classList.add('dragging'); setTimeout(() => app.classList.remove('dragging'), 60); resize(); panel(); showMark(); toWork(); }
  /* the picture sticks to the top on a phone: bring the hint, the picture and the wheel into view together */
  function toWork() { scrollTo({ top: 0, behavior: 'instant' }); if (small.matches) scrollTo({ top: Math.max(0, $('#coach').getBoundingClientRect().top - 6), behavior: 'instant' }); }
  function showMark() { const m = mark; m.t = E.clamp(m.t, 0, m.c.dur); if (m.c.kind === 'video') m.c.seek(m.t).then(() => dirty = true); ui(); }
  function setMark() {
    const m = mark, first = m.which; if (m.plate) return setPlate(); if (!m.saved) remember(); m.c.mark = E.snap(m.t, m.c.fps, m.c.dur);
    if (m.both && first === 'a' && B()) { startMark('b', true); mark.saved = true; return; }
    mark = null; S.sync = 'mark'; if (m.both && isVid()) defaultLoop(); resize(); panel(); changed(); T = 0; go(0); const r = R().both; toast(two() && r.max - r.min < .3 ? 'Locked, but around this moment the clips share only ' + (r.max - r.min).toFixed(2) + ' s. Check both moments.' : two() ? (m.both && isVid() && !fitDone ? 'Locked. Next: fit B on A.' : 'Locked. Both clips meet at this moment.') : 'Moment set.');
  }
  let fitDone = false;
  function endMark() { mark = null; resize(); panel(); go(T); }
  function defaultLoop() { const r = R().both; loop = { lo: Math.max(r.min, -1.2), hi: Math.min(r.max, .9) }; if (loop.hi - loop.lo < .2) loop = { lo: r.min, hi: r.max }; }

  /* ---------- fit ---------- */
  async function autoFit(quiet) {
    if (!two()) return; if (playing) stop(true); await showT(); if (!isVid()) { A().show(tA(T)); B().show(tB(T)); } const q = mats(), one = [1, 0, 0, 1, 0, 0]; if (!A().layer.plate || !B().layer.plate) return toast('No body found. Fit B by hand.', true);
    const box1 = (L, asp) => { const m = E.invert(E.matrix({ w: asp, h: 1 }, E.FIT0)), p = stage.readPair(L, null, m, m, asp, 200); return E.bodyBox(p.a, p.w, p.h); }, a = box1(A().layer, A().aspect), b = box1(B().layer, B().aspect); void one;
    if (!a || !b || a.share > .6 || b.share > .6) { if (!quiet) toast('The bodies are not clear enough at this moment. Move to another frame, or fit B by hand.', true); return; }
    if (!quiet) remember(); fit = E.autoFit(a, q.a, b, q.b, fit.m); fitDone = true; changed(); panel(); if (!quiet) toast(isVid() && !(A().own && B().own) ? 'A first guess from the parts that move. Correct it by hand if needed.' : 'Same height, feet on the same spot.');
  }
  const setFit = p => { fit = { ...fit, ...p }; fit.s = E.clamp(fit.s, .25, 4); fit.x = E.clamp(fit.x, -2, 2); fit.y = E.clamp(fit.y, -2, 2); };

  /* ---------- clips ---------- */
  function free(w) { const c = clips[w]; if (c) { bins = []; c.free(); clips[w] = null; } }
  function example(key, quiet) {
    giveUp(); if (mark) mark = null; stop(true); const s = window.MGDemo.SETS[key]; free('a'); free('b'); clips.a = window.MGClips.Demo(stage, s.a); clips.b = window.MGClips.Demo(stage, s.b); demoKey = key; word = s.word; whint = s.hint; loop = { lo: s.loop[0], hi: s.loop[1] }; shapes = []; sel = -1; hist.clear(); view = { z: 1, x: 0, y: 0 }; S.sync = 'mark'; if (S.style === 'true') S.style = 'body'; applySens();
    fit = { ...E.FIT0 }; T = 0; const f = key === 'dance' ? { m: true } : {}; setFit(f); resize(); panel(); resetGap(); T = 0; A().show(tA(0)); B().show(tB(0)); const q = mats(), bb = (c) => { const m = E.invert(E.matrix({ w: c.aspect, h: 1 }, E.FIT0)), p = stage.readPair(c.layer, null, m, m, c.aspect, 200); return E.bodyBox(p.a, p.w, p.h); }; const a = bb(A()), b = bb(B()); if (a && b) fit = E.autoFit(a, q.a, b, q.b, fit.m);
    changed(); panel(); T = bounds()[0]; needTrail = performance.now(); if (!quiet) play();
  }
  /* single files wait for each other; an example or a new pair throws away what is still being opened */
  let epoch = 0, line = Promise.resolve();
  const setBusy = on => { $('#busy').hidden = !on; app.classList.toggle('loading', on); for (const e of $$('#modes,#mixrow,#deck,.pane,.tabs,.savers')) e.inert = on; if (vd.open && on) vd.close(); };
  const giveUp = () => { epoch++; line = Promise.resolve(); setBusy(false); };
  function openFile(w, file, more, only) { if (!file) return Promise.resolve(false); const me = epoch; return (line = line.then(() => (me === epoch && (!only || only()) ? load(w || (demoKey || !A() ? 'a' : 'b'), file, more, me) : false))); }
  const short = n => (n.length > 34 ? n.slice(0, 22) + '\u2026' + n.slice(-10) : n);
  async function load(w, file, more, me) {
    if (exporting) exporting.cancel(); if (mark) mark = null; stop(true); const busy = $('#busy'), say = m => { if (me === epoch) busy.querySelector('span').textContent = `Clip ${w.toUpperCase()}: ${m}`; }; setBusy(true); say('opening');
    if (demoKey) { free('a'); free('b'); demoKey = null; fit = { ...E.FIT0 }; shapes = []; hist.clear(); word = 'the moment'; whint = ''; fitDone = false; S.style = 'body'; } resize(); panel();
    try { const c = await window.MGClips.Video(stage, file, say); if (me !== epoch) { c.free(); return false; } free(w); clips[w] = c; c.dark = c.darker; fitDone = false; applySens(); } catch (e) { if (me !== epoch) return false; setBusy(false); if (!A() && !B()) example('golf', true); toast(short(file.name) + ': ' + (e instanceof window.MGClips.ClipError ? e.message : 'This clip could not be opened. ' + (e.message || '')), true); panel(); return false; }
    setBusy(false); T = 0; hist.clear(); resize(); if (two() && !more) ready(); else { panel(); resetGap(); go(0); } return true;
  }
  function ready() {
    const old = store.get('pairs', {})[A().key + '#' + B().key]; const wild = Math.max(A().moving, B().moving) > .38; S.style = wild ? 'whole' : 'body';
    if (old) { A().mark = old.ma; B().mark = old.mb; B().k = old.kb || 1; fit = old.fit; shapes = old.shapes || []; loop = old.loop; S.style = old.style || S.style; fitDone = true; panel(); changed(); go(0); toast('These two clips are known. Your moments and the fit are back.'); return; }
    fit = { ...E.FIT0 }; defaultLoop(); panel(); changed(); if (wild) toast('Much of the picture moves, so MoveGhost colours the whole picture.'); startMark('a', true);
  }
  async function openMany(files) { files = [...files].filter(f => /^video\//.test(f.type) || /\.(mp4|mov|webm|m4v|mkv|ogv|avi)$/i.test(f.name)); if (!files.length) return toast('That is not a video file.', true); if (files.length === 1) return openFile(null, files[0]); giveUp(); const me = epoch; let good = true; const first = openFile('a', files[0], true); first.then(v => { good = v; if (v) { shapes = []; sel = -1; } }); const second = openFile('b', files[1], false, () => good); if (await first && !(await second) && me === epoch && two()) { const t = $('#toast').textContent; ready(); toast(t, true); } }
  function applySens() { for (const c of [A(), B()]) if (c) { c.layer.sens = (c.kind === 'demo' ? .13 : .16) * Math.pow(2, (50 - S.sens) / 22); c.layer.doMask(); } }

  /* ---------- pointer on the picture ---------- */
  const pts = new Map(); let act = null, dragging = false;
  const at = e => { const r = box.getBoundingClientRect(); return [(e.clientX - r.left) * dpr, (e.clientY - r.top) * dpr]; }, cellAt = p => cur.find(c => p[0] >= c.x && p[0] < c.x + c.w && p[1] >= c.y && p[1] < c.y + c.h) || cur[0], near = (p, q, d) => Math.hypot(p[0] - q[0], p[1] - q[1]) < d * dpr;
  box.addEventListener('pointerdown', e => {
    if (e.target.closest('button,.slot,#coach,#empty') || !cur.length || exporting) return; try { box.setPointerCapture(e.pointerId); } catch (x) { /* fine */ } const p = at(e); pts.set(e.pointerId, p); dragging = true;
    if (pts.size === 2) { const [a, b] = [...pts.values()]; if (act && act.undo) act.undo(); act = { type: 'pinch', d: Math.hypot(a[0] - b[0], a[1] - b[1]), an: Math.atan2(b[1] - a[1], b[0] - a[0]), mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], fit: { ...fit }, view: { ...view }, onB: fitOpen && tab === 'fit' && !mark, c: cellAt(a) }; if (act.onB) remember(); return; }
    const c = cellAt(p), w = toWorld(c, ...p), tol = (e.pointerType === 'mouse' ? 10 : 20) * dpr / c.s; act = { p, c, w, moved: false, view: { ...view }, T: mark ? mark.t : T, was: playing };
    if (mark) { act.type = 'time'; return; }
    if (c.mode === 1 && tool === 'look') { const x = toPx(c, S.wipe, 0)[0]; if (Math.abs(x - p[0]) < 26 * dpr) { act.type = 'wipe'; return; } }
    if (tool !== 'look') { const h = E.hit(shapes, w, tol); if (h && sel === h.i) return grabShape(h, w); remember(); shapes.push({ type: tool, x1: w[0], y1: w[1], x2: w[0], y2: w[1], c: S.ink }); sel = shapes.length - 1; act.type = 'new'; panel(); draw(); return; }
    const h = E.hit(shapes, w, tol); if (h) return grabShape(h, w); if (sel >= 0) { sel = -1; panel(); draw(); act.unsel = true; }
    if (fitting() && c.mode !== 3) { const q = handles(c, mats()), i = q.c.findIndex(k => near(k, p, 24)); act.fit = { ...fit }; act.mid = toPx(c, fit.x, fit.y); if (near(q.r, p, 24)) act.type = 'turn'; else if (i >= 0) act.type = 'size'; else act.type = 'move'; return; }
    act.type = view.z > 1.01 ? 'pan' : 'time';
  });
  function grabShape(h, w) { sel = h.i; act.type = 'shape'; act.part = h.part; act.s = { ...shapes[h.i] }; act.w = w; act.before = snapState(); tab = 'draw'; panel(); draw(); }
  box.addEventListener('pointermove', e => {
    const p = at(e); if (!pts.has(e.pointerId)) { hover(p); return; } pts.set(e.pointerId, p); if (!act) return; const c = act.c;
    if (act.type === 'pinch') { if (pts.size < 2) return; const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]) / Math.max(1, act.d), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], dx = (m[0] - act.mid[0]) / c.s, dy = (m[1] - act.mid[1]) / c.s; if (act.onB) { let r = act.fit.r + ((Math.atan2(b[1] - a[1], b[0] - a[0]) - act.an) * 180) / Math.PI; r = ((r + 540) % 360) - 180; setFit({ s: act.fit.s * d, r: Math.abs(r) < 2 ? 0 : E.clamp(r, -45, 45), x: act.fit.x + dx, y: act.fit.y + dy }); ui(); panel(); } else zoomTo(act.view.z * d, act.mid, act.view, [dx, dy], c); return; }
    if (!act.moved && near(p, act.p, 5)) return; if (!act.moved) { act.moved = true; if (['move', 'size', 'turn'].includes(act.type)) remember(); if (act.type === 'shape') hist.push(act.before); }
    const w = toWorld(c, ...p), dx = w[0] - act.w[0], dy = w[1] - act.w[1];
    if (act.type === 'time') { const f = mark ? mark.c.fps : grid(), n = Math.round((p[0] - act.p[0]) / dpr / (small.matches ? 4 : 6)); if (mark) { mark.t = E.midOf(E.clamp(E.frameOf(act.T, f) + n, 0, E.frameOf(mark.c.dur - 1e-3, f)), f); showMark(); } else go(E.stepT(act.T, n, f, R().both)); }
    else if (act.type === 'pan') { view.x = E.clamp(act.view.x - (p[0] - act.p[0]) / c.s, -1, 1); view.y = E.clamp(act.view.y - (p[1] - act.p[1]) / c.s, -.6, .6); draw(); }
    else if (act.type === 'wipe') { const q = boxes().asp / 2; S.wipe = E.clamp(w[0], -q, q); draw(); }
    else if (act.type === 'move') { setFit({ x: act.fit.x + dx, y: act.fit.y + dy }); draw(); panel(); }
    else if (act.type === 'size') { setFit({ s: (act.fit.s * Math.hypot(p[0] - act.mid[0], p[1] - act.mid[1])) / Math.max(8, Math.hypot(act.p[0] - act.mid[0], act.p[1] - act.mid[1])) }); draw(); panel(); }
    else if (act.type === 'turn') { const r = act.fit.r + ((Math.atan2(p[1] - act.mid[1], p[0] - act.mid[0]) - Math.atan2(act.p[1] - act.mid[1], act.p[0] - act.mid[0])) * 180) / Math.PI, q = ((r + 540) % 360) - 180; setFit({ r: E.clamp(Math.round(q * 2) / 2, -45, 45) }); draw(); panel(); }
    else if (act.type === 'new') { const s = shapes[sel]; s.x2 = w[0]; s.y2 = w[1]; if (e.shiftKey && s.type === 'line') { if (Math.abs(s.x2 - s.x1) > Math.abs(s.y2 - s.y1)) s.y2 = s.y1; else s.x2 = s.x1; } draw(); }
    else if (act.type === 'shape') { const s = shapes[sel], o = act.s; if (act.part !== 'b') { s.x1 = o.x1 + dx; s.y1 = o.y1 + dy; } if (act.part !== 'a') { s.x2 = o.x2 + dx; s.y2 = o.y2 + dy; } draw(); }
  });
  function up(e) {
    if (!pts.has(e.pointerId)) return; pts.delete(e.pointerId); if (pts.size) return; dragging = false; const a = act; act = null; if (!a) return;
    if (a.type === 'pinch') { if (a.onB) changed(); panel(); return; } if (a.type === 'new') { const s = shapes[sel]; if (E.dist(s.x1, s.y1, s.x2, s.y2) < .02) { shapes.pop(); sel = -1; hist.undo({}); } changed(); panel(); return; }
    if (['move', 'size', 'turn', 'shape'].includes(a.type) && a.moved) { changed(); panel(); return; } if (!a.moved && ['time', 'pan', 'move'].includes(a.type) && !mark && !a.unsel) { if (a.type !== 'move') toggle(); }
  }
  box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up);
  function hover(p) { if (!cur.length) return; const c = cellAt(p); let k = 'default'; if (tool !== 'look') k = 'crosshair'; else if (E.hit(shapes, toWorld(c, ...p), 10 * dpr / c.s) && !mark) k = 'move'; else if (c.mode === 1 && Math.abs(toPx(c, S.wipe, 0)[0] - p[0]) < 26 * dpr) k = 'ew-resize'; else if (fitting() && c.mode !== 3) { const q = handles(c, mats()); k = near(q.r, p, 24) ? 'grab' : q.c.some(x => near(x, p, 24)) ? 'nwse-resize' : 'move'; } else if (view.z > 1.01) k = 'grab'; box.style.cursor = k; }
  function zoomTo(z, p, from, d, c) { z = E.clamp(z, 1, 6); from = from || view; const px = (p[0] - c.x - c.w / 2) / (c.s / view.z), py = (p[1] - c.y - c.h / 2) / (c.s / view.z); view = z <= 1.01 ? { z: 1, x: 0, y: 0 } : { z, x: E.clamp(from.x + px / from.z - px / z - (d ? d[0] : 0), -1, 1), y: E.clamp(from.y + py / from.z - py / z - (d ? d[1] : 0), -.6, .6) }; $('#zoomed').hidden = view.z <= 1.01; draw(); }
  box.addEventListener('wheel', e => { if (!cur.length || mark) return; e.preventDefault(); const p = at(e), k = Math.exp(-e.deltaY * (e.deltaMode ? .03 : .0014)); if (fitting()) { if (!wheelT) remember(); clearTimeout(wheelT); wheelT = setTimeout(() => { wheelT = 0; changed(); }, 350); setFit({ s: fit.s * k }); draw(); panel(); } else zoomTo(view.z * k, p, null, null, cellAt(p)); }, { passive: false }); let wheelT = 0;

  /* ---------- jog wheel and time line ---------- */
  const wh = $('#wheel'); let jog = null, spin = 0;
  const jogTo = f => { if (mark) { mark.t = E.midOf(E.clamp(Math.round(f), 0, E.frameOf(mark.c.dur - 1e-3, mark.c.fps)), mark.c.fps); showMark(); } else { const r = R().both, g = grid(); go(E.stepT(E.clamp(Math.round(f) / g, r.min, r.max), 0, g, r)); } }, jogPos = () => (mark ? E.frameOf(mark.t, mark.c.fps) : T * grid());
  wh.addEventListener('pointerdown', e => { wh.setPointerCapture(e.pointerId); if (playing) stop(true); spin = 0; jog = { x: e.clientX, f: jogPos(), v: 0, lx: e.clientX, lt: performance.now() }; dragging = true; });
  wh.addEventListener('pointermove', e => { if (!jog) return; const n = performance.now(), dt = Math.max(1, n - jog.lt); jog.v = jog.v * .6 + ((e.clientX - jog.lx) / dt) * .4; jog.lx = e.clientX; jog.lt = n; jogTo(jog.f - (e.clientX - jog.x) / pxPerFrame()); });
  const jogEnd = () => { if (!jog) return; dragging = false; if (performance.now() - jog.lt < 60 && Math.abs(jog.v) > .25 && !isVid()) { spin = -jog.v * 1000 / pxPerFrame(); spinF = jogPos(); spinT = performance.now(); } jog = null; }; let spinF = 0, spinT = 0; wh.addEventListener('pointerup', jogEnd); wh.addEventListener('pointercancel', jogEnd);
  const wheelStep = e => { e.preventDefault(); wacc += (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * (e.deltaMode ? 33 : 1); const n = Math.trunc(wacc / 34); if (n) { wacc -= n * 34; step(n); } }; let wacc = 0; wh.addEventListener('wheel', wheelStep, { passive: false }); $('#tl').addEventListener('wheel', wheelStep, { passive: false });
  const tl = $('#tl'), tlT = e => { const r = tl.getBoundingClientRect(), q = tlRange(); return q.min + E.clamp((e.clientX - r.left) / r.width, 0, 1) * (q.max - q.min); }; let tlOn = null;
  tl.addEventListener('pointerdown', e => { tl.setPointerCapture(e.pointerId); const h = e.target.closest('.h'); tlOn = h ? (h.classList.contains('lo') ? 'lo' : 'hi') : 'ph'; if (h) remember(); dragging = true; app.classList.add('dragging'); tlMove(e); }); tl.addEventListener('pointermove', e => tlOn && tlMove(e));
  function tlMove(e) { const t = tlT(e), r = R().both; if (tlOn === 'ph') { if (mark) { mark.t = E.snap(t, mark.c.fps, mark.c.dur); showMark(); } else go(t); } else setLoop(tlOn, E.clamp(t, r.min, r.max)); }
  const tlEnd = () => { if (!tlOn) return; if (tlOn !== 'ph') { S.loopOn = true; panel(); clearTimeout(saveT); saveT = setTimeout(save, 300); } tlOn = null; dragging = false; app.classList.remove('dragging'); }; tl.addEventListener('pointerup', tlEnd); tl.addEventListener('pointercancel', tlEnd);
  function setLoop(k, t) { t = E.toGrid(t, grid()); const r = R().both; if (k === 'lo') { loop.lo = Math.max(r.min, t); if (loop.hi < loop.lo + .1) loop.hi = Math.min(r.max, loop.lo + .1); } else { loop.hi = Math.min(r.max, t); if (loop.lo > loop.hi - .1) loop.lo = Math.max(r.min, loop.hi - .1); } ui(); }
  $$('#lp .h').forEach(h => h.addEventListener('keydown', e => { const d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0; if (!d) return; e.preventDefault(); e.stopPropagation(); remember(); const k = h.classList.contains('lo') ? 'lo' : 'hi'; setLoop(k, loop[k] + d / grid()); panel(); save(); }));

  /* ---------- buttons ---------- */
  const on = (s, f, ev) => $(s).addEventListener(ev || 'click', f);
  const setMode = m => { if (!two() || mark) return; S.mode = m; if (m === 'wipe' && Math.abs(S.wipe) > boxes().asp / 2 - .1) S.wipe = 0; resize(); panel(); save(); };
  on('#hub', () => (mark ? setMark() : toggle())); on('#prev', () => step(-1)); on('#next', () => step(1)); hold('#prev', -1); hold('#next', 1);
  function hold(s, n) { let t, i; const b = $(s); b.addEventListener('pointerdown', () => { t = setTimeout(() => { i = setInterval(() => step(n), 60); }, 380); }); for (const e of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(e, () => { clearTimeout(t); clearInterval(i); }); }
  $$('#modes button').forEach(b => b.onclick = () => setMode(b.dataset.mode)); $$('.tabs button').forEach(b => b.onclick = () => { tab = b.dataset.tab; if (tab === 'fit') fitOpen = true; if (tab !== 'draw') { tool = 'look'; sel = -1; } panel(); draw(); }); $$('#style button').forEach(b => b.onclick = () => { S.style = b.dataset.style; panel(); ui(); save(); }); $$('#examples button').forEach(b => b.onclick = () => example(b.dataset.ex));
  const setTool = t => { if (!two() || mark) return; tool = t; tab = 'draw'; if (t !== 'look') sel = -1; if (playing && t !== 'look') stop(); panel(); draw(); }; $$('#tools button').forEach(b => b.onclick = () => setTool(b.dataset.draw));
  $$('.inks button').forEach(b => b.onclick = () => { S.ink = b.dataset.ink; if (sel >= 0) { remember(); shapes[sel].c = S.ink; changed(); } panel(); draw(); save(); }); const delShape = () => { if (sel < 0) return; remember(); shapes.splice(sel, 1); sel = -1; changed(); panel(); }; on('#delshape', delShape); on('#clearshapes', () => { remember(); shapes = []; sel = -1; changed(); panel(); toast('Cleared. Undo brings it back.'); });
  $$('#sync button').forEach(b => b.onclick = () => { const was = playing; if (was) stop(true); S.sync = b.dataset.sync; T = E.clamp(T, R().both.min, R().both.max); resetGap(); panel(); go(was ? bounds()[0] : T); if (was) play(); });
  const range = (id, f, after) => { const e = $('#' + id); let hot = false; e.addEventListener('input', () => { if (!hot && after) { remember(); hot = true; } f(+e.value); panel(); ui(); }); e.addEventListener('change', () => { hot = false; if (after) changed(); else save(); panel(); }); };
  range('mix', v => S.mix = v / 100); range('back', v => S.back = v / 100); range('trail', v => S.trail = v / 100); range('sens', v => { S.sens = v; applySens(); }); $('#sens').addEventListener('change', () => resetGap()); range('speed', v => { rebaseTo(v); });
  function rebaseTo(v) { S.speed = v; rebase(); } range('fs', v => setFit({ s: Math.pow(2, v / 50) }), 1); range('fr', v => setFit({ r: v }), 1); range('fx', v => setFit({ x: v / 100 }), 1); range('fy', v => setFit({ y: v / 100 }), 1); range('fk', v => { B().k = Math.abs(v) < 8 ? 1 : Math.pow(2, v / 100); if (playing) stop(); go(T); }, 1);
  $('#panel').addEventListener('pointerdown', e => { if (e.target.closest('[data-pane=fit]')) { fitOpen = true; draw(); } });
  on('#autofit', () => autoFit()); const mirror = () => { remember(); fit.m = !fit.m; fit.x = fit.x; changed(); panel(); }; on('#mirror', mirror); on('#fit0', () => { remember(); fit = { ...E.FIT0 }; B().k = 1; changed(); panel(); go(T); });
  on('#darkA', () => { A().dark = !A().dark; panel(); draw(); }); on('#darkB', () => { B().dark = !B().dark; panel(); draw(); });
  $$('[data-plate]').forEach(b => b.onclick = () => { const w = b.dataset.plate, c = clips[w]; if (!c || c.kind !== 'video') return; if (!c.own) return startMark(w, false, true); c.own = false; c.setPlate(c.autoPlate); c.layer.clearTrail(); changed(); panel(); toast('Back to the background MoveGhost worked out.'); });
  function setPlate() { const m = mark, w = m.which; m.c.seek(m.t).then(() => { m.c.setPlate(m.c.grab(Math.min(720, m.c.size[0]))); m.c.own = true; m.c.layer.clearTrail(); mark = null; resize(); changed(); panel(); go(T); const o = clips[w === 'a' ? 'b' : 'a']; toast(o && !o.own ? `Clip ${w.toUpperCase()} now shows the whole body. Do the same for clip ${w === 'a' ? 'B' : 'A'}.` : 'Both clips show the whole body now. Press Fit B on A for me.'); }); }
  const setLoopOn = () => { S.loopOn = !S.loopOn; rebase(); panel(); ui(); save(); }; on('#loop', setLoopOn); const loopHere = k => { remember(); const t = T; setLoop(k, t); S.loopOn = true; panel(); save(); toast(k === 'lo' ? 'The loop starts here.' : 'The loop ends here.'); }; on('#lin', () => loopHere('lo')); on('#lout', () => loopHere('hi')); const goWorst = () => { const k = worst(); if (k >= 0 && !$('#worst').disabled) go(binT[k]); }; on('#worst', goWorst);
  const undo = () => { if (mark) return endMark(); restore(hist.undo(snapState())); panel(); }, redo = () => { restore(hist.redo(snapState())); panel(); }; on('#undo', undo); on('#redo', redo); on('#zoomed button', () => { view = { z: 1, x: 0, y: 0 }; panel(); draw(); });
  document.addEventListener('click', e => { const o = e.target.closest('[data-open]'); if (o) $(o.dataset.open === 'a' ? '#fileA' : '#fileB').click(); const m = e.target.closest('[data-mark]'); if (m) startMark(m.dataset.mark, m.dataset.mark === 'a' && two()); if (e.target.id === 'mcancel') endMark(); });
  on('#open2', () => $('#file2').click()); on('#file2', e => { openMany(e.target.files); }, 'change'); on('#fileA', e => { openFile('a', e.target.files[0]); }, 'change'); on('#fileB', e => { openFile('b', e.target.files[0]); }, 'change'); $$('input[type=file]').forEach(i => i.addEventListener('click', () => { i.value = ''; }));
  let dropN = 0; const dz = $('#drop'), hasFile = e => e.dataTransfer && [...e.dataTransfer.types].includes('Files'), halfOf = e => (e.clientX < box.getBoundingClientRect().left + box.clientWidth / 2 ? 'a' : 'b');
  addEventListener('dragenter', e => { if (hasFile(e)) { dropN++; dz.hidden = false; } }); addEventListener('dragleave', () => { if (--dropN <= 0) { dropN = 0; dz.hidden = true; } }); addEventListener('dragover', e => { if (!hasFile(e)) return; e.preventDefault(); const h = halfOf(e); for (const w of ['a', 'b']) dz.querySelector('.' + w).classList.toggle('on', h === w); }); addEventListener('drop', e => { if (!hasFile(e)) return; e.preventDefault(); dropN = 0; dz.hidden = true; const f = e.dataTransfer.files; if (f.length > 1) openMany(f); else if (f.length) { if (!/^video\//.test(f[0].type) && !/\.(mp4|mov|webm|m4v|mkv|ogv|avi)$/i.test(f[0].name)) return toast('That is not a video file.', true); openFile(halfOf(e), f[0]); } });
  /* after a click or a tap the keys belong to the player again; who moves with Tab keeps the focus */
  document.addEventListener('click', e => { const b = e.detail > 0 && e.target.closest('#app button'); if (b) b.blur(); }); $$('#app input[type=range]').forEach(i => i.addEventListener('pointerup', () => setTimeout(() => i.blur())));
  addEventListener('keydown', e => {
    if (e.defaultPrevented || $('#vid').open || exporting || app.classList.contains('loading')) return; const t = e.target, typing = t.matches && t.matches('input[type=range]'), k = e.key, c = e.ctrlKey || e.metaKey; if (c && k.toLowerCase() === 'z') { e.preventDefault(); return e.shiftKey ? redo() : undo(); } if (c && k.toLowerCase() === 'y') { e.preventDefault(); return redo(); } if (c || !stage) return;
    if (e.altKey && k.startsWith('Arrow') && two() && !mark) { e.preventDefault(); if (!e.repeat) remember(); const d = e.shiftKey ? .02 : .004; setFit({ x: fit.x + (k === 'ArrowLeft' ? -d : k === 'ArrowRight' ? d : 0), y: fit.y + (k === 'ArrowUp' ? -d : k === 'ArrowDown' ? d : 0) }); changed(); return panel(); } if (e.altKey) return;
    if (k === ' ' && !(t.matches && t.matches('button,summary,a')) || k === ' ' && t.id === 'hub') { e.preventDefault(); return mark ? setMark() : toggle(); } if (typing && /^(Arrow|Home|End|Page)/.test(k)) return; if (k === 'ArrowLeft' || k === 'ArrowRight') { e.preventDefault(); return step((k === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 10 : 1)); }
    if (k === 'Enter' && mark && t === document.body) return setMark(); if (k === 'Escape') { if (mark) endMark(); else if (tool !== 'look') setTool('look'); else { sel = -1; fitOpen = false; panel(); draw(); } return; } if (mark) return; const q = k.toLowerCase();
    if ('1234'.includes(k)) setMode(['side', 'ghost', 'wipe', 'diff'][k - 1]); else if (q === 'm') startMark('a', two()); else if (q === 'l') setLoopOn(); else if (k === '[') loopHere('lo'); else if (k === ']') loopHere('hi'); else if (q === 'g') goWorst(); else if (q === 'h') setTool('look'); else if (q === 'd') setTool('line'); else if (q === 'c') setTool('circle'); else if (k === 'Home') { e.preventDefault(); go(0); } else if ((k === 'Delete' || k === 'Backspace') && sel >= 0) delShape();
  });

  /* ---------- save a picture, save a video ---------- */
  const name = ext => `moveghost-${S.mode}-${new Date().toISOString().slice(0, 10)}.${ext}`;
  function sizeOut(max) { const q = boxes(), side = S.mode === 'side'; let w = side ? q.asp * 2 : q.asp, h = 1, stack = false; if (side && q.asp > 1.05) { w = q.asp; h = 2; stack = true; } const s = Math.min(max / Math.max(w, h), 1080 / Math.min(q.asp, 1)); return { w: 2 * Math.round((w * s) / 2), h: 2 * Math.round((h * s) / 2), stack }; }
  function labels(g, W, H, cs) {
    const k = Math.min(W, H) / 1080 * (Math.min(W, H) < 700 ? 1.3 : 1), tag = (x, y, c, t) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, 30 * k, 0, 7); g.fill(); g.fillStyle = '#041018'; g.font = `800 ${34 * k}px Archivo,system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x, y + 2 * k); };
    if (cs.length === 2) { tag(cs[0].x + 54 * k, cs[0].y + 54 * k, CA, 'A'); tag(cs[1].x + 54 * k, cs[1].y + 54 * k, CB, 'B'); } else { tag(54 * k, 54 * k, CA, 'A'); tag(cs[0].mode === 1 ? W - 54 * k : 124 * k, 54 * k, CB, 'B'); }
    const t = `${E.fmtT(T, 2)} s   ${E.fmtSpeed(S.speed)}`; g.font = `700 ${32 * k}px Archivo,system-ui`; g.textAlign = 'right'; g.textBaseline = 'alphabetic'; const w = g.measureText(t).width; g.fillStyle = '#050b18c0'; g.beginPath(); g.roundRect(W - w - 62 * k, H - 86 * k, w + 36 * k, 58 * k, 29 * k); g.fill(); g.fillStyle = '#fff'; g.fillText(t, W - 44 * k, H - 46 * k); g.textAlign = 'left';
  }
  const give = (blob, n) => { const u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = n; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); };
  async function still(max) {
    if (playing) stop(true); await showT(); const q = sizeOut(max || 1920), c = document.createElement('canvas'), old = [glc.width, glc.height]; c.width = q.w; c.height = q.h; const g = c.getContext('2d'); if (!isVid()) rebuildTrail(); glc.width = q.w; glc.height = q.h; const cs = cells(q.w, q.h, { stack: q.stack }); stage.draw(A().layer, B().layer, viewOf(mats()), cs); g.drawImage(glc, 0, 0); paintInk(g, cs, false); labels(g, q.w, q.h, cs); glc.width = old[0]; glc.height = old[1]; dirty = true; return new Promise(r => c.toBlob(r, 'image/png'));
  }
  on('#savepic', async () => { try { const b = await still(); give(b, name('png')); toast('Picture saved.'); } catch (e) { toast('The picture could not be saved: ' + e.message, true); } });
  $$('[data-save]').forEach(b => b.onclick = () => $(b.dataset.save === 'pic' ? '#savepic' : '#savevid').click());
  const mime = () => (typeof MediaRecorder === 'undefined' || !HTMLCanvasElement.prototype.captureStream ? null : ['video/mp4;codecs=avc1.640028', 'video/mp4;codecs=avc1.4D0028', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find(m => MediaRecorder.isTypeSupported(m)) || null);
  const vd = $('#vid'); let vurl = null;
  on('#savevid', () => { if (playing) stop(); const [lo, hi] = bounds(), m = mime(), q = sizeOut(1920); $('#vmsg').textContent = ''; $('#vout').hidden = $('#vdl').hidden = $('#vprog').hidden = true; $('#vgo').hidden = !m; $('.ck').hidden = !m; $('#vclose').textContent = 'Close';
    $('#vinfo').textContent = m ? `The view you see now, from ${E.fmtT(lo)} s to ${E.fmtT(hi)} s at ${E.fmtSpeed(S.speed)} speed. The result is ${((hi - lo) / S.speed).toFixed(1)} s long, ${q.w} by ${q.h}, ${m.includes('mp4') ? 'MP4' : 'WebM'}, without sound. It is recorded once in real time.` : 'This browser cannot record video from a page. You can save single pictures, use the screen recording of your phone or computer, or open MoveGhost in a current Chrome or Edge.'; vd.showModal(); });
  on('#vgo', async () => {
    const [lo, hi] = bounds(), q = sizeOut(1920), c = document.createElement('canvas'), old = [glc.width, glc.height]; c.width = q.w; c.height = q.h; const g = c.getContext('2d', { alpha: false }), type = mime(), parts = []; let rec, dead = false; $('#vgo').hidden = true; $('#vprog').hidden = false; $('#vclose').textContent = 'Cancel'; $('#vmsg').textContent = 'Recording. Keep this page in front.';
    glc.width = q.w; glc.height = q.h; app.classList.add('exporting'); T = lo; for (const k of [A(), B()]) k.layer.clearTrail();
    exporting = { clean: { stack: q.stack }, frame() { g.drawImage(glc, 0, 0); paintInk(g, cur, false); if ($('#vlab').checked) labels(g, q.w, q.h, cur); $('#vprog i').style.width = E.clamp(((T - lo) / (hi - lo)) * 100, 0, 100) + '%'; }, end() { dirty = true; stop(true); setTimeout(() => rec.state !== 'inactive' && rec.stop(), 120); }, cancel() { dead = true; stop(true); if (rec && rec.state !== 'inactive') rec.stop(); else done(); } };
    const done = () => { if (!exporting) return; exporting = null; app.classList.remove('exporting'); glc.width = old[0]; glc.height = old[1]; resize(); T = lo; go(0); $('#vprog').hidden = true; $('#vclose').textContent = 'Close'; };
    try { await showT(); dirty = true; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); const st = c.captureStream(60); rec = new MediaRecorder(st, { mimeType: type, videoBitsPerSecond: 14e6 }); rec.ondataavailable = e => e.data.size && parts.push(e.data);
      rec.onstop = () => { st.getTracks().forEach(t => t.stop()); done(); if (dead) return; const b = new Blob(parts, { type: type.split(';')[0] }); if (b.size < 2000) { $('#vmsg').textContent = 'The browser gave back an empty recording. Try again with this page in front.'; $('#vgo').hidden = false; return; } if (vurl) URL.revokeObjectURL(vurl); vurl = URL.createObjectURL(b); const v = $('#vout'); v.src = vurl; v.hidden = false; const a = $('#vdl'); a.href = vurl; a.download = name(type.includes('mp4') ? 'mp4' : 'webm'); a.hidden = false; $('#vmsg').textContent = `Done: ${(b.size / 1e6).toFixed(1)} MB.`; };
      rec.onerror = () => { $('#vmsg').textContent = 'The browser stopped the recording.'; done(); }; rec.start(250); playing = true; app.classList.add('playing'); await run();
    } catch (e) { dead = true; done(); stop(true); $('#vmsg').textContent = 'Recording did not start: ' + e.message; $('#vgo').hidden = false; }
  });
  vd.addEventListener('close', () => { if (exporting) exporting.cancel(); $('#vout').pause(); });

  /* ---------- heartbeat ---------- */
  function frame(now) {
    requestAnimationFrame(frame); if (!clips.a && !clips.b) return;
    if (spin) { const dt = Math.min(.05, (now - spinT) / 1000); spinT = now; spinF += spin * dt; spin *= Math.exp(-dt * 4.2); if (Math.abs(spin) < 12) spin = 0; jogTo(spinF); if (T <= R().both.min + 1e-6 || T >= R().both.max - 1e-6) spin = 0; }
    advance(now); if (needTrail && now > needTrail && !dragging && !spin) { needTrail = 0; rebuildTrail(); } if (dirty) { dirty = false; render(); } scan(); if (uiDirty) { uiDirty = false; paintUi(); if (lastPlay !== playing) { lastPlay = playing; $('#hub').setAttribute('aria-label', mark ? $('#hubt').textContent : playing ? 'Pause' : 'Play'); draw(); } }
  }
  let lastPlay = null;
  window.MoveGhost = { onRender: null, get state() { return { T, playing, holding, loops, mode: S.mode, style: S.style, speed: S.speed, fit: { ...fit }, shapes: shapes.length, loop: { ...loop }, mark: mark && { which: mark.which, t: mark.t }, a: A() && { mark: A().mark, fps: A().fps, dur: A().dur, time: A().time, moving: A().moving, dark: A().dark }, b: B() && { mark: B().mark, fps: B().fps, dur: B().dur, k: B().k, time: B().time, moving: B().moving, dark: B().dark }, gap: { done: binDone, of: bins.length, worst: bins.length ? binT[worst()] : null, now: bins[binOf(T)] } }; }, shown, go, step, play, stop, canvas: glc, still, get cells() { return cur; }, toPx: (c, x, y) => toPx(c, x, y).map(v => v / dpr) };
  if (!stage) { $('#empty').hidden = false; $('#empty').style.cssText = 'inset:10%'; $('#empty').innerHTML = `<div><h2>This does not run here</h2><p>${why}</p></div>`; $$('button').forEach(b => b.disabled = true); return; }
  glc.addEventListener('webglcontextlost', e => { e.preventDefault(); toast('The graphics chip was reset. Reload the page to go on.', true); });
  new ResizeObserver(resize).observe(box); addEventListener('resize', resize); small.addEventListener('change', resize); document.addEventListener('visibilitychange', () => { if (document.hidden && playing && !exporting) stop(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(ui);
  requestAnimationFrame(frame); example('golf', matchMedia('(prefers-reduced-motion:reduce)').matches);
})();
