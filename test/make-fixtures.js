// Draws two small test clips with the frame number written into the picture as black and white blocks,
// and the same two clips without the blocks. The first 0.17 seconds show the empty place.
// The single pictures stay in the temporary folder.
// node test/make-fixtures.js  (needs playwright-core, Chrome and ffmpeg)
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright-core'), fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
(async () => {
  const b = await chromium.launch({ channel: 'chrome' }), p = await b.newPage(); await p.addScriptTag({ path: path.join(__dirname, '../js/demo.js') });
  for (const [w, fps, dur, code] of [['a', 30, 3.7, 1], ['b', 60, 2.8, 1], ['a', 30, 3.7, 0], ['b', 60, 2.8, 0]]) {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), 'mg-')), n = Math.floor(dur * fps);
    for (let i = 0; i < n; i++) fs.writeFileSync(`${d}/${i}.png`, Buffer.from((await p.evaluate(([w, i, fps, code]) => { const c = document.createElement('canvas'); c.width = 640; c.height = 360; const g = c.getContext('2d'); MGDemo.draw(g, 640, 360, MGDemo.SETS.golf[w], (i + .5) / fps, (i + .5) / fps < .17); if (code) for (let k = 0; k < 8; k++) { g.fillStyle = (i >> k) & 1 ? '#fff' : '#000'; g.fillRect(160 + k * 40, 330, 40, 30); } return c.toDataURL('image/png'); }, [w, i, fps, code])).split(',')[1], 'base64'));
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-framerate', String(fps), '-i', `${d}/%d.png`, '-c:v', 'libx264', '-crf', '24', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', path.join(__dirname, 'fixtures', `${code ? 'swing' : 'clean'}-${w}.mp4`)]);
  }
  await b.close();
})();
