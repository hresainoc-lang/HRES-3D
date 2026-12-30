// 用無頭瀏覽器量測新舊兩版（需先 npm start，並裝有 playwright）。
//   node tools/measure.cjs count  high 1280x720 [截圖資料夾]   繪製次數、三角形、貼圖數，順便截圖
//   node tools/measure.cjs time   high 640x360                 每格時間（請單獨跑，不要同時做別的事）
//   node tools/measure.cjs leak   high 480x270                 來回傳送，看資源有沒有一直增加
// 環境變數 OLD=網址 可改拿別的版本當舊版
// 第五個參數可指定版本：old 或 new；第六個參數指定地點代號（逗號分隔）
const { chromium } = require('playwright'), fs = require('node:fs');
const VIEWS = { gate: ['校門口', -1, -29.5, Math.PI, 0.05, 0.05], hall: ['川堂', -1, 1.5, Math.PI, 0.04, 0.95], court: ['中庭', -47.5, 12.4, -1.57, 0.08, 0.05], class: ['一般教室', -28.4, 0.4, 0.7, -0.05, 0.95], ai: ['AI 中心', 60.6, -28.9, -1.84, 0.05, 0.05], ball: ['籃球場', -48.4, 75.6, 0, 0, 0.05], field: ['操場', -22, 122, 0, 0.02, 0.05] };
const [, , mode, q = 'high', size = '1280x720', out = '', only = '', names = ''] = process.argv, [width, height] = size.split('x').map(Number);
const frames = (p, n) => p.evaluate(n => new Promise(z => { const f = () => --n < 0 ? z() : requestAnimationFrame(f); f(); }), n);
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info', '--js-flags=--expose-gc'] });
  for (const version of only && only !== '-' ? [only] : ['old', 'new']) {
    const p = await b.newPage({ viewport: { width, height } }), from = Date.now(); p.on('pageerror', e => console.log('頁面錯誤', e.message)); p.on('console', m => m.type() === 'error' && console.log('主控台錯誤', m.text().slice(0, 200)));
    await p.goto(`${version === 'old' ? process.env.OLD ?? 'http://localhost:8080/baseline/index.html' : 'http://localhost:8080/index.html'}?q=${q}`); await p.waitForFunction(() => window.campus, null, { timeout: 90000 }); const loadMs = Date.now() - from;
    await p.evaluate(() => document.getElementById('play').click());
    const at = v => p.evaluate(([, x, z, yaw, pitch, y]) => { campus.goTo({ spawn: [x, z, yaw, y] }); campus.look(yaw, pitch); }, v);
    const info = () => p.evaluate(() => ({ ...campus.renderer.info.render, ...campus.renderer.info.memory }));
    if (mode === 'leak') for (let r = 0; r < 4; r++) {
      for (const v of Object.values(VIEWS)) { await at(v); await frames(p, 4); }
      console.log(JSON.stringify({ version, round: r + 1, ...await p.evaluate(() => { gc(); const m = campus.renderer.info.memory; return { geometries: m.geometries, textures: m.textures, programs: campus.renderer.info.programs.length, heapMB: +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) }; }) }));
    }
    else for (const id of names ? names.split(',') : Object.keys(VIEWS)) {
      await at(VIEWS[id]); await frames(p, mode === "time" ? 12 : 16); const row = { version, id, place: VIEWS[id][0], loadMs };
      if (mode === 'time') Object.assign(row, await p.evaluate(() => { const c = campus, gl = c.renderer.getContext(), px = new Uint8Array(4), sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); c.draw(); sync(); const t = []; let js = 0; for (let i = 0; i < 7; i++) { const a = performance.now(); c.draw(); js += performance.now() - a; sync(); t.push(performance.now() - a); } t.sort((a, b) => a - b); return { frameMs: +t[3].toFixed(1), submitMs: +(js / 7).toFixed(2) }; }));
      const { calls, triangles, geometries, textures } = await info(); Object.assign(row, { calls, triangles, geometries, textures });
      if (out && out !== '-') fs.writeFileSync(`${out}/${id}-${version}.jpg`, Buffer.from((await p.evaluate(() => { campus.draw(); return campus.renderer.domElement.toDataURL('image/jpeg', 0.86); })).split(',')[1], 'base64'));
      console.log(JSON.stringify(row));
    }
    await p.close();
  }
  await b.close();
})().catch(e => { console.error(e.message); process.exit(1); });
