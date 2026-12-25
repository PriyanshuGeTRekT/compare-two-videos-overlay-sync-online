/* MoveGhost engine: all the maths, no page, no canvas. Works in the browser (window.MG) and in node. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MG = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  /* ---------- time ----------
     T is the shared time in seconds, counted from the chosen moment (T = 0).
     A clip is {dur, fps, mark, k}; k is how fast this clip runs against the other one (1 = as filmed). */
  const frameOf = (t, fps) => Math.floor(t * fps + 1e-4);
  const midOf = (frame, fps) => (frame + 0.5) / fps;              // the middle of a frame is the safest place to seek to
  const snap = (t, fps, dur) => midOf(clamp(frameOf(t, fps), 0, Math.max(0, frameOf(dur - 1e-3, fps))), fps);
  const clipTime = (clip, T) => clip.mark + T * (clip.k || 1);
  const sharedTime = (clip, t) => (t - clip.mark) / (clip.k || 1);
  const span = c => ({ min: sharedTime(c, 0), max: sharedTime(c, c.dur) });

  /* The stretch in which both clips have a picture, and the stretch in which at least one has. */
  function ranges(a, b) {
    const sa = span(a), sb = b ? span(b) : sa;
    const both = { min: Math.max(sa.min, sb.min), max: Math.min(sa.max, sb.max) };
    if (both.max < both.min) both.max = both.min = clamp(0, sa.min, sa.max);
    return { a: sa, b: sb, both, all: { min: Math.min(sa.min, sb.min), max: Math.max(sa.max, sb.max) } };
  }
  /* "Start together": same file time in both clips, still counted from clip A's moment. */
  const startTogether = (a, b) => Object.assign({}, b, { mark: a.mark * (b.k || 1) });

  /* Whole frames from the chosen moment, so that T = 0 is always one of the steps. */
  const gridFps = (a, b) => Math.max(a.fps, b ? b.fps * (b.k || 1) : 0);
  const toGrid = (T, fps) => { const v = Math.round(T * fps) / fps; return v === 0 ? 0 : v; };
  function stepT(T, n, fps, r) {
    const lo = Math.ceil(r.min * fps - 1e-6) / fps, hi = Math.floor(r.max * fps + 1e-6) / fps;
    return clamp(toGrid(T, fps) + n / fps, Math.min(lo, hi), hi);
  }
  /* Loop: keep the leftover so that ten loops do not add up to an error. */
  function wrap(T, lo, hi) {
    const len = hi - lo;
    if (!(len > 1e-6)) return lo;
    if (T >= lo && T < hi) return T;
    return lo + ((((T - lo) % len) + len) % len);
  }

  /* Playback speed for a clip that is `err` seconds ahead (+) or behind (-) of where it should be. */
  function steer(speed, err) {
    if (Math.abs(err) < 0.004) return speed;
    return clamp(speed * (1 - clamp(err / Math.max(0.12, 0.45 * speed), -0.35, 0.35)), 0.0625, 16);
  }
  /* From the frames kept in memory, the one that is on screen at clip time t. ring: [{time}] in any order. */
  function pickFrame(ring, t) {
    let best = null, first = null;
    for (const f of ring) {
      if (!f) continue;
      if (f.time <= t + 1e-4 && (!best || f.time > best.time)) best = f;
      if (!first || f.time < first.time) first = f;
    }
    return best || first;
  }
  /* Busy devices drop frames. The newest time up to T for which every clip really has its frame in memory, or null.
     sets: [{ring, fps, at(T) -> clip time}] ; back: how far to look back in seconds. */
  function pairedTime(sets, T, back, step) {
    for (let t = T; t >= T - back - 1e-9; t -= step) if (sets.every(s => { const u = s.at(t), f = pickFrame(s.ring, u); return f && f.time <= u + 1e-3 && u - f.time < 1 / s.fps - 5e-4; })) return t;
    return null;
  }
  function guessFps(times) {
    const d = [];
    for (let i = 1; i < times.length; i++) { const x = times[i] - times[i - 1]; if (x > 0.002 && x < 0.5) d.push(x); }
    if (d.length < 3) return 30;
    d.sort((x, y) => x - y);
    const raw = 1 / d[Math.floor(d.length * 0.15)];
    let best = 30, e = 9;
    for (const f of [12, 15, 20, 23.976, 24, 25, 29.97, 30, 48, 50, 59.94, 60, 90, 100, 119.88, 120, 240]) {
      const r = Math.abs(raw / f - 1); if (r < e - 0.0004) { e = r; best = f; }
    }
    return e < 0.06 ? best : clamp(raw, 5, 240);
  }

  /* A busy device skips pictures and then the rate looks too low. Every picture time must be a whole number of frames. */
  function refineFps(guess, times, first) {
    if (times.length < 5) return guess;
    for (const k of [1, 2, 4, 8]) if (guess * k <= 250 && times.every(t => { const n = (t - first) * guess * k; return Math.abs(n - Math.round(n)) < 0.13; })) return guess * k;
    return guess;
  }

  /* ---------- fitting one clip on the other ----------
     Stage units: clip A is `aspect` wide and 1 high, its centre is 0,0. y points down.
     fit = {x, y, s, r (degrees), m (mirrored)} */
  const FIT0 = Object.freeze({ x: 0, y: 0, s: 1, r: 0, m: false });
  function boxOf(aspect, stageAspect) {                           // clip shown whole inside clip A's frame
    const h = Math.min(1, stageAspect / aspect);
    return { w: h * aspect, h };
  }
  /* [a,b,c,d,e,f]: x' = a x + c y + e, y' = b x + d y + f. From picture 0..1 to stage. */
  function matrix(box, fit) {
    const q = (fit.r * Math.PI) / 180, c = Math.cos(q) * fit.s, s = Math.sin(q) * fit.s, m = fit.m ? -1 : 1;
    const a = c * m * box.w, b = s * m * box.w, cc = -s * box.h, d = c * box.h;
    return [a, b, cc, d, fit.x - a / 2 - cc / 2, fit.y - b / 2 - d / 2];
  }
  const apply = (M, x, y) => [M[0] * x + M[2] * y + M[4], M[1] * x + M[3] * y + M[5]];
  function invert(M) {
    const D = M[0] * M[3] - M[1] * M[2] || 1e-9;
    return [M[3] / D, -M[1] / D, -M[2] / D, M[0] / D, (M[2] * M[5] - M[3] * M[4]) / D, (M[1] * M[4] - M[0] * M[5]) / D];
  }
  /* Where is the body in a mask (0..255, row by row)? Ignores a few stray pixels at each side. 0..1 units. */
  function bodyBox(mask, w, h, cut) {
    cut = cut == null ? 0.012 : cut;
    const rows = new Float64Array(h), cols = new Float64Array(w); let sum = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = mask[y * w + x] > 96 ? 1 : 0; rows[y] += v; cols[x] += v; sum += v; }
    if (sum < w * h * 0.002) return null;
    const lim = (arr) => { let i = 0, acc = 0; while (i < arr.length && acc + arr[i] <= sum * cut) acc += arr[i++]; let j = arr.length - 1; acc = 0; while (j > i && acc + arr[j] <= sum * cut) acc += arr[j--]; return [i, j + 1]; };
    const [y0, y1] = lim(rows), [x0, x1] = lim(cols);
    // the feet: middle of the lowest tenth
    const from = Math.max(y0, Math.floor(y1 - (y1 - y0) * 0.1)); let sx = 0, n = 0;
    for (let y = from; y < y1; y++) for (let x = 0; x < w; x++) if (mask[y * w + x] > 96) { sx += x + 0.5; n++; }
    return { x0: x0 / w, x1: x1 / w, y0: y0 / h, y1: y1 / h, foot: n ? sx / n / w : (x0 + x1) / 2 / w, share: sum / (w * h) };
  }
  /* Put B's body on A's body: same height, feet on the same spot. */
  function autoFit(bodyA, boxA, bodyB, boxB, mirrored) {
    const hA = (bodyA.y1 - bodyA.y0) * boxA.h, hB = (bodyB.y1 - bodyB.y0) * boxB.h;
    const s = clamp(hA / Math.max(1e-6, hB), 0.25, 4);
    const M = matrix(boxB, { x: 0, y: 0, s, r: 0, m: !!mirrored });
    const pA = [(bodyA.foot - 0.5) * boxA.w, (bodyA.y1 - 0.5) * boxA.h], pB = apply(M, bodyB.foot, bodyB.y1);
    return { x: pA[0] - pB[0], y: pA[1] - pB[1], s, r: 0, m: !!mirrored };
  }

  /* ---------- background ---------- */
  /* The empty place: the middle value of every pixel over several pictures (RGBA arrays of one size). */
  function medianPlate(pics) {
    const n = pics.length, len = pics[0].length, out = new Uint8ClampedArray(len), v = new Uint8Array(n), mid = n >> 1;
    for (let i = 0; i < len; i++) {
      if ((i & 3) === 3) { out[i] = 255; continue; }
      for (let j = 0; j < n; j++) { const x = pics[j][i]; let k = j; while (k > 0 && v[k - 1] > x) { v[k] = v[k - 1]; k--; } v[k] = x; }
      out[i] = v[mid];
    }
    return out;
  }
  /* How much of the picture differs from the background, and is that part darker than the background? */
  function movingShare(pic, plate) {
    let n = 0, dl = 0; const px = pic.length / 4;
    for (let i = 0; i < pic.length; i += 4) {
      const d = Math.max(Math.abs(pic[i] - plate[i]), Math.abs(pic[i + 1] - plate[i + 1]), Math.abs(pic[i + 2] - plate[i + 2]));
      if (d > 40) { n++; dl += pic[i] + pic[i + 1] + pic[i + 2] - plate[i] - plate[i + 1] - plate[i + 2]; }
    }
    return { share: n / px, darker: n > 0 && dl / n < -20 };
  }
  /* 0 = the bodies cover each other, 1 = they do not touch. Inputs 0..255. Nobody in one of the pictures counts as 0. */
  function gap(a, b, stride) {
    let inter = 0, uni = 0, sa = 0, sb = 0; stride = stride || 1;
    for (let i = 0; i < a.length; i += stride) { const x = a[i], y = b[i]; sa += x; sb += y; inter += Math.min(x, y); uni += Math.max(x, y); }
    return uni < 255 * 3 || Math.min(sa, sb) < 0.1 * Math.max(sa, sb) ? 0 : 1 - inter / uni;
  }

  /* ---------- drawing ---------- */
  const dist = (x, y, u, v) => Math.hypot(x - u, y - v);
  function toLine(p, s) {
    const dx = s.x2 - s.x1, dy = s.y2 - s.y1, L = dx * dx + dy * dy, t = L ? clamp(((p[0] - s.x1) * dx + (p[1] - s.y1) * dy) / L, 0, 1) : 0;
    return dist(p[0], p[1], s.x1 + t * dx, s.y1 + t * dy);
  }
  /* A circle is {x1,y1} centre and {x2,y2} a point on it. Returns {i, part} or null; part: 'a', 'b' or 'all'. */
  function hit(shapes, p, tol) {
    for (let i = shapes.length - 1; i >= 0; i--) {
      const s = shapes[i];
      if (s.type === 'line') {
        if (dist(p[0], p[1], s.x1, s.y1) < tol * 1.3) return { i, part: 'a' };
        if (dist(p[0], p[1], s.x2, s.y2) < tol * 1.3) return { i, part: 'b' };
        if (toLine(p, s) < tol) return { i, part: 'all' };
      } else {
        const r = dist(s.x1, s.y1, s.x2, s.y2), d = dist(p[0], p[1], s.x1, s.y1);
        if (dist(p[0], p[1], s.x2, s.y2) < tol * 1.3) return { i, part: 'b' };
        if (Math.abs(d - r) < tol || d < tol) return { i, part: 'all' };
      }
    }
    return null;
  }
  /* Degrees from straight up or flat, whatever is easier to read: 0..90 against the ground. */
  const lean = s => { const a = Math.abs((Math.atan2(s.y2 - s.y1, s.x2 - s.x1) * 180) / Math.PI); return a > 90 ? 180 - a : a; };

  /* ---------- undo ---------- */
  function History(max) {
    let past = [], next = [];
    return {
      push(s) { const j = JSON.stringify(s); if (past[past.length - 1] === j) return; past.push(j); if (past.length > (max || 80)) past.shift(); next = []; },
      undo(now) { if (!past.length) return null; next.push(JSON.stringify(now)); return JSON.parse(past.pop()); },
      redo(now) { if (!next.length) return null; past.push(JSON.stringify(now)); return JSON.parse(next.pop()); },
      clear() { past = []; next = []; }, get canUndo() { return past.length > 0; }, get canRedo() { return next.length > 0; }
    };
  }

  /* ---------- words ---------- */
  const sign = v => (v > 0 ? '+' : v < 0 ? '\u2212' : '');
  const fmtT = (T, d) => { d = d == null ? 2 : d; const r = Number(Math.abs(T).toFixed(d)); return (r ? sign(T) : '') + Math.abs(T).toFixed(d); };
  const fmtFrames = n => (n === 0 ? 'on the moment' : Math.abs(n) + (Math.abs(n) === 1 ? ' frame ' : ' frames ') + (n < 0 ? 'before' : 'after'));
  const fmtSpeed = s => (s >= 0.995 ? '1' : s.toFixed(2).replace(/0$/, '')) + '\u00d7';
  const fmtClock = t => { t = Math.max(0, t); const m = Math.floor(t / 60); return m + ':' + (t - m * 60).toFixed(2).padStart(5, '0'); };

  return { clamp, frameOf, midOf, snap, clipTime, sharedTime, span, ranges, startTogether, gridFps, toGrid, stepT, wrap, steer, pickFrame, pairedTime, guessFps, refineFps, FIT0, boxOf, matrix, apply, invert, bodyBox, autoFit, medianPlate, movingShare, gap, dist, hit, lean, History, fmtT, fmtFrames, fmtSpeed, fmtClock };
});
