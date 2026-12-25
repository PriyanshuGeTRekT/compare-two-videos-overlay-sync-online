/* The picture: two clips -> body masks -> trails -> one tinted image. WebGL 2, everything on this device. */
(function (root) {
  'use strict';
  const VS = `#version 300 es
void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;
  const HEAD = `#version 300 es
precision highp float; precision highp sampler2D; out vec4 o;`;
  const FS = {
    copy: HEAD + `uniform sampler2D t; uniform vec2 size; uniform float flat1;
void main(){ vec2 u = gl_FragCoord.xy / size, d = .25 / size; vec4 c = texture(t,u+d) + texture(t,u-d) + texture(t,u+vec2(d.x,-d.y)) + texture(t,u+vec2(-d.x,d.y)); o = vec4(c.rgb * .25, 1.); }`,
    mask: HEAD + `uniform sampler2D f, p; uniform vec2 size; uniform float th;
float d(vec2 u){ vec3 a = abs(texture(f,u).rgb - texture(p,u).rgb); return max(a.r, max(a.g, a.b)); }
void main(){ vec2 u = gl_FragCoord.xy / size, e = .7 / size; float v = d(u)*.4 + (d(u+e)+d(u-e)+d(u+vec2(e.x,-e.y))+d(u+vec2(-e.x,e.y)))*.15; o = vec4(smoothstep(th, th * 1.7 + .03, v), 0., 0., 1.); }`,
    trail: HEAD + `uniform sampler2D old, m; uniform vec2 size; uniform float keep, stamp;
void main(){ vec2 u = gl_FragCoord.xy / size, e = 1.15 / size; float c = texture(m,u).r, lo = min(min(texture(m,u+vec2(e.x,0.)).r, texture(m,u-vec2(e.x,0.)).r), min(texture(m,u+vec2(0.,e.y)).r, texture(m,u-vec2(0.,e.y)).r));
float hi = max(max(texture(m,u+vec2(e.x,0.)).r, texture(m,u-vec2(e.x,0.)).r), max(texture(m,u+vec2(0.,e.y)).r, texture(m,u-vec2(0.,e.y)).r)); o = vec4(max(texture(old,u).r * keep, max(c - lo, (hi - c) * .5) * stamp), 0., 0., 1.); }`,
    pair: HEAD + `uniform sampler2D ma, mb; uniform vec2 size; uniform float asp, two; uniform mat3x2 ia, ib;
float g(sampler2D t, vec2 u){ return any(lessThan(u,vec2(0.))) || any(greaterThan(u,vec2(1.))) ? 0. : texture(t,u).r; }
void main(){ vec2 w = (gl_FragCoord.xy / size - .5) * vec2(asp, 1.); o = vec4(g(ma, ia * vec3(w,1.)), two * g(mb, ib * vec3(w,1.)), 0., 1.); }`,
    show: HEAD + `uniform sampler2D fa, fb, ma, mb, ta, tb; uniform mat3x2 ia, ib; uniform vec4 world; uniform vec2 org; uniform float height, asp;
uniform int mode, style; uniform vec2 has, dark, plate; uniform float mixv, wipe, back, trail, glow;
const vec3 CA = vec3(.13,.90,1.), CB = vec3(1.,.34,.27), INK = vec3(.020,.042,.090);
float inside(vec2 u){ vec2 d = min(u, 1. - u); return smoothstep(0., .0015, min(d.x, d.y)); }
struct Clip { vec3 rgb; float i, l, m, h, t; };
Clip get(sampler2D f, sampler2D m, sampler2D t, vec2 u, float has, float plate, float dark){
  Clip c; c.i = inside(u) * has; c.rgb = texture(f,u).rgb * c.i; c.l = dot(c.rgb, vec3(.299,.587,.114));
  c.m = texture(m,u).r * c.i * plate; c.h = (textureLod(m,u,3.).r * .35 + textureLod(m,u,4.3).r * .4 + textureLod(m,u,5.4).r * .45) * c.i * plate; c.t = texture(t,u).r * c.i * plate;
  c.l = mix(c.l, (1. - c.l) * c.i, dark); return c; }
float lift(float l){ return l * (.34 + 1.35 * l); }
vec3 inkblue(vec3 c){ float l = dot(c, vec3(.299,.587,.114)); return mix(c, vec3(.30,.62,1.35) * l * 1.25, .8 * (1. - smoothstep(.10, .34, l))); }
float tone(float l){ return mix(.30, 1.0, l * l * .35 + l * .65); }
vec3 solo(Clip c, vec3 col, vec3 dim, float natural){
  if (style == 2 || natural > .5) return c.rgb;
  if (style == 1) return col * c.l + INK * .5;
  return mix(inkblue(dim * lift(c.l) * back) + INK, col * tone(c.l), c.m); }
void main(){
  vec2 px = vec2(gl_FragCoord.x - org.x, height - gl_FragCoord.y - org.y); vec2 w = world.xy + px * world.zw;
  Clip a = get(fa,ma,ta, ia * vec3(w,1.), has.x, plate.x, dark.x), b = get(fb,mb,tb, ib * vec3(w,1.), has.y, plate.y, dark.y);
  vec3 dimA = vec3(.14,.66,1.), dimB = vec3(1.,.37,.40), c;
  float frame = inside(w / vec2(asp, 1.) + .5); a.i *= frame; b.i *= frame; a.m *= frame; b.m *= frame; a.h *= frame; b.h *= frame; a.t *= frame; b.t *= frame; a.l *= frame; b.l *= frame;
  vec2 g = abs(fract(w * 8. + .5) - .5) / (world.z * 8.); float grid = (1. - min(min(g.x, g.y), 1.)) * .035;
  vec3 paper = INK + vec3(.4,.65,1.) * grid;
  float wa = min(1., 2. - 2. * mixv), wb = min(1., 2. * mixv), ta = a.t * trail, tb = b.t * trail;
  if (mode == 3 || mode == 4) {                       // one clip on its own, true colours
    Clip s = a; vec3 col = CA; if (mode == 4) { s = b; col = CB; }
    c = mix(paper, s.rgb, s.i) + col * (min(s.h, 1.) * (1. - s.m) * glow * .55 + s.t * trail * .85);
  } else if (mode == 1) {                             // wipe
    float k = smoothstep(-.6, .6, (w.x - wipe) / world.z);
    c = mix(mix(paper, solo(a, CA, dimA, 0.) + CA * (ta * .7 + a.h * (1. - a.m) * glow * .2), a.i), mix(paper, solo(b, CB, dimB, 0.) + CB * (tb * .7 + b.h * (1. - b.m) * glow * .2), b.i), k);
  } else if (mode == 2) {                             // difference
    if (style == 2) c = abs(a.rgb - b.rgb) * 1.5;
    else if (style == 1) c = INK * .4 + CA * max(a.l - b.l, 0.) * 1.7 + CB * max(b.l - a.l, 0.) * 1.7;
    else { float m = min(a.m, b.m), t = max(tone(a.l) * a.m, tone(b.l) * b.m); c = INK * .7 + (dimA * lift(a.l) + dimB * lift(b.l)) * back * .2; c = c * (1. - max(a.m, b.m)) + vec3(.10,.15,.26) * (.4 + t) * m; c += CA * (a.m - m) * tone(a.l) + CB * (b.m - m) * tone(b.l); c += (CA * max(a.h - b.h, 0.) + CB * max(b.h - a.h, 0.)) * .3 * glow * (1. - max(a.m, b.m)); }
    c = mix(paper, c, max(a.i, b.i));
  } else if (style == 2) {                            // plain see-through
    float k = b.i * mix(mixv, 1., 1. - a.i); c = mix(mix(paper, a.rgb, a.i), b.rgb, k * (a.i > 0. ? 1. : wb));
  } else if (style == 1) {                            // whole picture in two colours: equal light turns white
    float x = a.l * wa, y = b.l * wb, m = min(x, y); c = mix(paper, INK * .35 + vec3(m) + CA * (x - m) + CB * (y - m), max(a.i, b.i));
  } else {                                            // moving bodies in two colours
    float x = a.m * wa, y = b.m * wb, m = min(x, y), t = max(tone(a.l) * step(.001, x), tone(b.l) * step(.001, y));
    c = INK * 1.05 + inkblue((dimA * lift(a.l) * wa + dimB * lift(b.l) * wb) * back); c = mix(paper, c, max(a.i, b.i)); c *= 1. - max(x, y) * .94;
    c += CA * (x - m) * tone(a.l) + CB * (y - m) * tone(b.l) + vec3(1.) * m * t;
    c += CA * a.h * wa * (1. - x) * .24 * glow + CB * b.h * wb * (1. - y) * .24 * glow + (CA * ta * wa * (1. - x) + CB * tb * wb * (1. - y)) * .8;
  }
  o = vec4(c, 1.);
}`
  };
  function Stage(canvas) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    if (!gl) return null;
    const prog = {};
    for (const k in FS) {
      const p = gl.createProgram();
      for (const [t, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS[k]]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS) && !gl.isContextLost()) throw Error(k + ': ' + gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
      gl.linkProgram(p); const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = [gl.getUniformLocation(p, a.name), a.type]; }
      prog[k] = { p, u };
    }
    gl.bindVertexArray(gl.createVertexArray()); gl.disable(gl.DITHER); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    function run(name, target, w, h, vals, box) {
      const q = prog[name]; gl.useProgram(q.p); gl.bindFramebuffer(gl.FRAMEBUFFER, target); if (box) { gl.viewport(box[0], box[1], box[2], box[3]); gl.enable(gl.SCISSOR_TEST); gl.scissor(box[0], box[1], box[2], box[3]); } else gl.viewport(0, 0, w, h);
      let unit = 0;
      for (const k in vals) { const e = q.u[k]; if (!e) continue; const [l, t] = e, v = vals[k];
        if (t === gl.SAMPLER_2D) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v); gl.uniform1i(l, unit++); }
        else if (t === gl.FLOAT) gl.uniform1f(l, v); else if (t === gl.INT) gl.uniform1i(l, v); else if (t === gl.FLOAT_VEC2) gl.uniform2fv(l, v); else if (t === gl.FLOAT_VEC4) gl.uniform4fv(l, v); else gl.uniformMatrix3x2fv(l, false, v); }
      gl.drawArrays(gl.TRIANGLES, 0, 3); if (box) gl.disable(gl.SCISSOR_TEST);
    }
    function texture(w, h, fmt, mip) {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); const levels = mip ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1;
      gl.texStorage2D(gl.TEXTURE_2D, levels, fmt, w, h); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t;
    }
    function target(w, h, fmt, mip) { const tex = texture(w, h, fmt, mip), fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); return { tex, fbo, w, h, free() { gl.deleteTexture(tex); gl.deleteFramebuffer(fbo); } }; }
    const black = target(4, 4, gl.RGBA8), upTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, upTex); for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
    /* picture, canvas or video -> a target of our own size */
    function upload(src, tgt) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, upTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); run('copy', tgt.fbo, tgt.w, tgt.h, { t: upTex, size: [tgt.w, tgt.h] }); }

    /* everything that belongs to one clip */
    function Layer(w, h) {
      const k = Math.min(1, 720 / Math.max(w, h)), mw = Math.max(8, Math.round(w * k)), mh = Math.max(8, Math.round(h * k)), mask = target(mw, mh, gl.R8, true); let tr = [target(mw, mh, gl.R8), target(mw, mh, gl.R8)], lastStamp = null, lastT = null, dirtyTrail = false;
      const L = { w, h, frame: black.tex, plate: null, sens: .16, mask, get trail() { return tr[0].tex; }, plateT: null, hasFrame: false,
        setPlate(src) { if (!src) { L.plate = null; return; } if (!L.plateT) L.plateT = target(Math.min(1280, w), Math.min(1280, h), gl.RGBA8); upload(src, L.plateT); L.plate = L.plateT.tex; },
        clearTrail() { if (!dirtyTrail) { lastStamp = lastT = null; return; } for (const t of tr) { gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); } lastStamp = lastT = null; dirtyTrail = false; },
        doMask() { if (!L.plate) return; run('mask', mask.fbo, mw, mh, { f: L.frame, p: L.plate, size: [mw, mh], th: L.sens }); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, mask.tex); gl.generateMipmap(gl.TEXTURE_2D); },
        setFrame(tex) { L.frame = tex; L.hasFrame = true; L.doMask(); },
        /* leave a thin outline every `gap` seconds of the move */
        stamp(T, gap, keep) { if (!L.plate) return; const n = Math.floor(T / gap + 1e-6); if (lastT != null && (T < lastT - 1e-4 || T > lastT + .5)) L.clearTrail(); if (n !== lastStamp) { run('trail', tr[1].fbo, mw, mh, { old: tr[0].tex, m: mask.tex, size: [mw, mh], keep, stamp: 1 }); tr.reverse(); lastStamp = n; dirtyTrail = true; } lastT = T; },
        free() { mask.free(); tr.forEach(t => t.free()); if (L.plateT) L.plateT.free(); } };
      return L;
    }
    const small = {};
    function readPair(A, B, ia, ib, asp, w) {                    // both masks as the stage sees them, small, for measuring
      const h = Math.max(8, Math.round(w / asp)), key = w + 'x' + h, t = small[key] || (small[key] = target(w, h, gl.RGBA8)), buf = t.buf || (t.buf = new Uint8Array(w * h * 4));
      run('pair', t.fbo, w, h, { ma: A.mask.tex, mb: B ? B.mask.tex : black.tex, two: B ? 1 : 0, size: [w, h], asp, ia, ib: ib || ia }); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf);
      const a = t.a || (t.a = new Uint8Array(w * h)), b = t.b || (t.b = new Uint8Array(w * h)); for (let i = 0; i < a.length; i++) { a[i] = buf[i * 4]; b[i] = buf[i * 4 + 1]; } return { a, b, w, h };
    }
    /* cells: [{x, y, w, h, mode, world:[x0,y0,sx,sy]}] in canvas pixels, y down */
    function draw(A, B, v, cells) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(.016, .034, .075, 1); gl.clear(gl.COLOR_BUFFER_BIT);
      for (const c of cells) run('show', null, 0, 0, { fa: A ? A.frame : black.tex, fb: B ? B.frame : black.tex, ma: A ? A.mask.tex : black.tex, mb: B ? B.mask.tex : black.tex, ta: A ? A.trail : black.tex, tb: B ? B.trail : black.tex, ia: v.ia, ib: v.ib, world: c.world, org: [c.x, c.y], height: canvas.height, asp: v.asp,
        mode: c.mode, style: v.style, has: [A && A.hasFrame ? 1 : 0, B && B.hasFrame ? 1 : 0], dark: [v.darkA ? 1 : 0, v.darkB ? 1 : 0], plate: [A && A.plate ? 1 : 0, B && B.plate ? 1 : 0], mixv: v.mix, wipe: v.wipe, back: v.back, trail: v.trail, glow: 1 }, [c.x, canvas.height - c.y - c.h, c.w, c.h]);
    }
    return { gl, canvas, target: (w, h) => target(w, h, gl.RGBA8), upload, Layer, readPair, draw };
  }
  root.MGStage = Stage;
})(window);
