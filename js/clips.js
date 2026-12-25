/* Where the pictures come from: a drawn example, or a video file that stays on this device. */
(function (root) {
  'use strict';
  const E = root.MG, RVFC = 'requestVideoFrameCallback' in HTMLVideoElement.prototype;
  const wait = ms => new Promise(r => setTimeout(r, ms)), once = (el, ev, ms) => new Promise(r => { const f = () => { clearTimeout(t); el.removeEventListener(ev, f); r(true); }, t = ms ? setTimeout(() => { el.removeEventListener(ev, f); r(false); }, ms) : 0; el.addEventListener(ev, f); });

  function Demo(stage, spec) {
    const W = 1280, H = 720, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
    const T = stage.target(W, H), L = stage.Layer(W, H); let idx = -1;
    root.MGDemo.draw(g, W, H, spec, 0, true); L.setPlate(cv); L.sens = .13;
    const c = { kind: 'demo', layer: L, name: spec.name, dur: spec.dur, fps: root.MGDemo.FPS, aspect: W / H, mark: spec.mark, k: 1, ready: true, moving: .1, darker: false, time: 0,
      show(t) { const n = E.clamp(E.frameOf(t, c.fps), 0, E.frameOf(c.dur - 1e-3, c.fps)); if (n === idx) return false; idx = n; c.time = E.midOf(n, c.fps); root.MGDemo.draw(g, W, H, spec, c.time); stage.upload(cv, T); L.setFrame(T.tex); return true; },
      seek(t) { c.show(t); return Promise.resolve(); }, play() { return Promise.resolve(); }, rate() {}, pause() {}, free() { L.free(); T.free(); } };
    c.show(c.mark); return c;
  }

  const holder = () => { let h = document.getElementById('tapes'); if (!h) { h = document.createElement('div'); h.id = 'tapes'; h.setAttribute('aria-hidden', 'true'); document.body.append(h); } return h; };
  class ClipError extends Error {}
  async function Video(stage, file, note) {
    if (!file.size) throw new ClipError('This file is empty.');
    const url = URL.createObjectURL(file), v = document.createElement('video'); v.muted = true; v.defaultMuted = true; v.playsInline = true; v.preload = 'auto'; v.disablePictureInPicture = true; v.tabIndex = -1; v.src = url; holder().append(v);
    const drop = () => { v.pause(); v.removeAttribute('src'); v.load(); v.remove(); URL.revokeObjectURL(url); };
    const fail = m => { drop(); return new ClipError(m); };
    const good = await Promise.race([once(v, 'loadeddata').then(() => 'ok'), once(v, 'error').then(() => 'bad'), wait(20000).then(() => 'slow')]);
    if (good === 'bad') throw fail('This browser cannot read this file. An MP4 with H.264 video works almost everywhere. Many phones can export or share a clip in that format.');
    if (good === 'slow') throw fail('The file did not open within 20 seconds. Try a shorter clip.');
    if (!v.videoWidth) throw fail('There is sound in this file, but no picture that this browser can show.');
    if (!isFinite(v.duration)) { v.currentTime = 1e7; await once(v, 'seeked', 4000); if (!isFinite(v.duration)) throw fail('The length of this clip is unknown, so it cannot be lined up. Save it again as MP4.'); }
    const dur = v.duration; if (dur < 0.15) throw fail('This clip is too short.');
    const k = Math.min(1, 1280 / Math.max(v.videoWidth, v.videoHeight)), W = Math.max(2, Math.round(v.videoWidth * k)), H = Math.max(2, Math.round(v.videoHeight * k)), L = stage.Layer(W, H);
    const slots = []; for (let i = 0; i < 12; i++) slots.push({ time: -1, t: null }); let live = false, shown = null, epoch = 0, seeking = null, want = null, next = 0, firstFrame = null, played = false;
    const slot = () => { const s = slots[next]; next = (next + 1) % slots.length; if (s === shown) return slot(); if (!s.t) s.t = stage.target(W, H); return s; };
    const put = (time) => { const s = slot(); stage.upload(v, s.t); s.time = time; return s; };
    const nextFrame = ms => RVFC ? new Promise(r => { let d = 0; const id = v.requestVideoFrameCallback((n, m) => { if (!d) { d = 1; clearTimeout(q); r(m.mediaTime); } }), q = setTimeout(() => { if (!d) { d = 1; v.cancelVideoFrameCallback(id); r(null); } }, ms); }) : wait(Math.min(ms, 30)).then(() => null);
    const c = { kind: 'video', layer: L, name: file.name, key: [file.name, file.size, dur.toFixed(2)].join('|'), dur, fps: 30, aspect: v.videoWidth / v.videoHeight, mark: dur / 2, k: 1, ready: false, moving: 0, darker: false, time: 0, size: [v.videoWidth, v.videoHeight], el: v,
      get ring() { return slots.filter(s => s.time >= 0); },
      get latest() { let m = 0; for (const s of slots) if (s.time > m) m = s.time; return m; },
      /* put the frame for clip time t on screen, from the frames in memory */
      show(t) { const s = E.pickFrame(slots.filter(s => s.time >= 0), t); if (!s || s === shown) return false; shown = s; c.time = s.time; L.setFrame(s.t.tex); return true; },
      /* newest request wins; everybody waits for the last one */
      seek(t) { want = E.clamp(E.snap(t, c.fps, dur), 0, Math.max(0, dur - .002)); if (seeking) return seeking; const job = (async () => { await null; while (want != null) { const w = want; want = null; live = false; epoch++; if (!v.paused) v.pause(); if (!shown || played || w < shown.time - 1e-3 || w > shown.time + 1.02 / c.fps) { played = false; const s = once(v, 'seeked', 5000), end = performance.now() + 2500; let f = nextFrame(600), m = null, before = null, tries = 0; v.currentTime = w; await s;
            while (want == null) {                                 // the old picture can arrive first, or none at all when the device is busy
              m = await f; if (!RVFC || (m != null && ((m <= w + 1e-3 && w < m + 1.05 / c.fps) || m === before)) || performance.now() > end || (m == null && tries++ > 1)) break;
              if (m != null) before = m; f = nextFrame(m == null ? 600 : 250); if (m == null) v.currentTime = w + (tries % 2 ? 1e-3 : 0);
            }
            if (want != null) continue; const n = put(m == null ? w : m); shown = null; for (const o of slots) if (o !== n) o.time = -1; c.show(1e9); } else { for (const o of slots) if (o !== shown) o.time = -1; } } seeking = null; })(); return (seeking = job); },
      async play(rate) { live = played = true; const me = ++epoch; v.playbackRate = E.clamp(rate, .0625, 16); const seen = new Promise(r => { firstFrame = r; });
        const loop = (now, m) => { if (me !== epoch) return; put(m ? m.mediaTime : v.currentTime); if (firstFrame) { firstFrame(); firstFrame = null; } c.onframe && c.onframe(); arm(); }, arm = () => { if (RVFC) v.requestVideoFrameCallback(loop); else { let last = -1; const f = () => { if (me !== epoch) return; if (v.currentTime !== last && !v.seeking) { last = v.currentTime; loop(0, null); } else requestAnimationFrame(f); }; requestAnimationFrame(f); } };
        arm(); try { await v.play(); } catch (e) { if (me === epoch) { live = false; throw e; } } await Promise.race([seen, wait(400)]); },
      rate(r) { r = E.clamp(r, .0625, 16); if (live && Math.abs(v.playbackRate - r) > .002) v.playbackRate = r; },
      pause() { live = false; epoch++; v.pause(); },
      free() { live = false; epoch++; drop(); L.free(); slots.forEach(s => s.t && s.t.free()); },
      grab(w) { const h = Math.max(2, Math.round(w / c.aspect)), q = document.createElement('canvas'); q.width = w; q.height = h; const x = q.getContext('2d', { willReadFrequently: true }); x.drawImage(v, 0, 0, w, h); return x.getImageData(0, 0, w, h); },
      setPlate(img) { const q = document.createElement('canvas'); q.width = img.width; q.height = img.height; q.getContext('2d').putImageData(img, 0, 0); L.setPlate(q); L.doMask(); } };
    /* frame rate: play a moment without anybody seeing it */
    note && note('Reading the frame rate');
    let first = 0; if (RVFC) { const times = []; v.playbackRate = .4; v.currentTime = 0; await once(v, 'seeked', 2000); try { await new Promise((res) => { const t = setTimeout(res, 1300), f = (n, m) => { times.push(m.mediaTime); if (times.length > 14) { clearTimeout(t); res(); } else v.requestVideoFrameCallback(f); }; v.requestVideoFrameCallback(f); v.play().catch(res); }); } catch (e) { /* keep 30 */ } v.pause(); v.playbackRate = 1; c.fps = E.guessFps(times); first = times.length ? times[0] % (1 / c.fps) : 0; }
    /* the empty place: middle value of pictures spread over the clip */
    note && note('Looking for the empty background');
    const pics = [], seen = [], pw = Math.max(2, Math.round(W * Math.min(1, 720 / Math.max(W, H)))), N = 13; for (let i = 0; i < N; i++) { const f = nextFrame(1500), k = once(v, 'seeked', 3000); v.currentTime = E.clamp((dur * (i + .5)) / N + (i * .5) / c.fps, 0, dur - .01); await k; const m = await f; if (m != null) seen.push(m); pics.push(c.grab(pw)); }
    c.fps = E.refineFps(c.fps, seen, first);
    const plate = E.medianPlate(pics.map(p => p.data)); let sh = 0, dk = 0; for (const p of pics) { const m = E.movingShare(p.data, plate); sh += m.share / N; dk += m.darker ? 1 : 0; }
    c.moving = sh; c.darker = dk > N / 2; c.setPlate(new ImageData(plate, pics[0].width, pics[0].height)); c.autoPlate = new ImageData(plate, pics[0].width, pics[0].height);
    c.mark = E.snap(dur / 2, c.fps, dur); c.ready = true; await c.seek(c.mark); return c;
  }
  root.MGClips = { Demo, Video, ClipError };
})(window);
