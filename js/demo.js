/* The example clips. Nothing is filmed: each picture is drawn from a few key poses, frame by frame. */
(function (root) {
  'use strict';
  const FPS = 120, R = Math.PI / 180;
  /* ---------- key poses: smooth curves through the keys that never overshoot ---------- */
  function track(keys) {
    const n = keys.length, t = keys.map(k => k[0]), m = keys[0].length - 1, D = [];
    for (let c = 1; c <= m; c++) {
      const d = [], s = new Array(n).fill(0);
      for (let i = 0; i < n - 1; i++) d[i] = (keys[i + 1][c] - keys[i][c]) / (t[i + 1] - t[i]);
      for (let i = 1; i < n - 1; i++) if (d[i - 1] * d[i] > 0) {
        const a = t[i] - t[i - 1], b = t[i + 1] - t[i], w1 = 2 * b + a, w2 = b + 2 * a; s[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
      }
      D.push(s);
    }
    return x => {
      let i = 0; while (i < n - 2 && x >= t[i + 1]) i++;
      const h = t[i + 1] - t[i], u = Math.min(1, Math.max(0, (x - t[i]) / h)), a = u * u, b = a * u;
      return D.map((s, c) => (2 * b - 3 * a + 1) * keys[i][c + 1] + (b - 2 * a + u) * h * s[i] + (3 * a - 2 * b) * keys[i + 1][c + 1] + (b - a) * h * s[i + 1]);
    };
  }
  const mid = k => (k + 0.5) / FPS;

  /* golf keys: time, hip x, hip y, lean, head x, hands angle, hands reach, club angle, back foot up (0..1) ; angle 0 = down, + = backswing */
  const gA = track([
    [0, 0, .49, -3, 0, 5, .335, 3, 0], [.62, 0, .49, -3, 0, 5, .335, 3, 0], [.80, 0, .49, -3, 0, 9, .335, 12, 0], [1.10, -.012, .487, -4, 0, 72, .34, 96, 0], [1.52, -.02, .482, -6, .004, 160, .285, 268, 0],
    [1.66, .012, .476, -6, 0, 150, .285, 276, 0], [1.84, .035, .474, -8, -.005, 78, .32, 178, .1], [1.95, .046, .48, -9, -.01, 30, .335, 84, .25], [mid(246), .054, .487, -9, -.012, -2, .335, 1, .4],
    [2.15, .062, .492, -8, -.005, -48, .34, -70, .6], [2.32, .072, .5, -4, .01, -122, .31, -178, .85], [2.62, .082, .507, 2, .02, -164, .25, -282, 1], [3.05, .082, .507, 3, .02, -160, .245, -276, 1], [3.7, .082, .507, 3, .02, -160, .245, -276, 1]]);
  const gB = track([
    [0, 0, .478, 0, 0, 6, .32, 4, 0], [.18, 0, .478, 0, 0, 6, .32, 4, 0], [.36, -.02, .478, 2, -.01, 40, .325, 34, 0], [.62, -.055, .482, 5, -.02, 104, .325, 150, 0], [.86, -.066, .486, 7, -.024, 138, .315, 222, 0],
    [.97, -.05, .492, 4, -.02, 126, .315, 214, 0], [1.10, -.024, .502, -3, -.02, 66, .325, 122, 0], [1.18, -.01, .51, -8, -.024, 30, .33, 54, .05], [mid(150), 0, .516, -11, -.03, 3, .335, -2, .1],
    [1.36, .004, .52, -13, -.034, -44, .335, -58, .2], [1.56, .006, .518, -13, -.03, -104, .315, -140, .3], [1.86, .0, .512, -11, -.02, -138, .29, -214, .35], [2.3, -.004, .508, -9, -.02, -134, .285, -208, .3], [2.8, -.004, .508, -9, -.02, -134, .285, -208, .3]]);
  function golf(tr, contact) {
    return t => {
      const [hx, hy, ln, hd, ha, hr, ca, up] = tr(t), sx = hx + .265 * Math.sin(ln * R), sy = hy + .265 * Math.cos(ln * R);
      const H = [sx - hr * Math.sin(ha * R), sy - hr * Math.cos(ha * R)], C = [H[0] - .435 * Math.sin(ca * R), Math.max(.004, H[1] - .435 * Math.cos(ca * R))];
      const tw = Math.min(1, Math.abs(ha) / 150), f = t - contact;
      return { hip: [hx, hy], sh: [sx, sy], head: [sx + hd + Math.sin(ln * R) * .04, sy + .125], w: .1 - .045 * tw, hw: .062,
        hl: [H[0] + .012, H[1] + .006], hr: [H[0] - .012, H[1] - .01], fl: [.15, 0, 0], fr: [-.15 + .05 * up, .045 * up, up * 48], kl: 1, kr: up > .2 ? 1 : -1, el: ha < -60 ? -1 : 1, er: ha > 60 ? 1 : ha < -60 ? 1 : -1,
        club: [H, C, ca], ball: f < -.003 ? [.045, .018, -1] : [.045 + f * 4.6, .018 + f * 1.9 - f * f * .8, f], cap: 1 };
    };
  }

  /* dance keys: time, hip x, hip y, lean, head, left hand x y, right hand x y, left foot x y, right foot x y */
  const beat = .5;
  function danceKeys(o) {                                          // o: size of the arms, height of the jump, how late
    const q = o.q, l = o.late, K = [], add = (t, ...v) => K.push([t + l, ...v]);
    add(-9, 0, .49, 0, 0, .2, .46, -.2, .46, .12, 0, -.12, 0);
    add(0, 0, .49, 0, 0, .2, .46, -.2, .46, .12, 0, -.12, 0);
    add(beat * .5, .03, .465, 6, .01, .3, .6 * q, -.12, .56, .14, 0, -.12, .0);
    add(beat, .1, .485, 9, .02, .44 * q, .86, -.05, .72, .24, 0, -.08, .05);
    add(beat * 1.5, .04, .46, 0, 0, .22, .58, -.2, .58, .24, 0, -.14, 0);
    add(beat * 2, -.1, .485, -9, -.02, .05, .72, -.44 * q, .86, .08, .05, -.24, 0);
    add(beat * 2.5, -.04, .46, 0, 0, .16, .52, -.16, .52, .14, 0, -.24, 0);
    add(beat * 3, 0, .415, 0, 0, .1, .4, -.1, .4, .14, 0, -.14, 0);
    add(beat * 3.42, 0, .5 + o.jump, 0, 0, .2 * q, 1.04 + o.jump * .8, -.2 * q, 1.04 + o.jump * .8, .1, o.jump, -.1, o.jump);
    add(beat * 4, 0, .455, 0, 0, .33 * q, .82 + .16 * q, -.33 * q, .82 + .16 * q, .24, 0, -.24, 0);
    add(beat * 4.5, .03, .47, 4, .01, .43 * q, .78, -.4 * q, .7, .24, 0, -.22, 0);
    add(beat * 5, -.05, .47, -8, -.01, .4 * q, .95 * (.6 + .4 * q), -.3 * q, .5, .22, 0, -.22, 0);
    add(beat * 5.6, .06, .47, 8, .01, .3 * q, .5, -.4 * q, .95 * (.6 + .4 * q), .22, 0, -.22, 0);
    add(beat * 6.4, 0, .485, 0, 0, .13, .52, -.13, .52, .13, 0, -.13, 0);
    add(beat * 20, 0, .485, 0, 0, .13, .52, -.13, .52, .13, 0, -.13, 0);
    return track(K);
  }
  const up = (y, s) => Math.max(-1, Math.min(1, (s - .02 - y) / .14)); // elbows out when the hands are low, out again when they are high
  function dance(tr, mirror) {
    return t => {
      const [hx, hy, ln, hd, lx, ly, rx, ry, fx, fy, gx, gy] = tr(t), f = mirror ? -1 : 1, sx = hx + .265 * Math.sin(ln * R), sy = hy + .265 * Math.cos(ln * R), P = (x, y) => [x * f, y];
      const o = { hip: P(hx, hy), sh: P(sx, sy), head: P(sx + hd, sy + .128), w: .1 * f, hw: .06 * f, hl: P(hx * .5 + lx, ly), hr: P(hx * .5 + rx, ry), fl: [fx * f, fy, 0], fr: [gx * f, gy, 0], kl: f, kr: -f, el: up(ly, sy) * f, er: -up(ry, sy) * f, bun: 1 };
      return o;
    };
  }

  /* skate keys: time, x, hip above board, lean, head, front hand x y, back hand x y, front knee lift, back knee lift, board height, board angle */
  function skateKeys(o) {
    const j = o.j, c = o.pop, x0 = o.x0, v = o.v, X = t => x0 + v * t;
    const k = (t, hy, ln, hd, ax, ay, bx, by, fl, bl, by0, an) => [t, X(t), hy, ln, hd, ax, ay, bx, by, fl, bl, by0, an];
    return track([
      k(0, .455, 6, .01, .22, .62, -.2, .6, 0, 0, 0, 0), k(c - .62, .45, 7, .01, .23, .6, -.2, .6, 0, 0, 0, 0), k(c - .2, .315, 22, .03, .2, .36, -.27, .46, 0, 0, 0, 0), k(c - .07, .36, 14, .02, .24, .52, -.26, .5, .01, 0, 0, 4), k(c, .45, 6, .0, .28, .74, -.26, .7, .06, 0, .012, 24),
      k(c + .1, .43 , 6, .0, .33, .92, -.33, .84, .05, 0, .3 * j, 26 * o.tilt), k(c + .24, .33, 14, .01, .35, .8, -.36, .82, .0, 0, .56 * j, 2 + o.off), k(c + .36, .37, 10, .01, .33, .74, -.34, .78, 0, 0, .44 * j, -3), k(c + .54, .42, 6, 0, .29, .74, -.31, .72, 0, 0, 0, 0),
      k(c + .68, .33, 18, .02, .28, .42, -.26, .46, 0, 0, 0, 0), k(c + 1.0, .45, 7, .01, .23, .6, -.2, .6, 0, 0, 0, 0), k(o.dur, .455, 6, .01, .22, .62, -.2, .6, 0, 0, 0, 0)]);
  }
  function skate(tr) {
    return t => {
      const [x, hy, ln, hd, ax, ay, bx, by, fl, bl, h, an] = tr(t), g = .085, base = h + g, sx = x + .255 * Math.sin(ln * R), sy = base + hy + .255 * Math.cos(ln * R), c = Math.cos(an * R), s = Math.sin(an * R);
      const P = u => [x + u * c, base + u * s];                    // a point on the board
      const A = P(.125), B = P(-.15);
      return { hip: [x, base + hy], sh: [sx, sy], head: [sx + .03 + hd, sy + .118], w: .035, hw: .02, hl: [x + ax, base + ay], hr: [x + bx, base + by], fl: [A[0], A[1] + fl * .3, an], fr: [B[0], B[1] + bl, an], kl: 1, kr: 1, el: -1, er: -1, side: 1, board: [x, base, an], cap: 2 };
    };
  }

  /* ---------- drawing ---------- */
  function bone(a, c, l1, l2, dir) {                               // where is the knee or elbow?
    const dx = c[0] - a[0], dy = c[1] - a[1], d = Math.min(l1 + l2 - 1e-4, Math.max(Math.abs(l1 - l2) + 1e-4, Math.hypot(dx, dy))), k = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - k * k)), q = Math.hypot(dx, dy) || 1, ux = dx / q, uy = dy / q;
    return [[a[0] + ux * k - uy * h * dir, a[1] + uy * k + ux * h * dir], [a[0] + ux * d, a[1] + uy * d]];
  }
  function limb(g, a, b, ra, rb, col) {
    const an = Math.atan2(b[1] - a[1], b[0] - a[0]), d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6, q = Math.acos(Math.max(-1, Math.min(1, (ra - rb) / d)));
    g.fillStyle = col; g.beginPath(); g.arc(a[0], a[1], ra, an + q, an - q + Math.PI * 2); g.arc(b[0], b[1], rb, an - q, an + q); g.closePath(); g.fill();
  }
  const dot = (g, p, r, col) => { g.fillStyle = col; g.beginPath(); g.arc(p[0], p[1], r, 0, 7); g.fill(); };
  function foot(g, f, dir, col) { g.save(); g.translate(f[0], f[1]); g.rotate(-Math.abs(f[2]) * R * dir); limb(g, [-.012 * dir, .022], [.062 * dir, .016], .021, .015, col); g.restore(); }

  function figure(g, p, c) {
    const S = p.sh, H = p.hip, sl = [S[0] + p.w, S[1] - .012], sr = [S[0] - p.w, S[1] - .012], hl = [H[0] + p.hw, H[1]], hr = [H[0] - p.hw, H[1]];
    const ankle = f => [f[0], f[1] + .045];
    const leg = (h, f, k, a, b) => { const [n, e] = bone(h, ankle(f), .235, .235, k); limb(g, h, n, .05, .037, a); limb(g, n, e, .036, .024, b); };
    const arm = (s, h, k, a, b) => { const [n, e] = bone(s, h, .18, .175, k); limb(g, s, n, .036, .028, a); limb(g, n, e, .027, .019, b); dot(g, e, .025, c.hand); };
    if (p.board) { const [x, y, a] = p.board; g.save(); g.translate(x, y); g.rotate(a * R); dot(g, [.15, -.045], .03, c.wheel); dot(g, [-.15, -.045], .03, c.wheel); limb(g, [-.2, -.012], [.2, -.012], .013, .013, c.deck); limb(g, [.2, -.012], [.262, .022], .013, .01, c.deck); limb(g, [-.2, -.012], [-.262, .022], .013, .01, c.deck); g.restore(); }
    if (p.side) { arm(sr, p.hr, p.er, c.shirt2, c.skin2); leg(hr, p.fr, p.kr, c.leg2, c.leg2); foot(g, p.fr, 1, c.shoe2); }
    else { leg(hr, p.fr, p.kr, c.leg2, c.leg2); foot(g, p.fr, -1, c.shoe); }
    leg(hl, p.fl, p.kl, c.leg, c.leg); foot(g, p.fl, 1, c.shoe);
    // chest: shoulders and hips as one smooth shape
    g.fillStyle = c.shirt; g.beginPath(); const w = Math.abs(p.w) + .034, h = Math.abs(p.hw) + .044, ux = S[0] - H[0], uy = S[1] - H[1], L = Math.hypot(ux, uy), nx = uy / L, ny = -ux / L;
    const q = (o, u, v) => [o[0] + nx * u + (ux / L) * v, o[1] + ny * u + (uy / L) * v];
    const pts = [q(S, w, -.03), q(S, w * .72, .024), q(S, -w * .72, .024), q(S, -w, -.03), q(H, -h * .9, .1), q(H, -h, -.03), q(H, h, -.03), q(H, h * .9, .1)];
    g.moveTo((pts[7][0] + pts[0][0]) / 2, (pts[7][1] + pts[0][1]) / 2); pts.forEach((a, i) => { const b = pts[(i + 1) % 8]; g.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); }); g.closePath(); g.fill();
    limb(g, [S[0], S[1]], [S[0] + (p.head[0] - S[0]) * .6, S[1] + .07], .03, .026, c.skin2);
    if (p.bun) dot(g, [p.head[0] - .035 * (p.w > 0 ? 1 : -1), p.head[1] + .066], .034, c.hair);
    dot(g, p.head, .066, c.skin);
    if (p.bun) { g.fillStyle = c.hair; g.beginPath(); g.arc(p.head[0], p.head[1], .068, .25, Math.PI - .25); g.closePath(); g.fill(); }
    if (p.cap) { g.fillStyle = c.cap; g.beginPath(); g.arc(p.head[0], p.head[1] + .004, .07, 0, Math.PI); g.closePath(); g.fill(); limb(g, [p.head[0] + (p.cap === 2 ? -.12 : -.045), p.head[1] + .012], [p.head[0] + (p.cap === 2 ? .02 : .075), p.head[1] + .012], .009, .009, c.cap); }
    if (p.club) { const [a, b, an] = p.club; limb(g, [a[0] + .05 * Math.sin(an * R), a[1] + .05 * Math.cos(an * R)], a, .011, .011, c.grip); limb(g, a, b, .0062, .005, c.club); const m = [Math.cos(an * R), -Math.sin(an * R)]; limb(g, [b[0] - m[0] * .01, b[1] - m[1] * .01 + .008], [b[0] + m[0] * .035, b[1] + m[1] * .035 + .008], .013, .017, c.club); }
    arm(sr, p.hr, p.er, c.shirt2, c.skin); arm(sl, p.hl, p.el, c.shirt, c.skin);
    if (p.ball) { const [x, y, f] = p.ball; if (f > 0) { const k = Math.min(f, .05); g.strokeStyle = c.streak; g.lineWidth = .016; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - 4.6 * k, y - 1.7 * k); g.lineTo(x, y); g.stroke(); } dot(g, [x, y], .018, '#fff'); if (f >= 0 && f < .14) { g.globalAlpha = 1 - f / .14; g.strokeStyle = '#fff'; g.lineWidth = .008; for (let i = 0; i < 5; i++) { const a = (25 + i * 32) * R, r = .03 + f * .9; g.beginPath(); g.moveTo(.045 + Math.cos(a) * r, .018 + Math.sin(a) * r); g.lineTo(.045 + Math.cos(a) * (r + .035), .018 + Math.sin(a) * (r + .035)); g.stroke(); } g.globalAlpha = 1; } }
  }

  const grad = (g, x0, y0, x1, y1, ...c) => { const q = g.createLinearGradient(x0, y0, x1, y1); c.forEach((k, i) => q.addColorStop(i / (c.length - 1), k)); return q; };
  const box = (g, x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  /* the places, in a 1280 x 720 picture; `f` is the floor line */
  const PLACES = {
    range(g, W, H, f) { box(g, 0, 0, W, f, grad(g, 0, 0, 0, f, '#0d1b33', '#1d3553')); g.fillStyle = '#122640'; g.beginPath(); g.moveTo(0, f); for (let x = 0; x <= W; x += 20) g.lineTo(x, f - 74 - 34 * Math.sin(x / 190) - 16 * Math.sin(x / 67 + 1)); g.lineTo(W, f); g.fill(); for (const x of [150, 420, 1010, 1190]) { box(g, x, f - 210 + (x % 60), 4, 210, '#24415f'); box(g, x - 16, f - 214 + (x % 60), 36, 9, '#4a6c8c'); } box(g, 0, f, W, H - f, grad(g, 0, f, 0, H, '#1d4038', '#10251f')); for (let i = 0; i < 7; i++) { g.fillStyle = '#ffffff08'; g.beginPath(); const x = -200 + i * 260; g.moveTo(W / 2 + (x - W / 2) * .5, f); g.lineTo(W / 2 + (x + 130 - W / 2) * .5, f); g.lineTo(x + 130, H); g.lineTo(x, H); g.fill(); } },
    garden(g, W, H, f) { box(g, 0, 0, W, f, grad(g, 0, 0, 0, f, '#1a1a33', '#3b2b41')); for (let x = -10; x < W; x += 58) { box(g, x, f - 190, 52, 190, x % 116 ? '#33263a' : '#382a40'); g.fillStyle = '#33263a'; g.beginPath(); g.moveTo(x, f - 190); g.lineTo(x + 26, f - 212); g.lineTo(x + 52, f - 190); g.fill(); } box(g, 0, f - 150, W, 10, '#46344c'); box(g, 0, f - 50, W, 10, '#46344c'); box(g, 1070, f - 300, 26, 300, '#2a1f30'); for (const [x, y, r] of [[1082, f - 350, 96], [1010, f - 310, 66], [1160, f - 312, 74]]) dot(g, [x, y], r, '#273245'); box(g, 0, f, W, H - f, grad(g, 0, f, 0, H, '#2b3f36', '#18241f')); },
    studio(g, W, H, f) { box(g, 0, 0, W, f, grad(g, 0, 0, W, f, '#14203c', '#1b2b4d', '#14203c')); for (let i = 0; i < 5; i++) { const x = 40 + i * 244; box(g, x, 70, 224, f - 130, grad(g, x, 70, x + 224, f, '#1c2f52', '#243c63')); g.fillStyle = '#ffffff09'; g.beginPath(); g.moveTo(x + 60, 70); g.lineTo(x + 120, 70); g.lineTo(x + 40, f - 60); g.lineTo(x, f - 60); g.lineTo(x, 280); g.fill(); } box(g, 0, f - 214, W, 7, '#3b5680'); box(g, 0, f, W, H - f, grad(g, 0, f, 0, H, '#3a3245', '#221d2c')); for (let i = 1; i < 5; i++) box(g, 0, f + i * i * 6, W, 2, '#00000040'); },
    room(g, W, H, f) { box(g, 0, 0, W, f, grad(g, 0, 0, 0, f, '#2a2136', '#352a40')); box(g, 120, 120, 230, 250, '#4a3c56'); box(g, 132, 132, 206, 226, grad(g, 0, 130, 0, 360, '#1b2747', '#2b3a63')); box(g, 231, 132, 8, 226, '#4a3c56'); box(g, 132, 240, 206, 8, '#4a3c56'); box(g, 940, f - 120, 300, 120, '#3f3049'); box(g, 925, f - 78, 330, 60, '#4b3a55'); box(g, 868, f - 260, 7, 260, '#54435f'); g.fillStyle = '#6b5670'; g.beginPath(); g.moveTo(838, f - 256); g.lineTo(905, f - 256); g.lineTo(890, f - 312); g.lineTo(853, f - 312); g.fill(); box(g, 0, f - 14, W, 14, '#46384f'); box(g, 0, f, W, H - f, grad(g, 0, f, 0, H, '#2c2432', '#1b1620')); },
    park(g, W, H, f) { box(g, 0, 0, W, f, grad(g, 0, 0, 0, f, '#101d38', '#27375a')); for (let i = 0, x = 0; x < W; i++) { const w = 60 + (i * 47) % 70, h = 90 + (i * 83) % 150; box(g, x, f - h - 40, w, h + 40, i % 2 ? '#182846' : '#1b2d4e'); x += w + 6; } g.fillStyle = '#2f4263'; g.beginPath(); g.moveTo(W, f - 150); g.lineTo(1190, f - 150); g.quadraticCurveTo(1090, f - 4, 960, f); g.lineTo(W, f); g.fill(); box(g, 1186, f - 156, 94, 7, '#6c86ad'); box(g, 0, f, W, H - f, grad(g, 0, f, 0, H, '#2b3a55', '#1a2438')); },
    lot(g, W, H, f) { box(g, 0, 0, W, f, grad(g, 0, 0, 0, f, '#2a2030', '#46323f')); box(g, 0, f - 170, W, 170, '#3a2b38'); for (let y = 0; y < 5; y++) for (let x = -60; x < W; x += 92) box(g, x + (y % 2) * 46, f - 166 + y * 34, 88, 30, (x + y) % 3 ? '#402f3d' : '#443341'); box(g, 0, f, W, H - f, grad(g, 0, f, 0, H, '#352c38', '#201a23')); for (let i = 0; i < 6; i++) { g.fillStyle = '#6b5a6622'; g.beginPath(); const x = i * 260 - 60; g.moveTo(x + 90, f + 8); g.lineTo(x + 98, f + 8); g.lineTo(x + 26, H); g.lineTo(x + 8, H); g.fill(); } }
  };
  const COLD = { shirt: '#dff1ff', shirt2: '#b9d3ea', skin: '#e8d6c8', skin2: '#c3ad9f', leg: '#8ba6c8', leg2: '#748eb0', shoe: '#ffffff', shoe2: '#c9d5e4', hand: '#ffffff', cap: '#ffffff', hair: '#a9b8cf', club: '#f4f8ff', grip: '#9fb0c6', streak: '#ffffff88', deck: '#e8c99a', wheel: '#ffffff' };
  const WARM = { shirt: '#ffe9cf', shirt2: '#e2c4a4', skin: '#ecd3bd', skin2: '#c4a48e', leg: '#b39a94', leg2: '#97807c', shoe: '#ffffff', shoe2: '#d8cbc4', hand: '#fff8ee', cap: '#ffd9a8', hair: '#c79f87', club: '#fff6ea', grip: '#b8a294', streak: '#ffffff88', deck: '#d9b48e', wheel: '#fff4e4' };

  const SETS = {
    golf: { title: 'Golf swing', word: 'contact', hint: 'the club meets the ball', loop: [-1.02, .62], a: { name: 'Reference swing', dur: 3.7, mark: mid(246), pose: golf(gA, mid(246)), place: 'range', col: COLD, x: .47, s: .66, f: .875 }, b: { name: 'Your swing', dur: 2.8, mark: mid(150), pose: golf(gB, mid(150)), place: 'garden', col: WARM, x: .55, s: .575, f: .84 } },
    dance: { title: 'Dance move', word: 'landing', hint: 'both feet land with the arms up', loop: [-1.2, 1.1], a: { name: 'Teacher', dur: 4.4, mark: mid(312), pose: dance(danceKeys({ q: 1, jump: .13, late: .604 })), place: 'studio', col: COLD, x: .5, s: .64, f: .875 }, b: { name: 'You, filmed in a mirror', dur: 3.9, mark: mid(196), pose: dance(danceKeys({ q: .78, jump: .06, late: -.3625 }), true), place: 'room', col: WARM, x: .5, s: .56, f: .85 } },
    skate: { title: 'Skate ollie', word: 'pop', hint: 'the tail hits the ground', loop: [-.62, .75], a: { name: 'Clean ollie', dur: 2.9, mark: mid(162), pose: skate(skateKeys({ j: .92, pop: mid(162), x0: -.98, v: .72, tilt: 1, off: 0, dur: 2.9 })), place: 'park', col: COLD, x: .5, s: .56, f: .87 }, b: { name: 'Your ollie', dur: 2.5, mark: mid(110), pose: skate(skateKeys({ j: .5, pop: mid(110), x0: -.52, v: .6, tilt: 1.25, off: 12, dur: 2.5 })), place: 'lot', col: WARM, x: .47, s: .52, f: .85 } }
  };
  function draw(ctx, W, H, spec, t, empty) {
    ctx.setTransform(W / 1280, 0, 0, H / 720, 0, 0); PLACES[spec.place](ctx, 1280, 720, spec.f * 720);
    if (empty) return ctx.setTransform(1, 0, 0, 1, 0, 0);
    const p = spec.pose(t), k = spec.s * H;
    ctx.setTransform(k, 0, 0, -k, spec.x * W, spec.f * H + .012 * H);
    // soft shadow on the floor
    ctx.save(); const hx = p.hip[0]; ctx.fillStyle = 'rgba(0,0,0,.09)'; for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.ellipse(hx, .0, .1 + .055 * i, .012 + .005 * i, 0, 0, 7); ctx.fill(); } ctx.restore();
    figure(ctx, p, spec.col); ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
  root.MGDemo = { FPS, SETS, draw, W: 1280, H: 720 };
})(typeof self !== 'undefined' ? self : globalThis);
