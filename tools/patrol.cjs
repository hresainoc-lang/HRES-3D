// 自動相機巡檢：固定位置、視角、路線，用連續多格畫面找閃爍；新舊版本用同一條路線比較。
//   npm start 之後： node tools/patrol.cjs 網址 輸出.json [畫質] [寬x高] [地點代號,…] [截圖資料夾]
//   例：node tools/patrol.cjs http://localhost:8080/ new.json smooth 640x360
//   兩份比較： node tools/patrol.cjs --compare 舊.json 新.json
// 每個地點量四件事（都是每百萬像素有幾個）：
//   fight 鏡頭完全不動，只把近裁切面在 13 到 15 公分之間微調 5 次。像素涵蓋的位置不變，只有深度的捨入不同，所以會變的像素一定是兩個面搶著顯示（Z-Fighting），不含邊緣鋸齒。
//         在正面、往左右各走 40 公分、各轉 20 度的位置都量，取總和的平均。
//   flip  鏡頭在 1 公釐內連續移動 8 格，亮度來回跳動的像素：Z-Fighting 加上細線、樹葉邊緣的鋸齒。
//   back  往旁邊走 1.2 公尺再走回原位，畫面和出發時不同的像素：LOD 或遮擋剔除來回不一致。
//   turn  一格內轉身 180 度，第二格和 24 格之後不同的像素：剔除慢了，東西晚出現。
const { readFileSync, writeFileSync } = require('node:fs'), PI = Math.PI;
const SPOTS = { // 名稱, x, z, 地板高, 朝向, 俯仰
  wcE: ['東側廁所入口', 59.6, 6.1, 0.95, 0.1, 0], wcEin: ['東側男廁內', 60.75, 2.9, 0.95, -0.1, -0.1], wcW: ['西側廁所入口', -61, 6, 0.95, 0, 0], wcB: ['後棟廁所入口', -60.8, 19, 0.95, PI, 0], jump: ['跳遠場', 30, 122, 0.05, 0, -0.08], stair3: ['中棟西側樓梯三樓', -14, 30, 8.15, PI, -0.05],
  park: ['停車場箭頭（截圖 1）', -68.6, -28, 0.05, 3.05, -0.12], park2: ['停車場車道旁（斜角看車）', -64.2, -27.6, 0.05, 2.35, -0.2], parkFar: ['停車場車道遠看', -68.4, -39, 0.05, PI, -0.05], cars: ['車棚', -68, 6, 0.05, 1.1, -0.05],
  moon: ['中庭圓環（截圖 4）', -59.6, 13.2, 0.95, -2.5, -0.1], moonE: ['中庭正面', -47, 12.3, 0.05, 1.57, 0.08], stair: ['中棟樓梯口（截圖 2）', -13.5, 29.5, 0.95, PI, 0.05], stairUp: ['樓梯往下看', -13.6, 35.2, 2.75, 0.2, -0.5],
  gate: ['校門口', -1, -29.5, 0.05, PI, 0.05], front: ['前棟斜看', 20, -20, 0.05, 2.6, 0.12], hall: ['川堂', -1, 1.5, 0.95, PI, 0.04], corridor2: ['二樓走廊', -40, 5, 4.55, -1.57, -0.05], class: ['一般教室', -28.4, 0.4, 0.95, 0.7, -0.05],
  library: ['圖書館人字拼地板', -1, 34, 8.15, 0.6, -0.35], office: ['學務處', 3.6, 12, 0.95, 0.4, -0.2], court: ['球場標線', -22, 88, 0.1, 1.2, -0.08], track: ['跑道標線', 20, 90, 0.08, 1.4, -0.07], trackFar: ['操場遠看', 0, 56, 0.05, PI, -0.04], kinder: ['幼兒園', -54, 23, 0.95, -1.57, -0.2], east: ['東側磚道', 80, 46, 0.06, 0.05, -0.12], ai: ['AI 中心', 74, -20, 0.05, 1, -0.05],
};
if (process.argv[2] === '--compare') {
  const [a, b] = process.argv.slice(3, 5).map(f => JSON.parse(readFileSync(f))), sum = (r, k) => r.rows.reduce((t, v) => t + v[k], 0) / r.rows.length, rows = Object.fromEntries(a.rows.map(r => { const n = b.rows.find(v => v.id === r.id) ?? {}; return [r.name, { fight前: r.fight, fight後: n.fight, flip前: r.flip, flip後: n.flip, back前: r.back, back後: n.back, turn前: r.turn, turn後: n.turn }]; }));
  console.table(rows); console.log(`平均（每百萬像素）　fight ${sum(a, 'fight').toFixed(0)} → ${sum(b, 'fight').toFixed(0)}　flip ${sum(a, 'flip').toFixed(0)} → ${sum(b, 'flip').toFixed(0)}　back ${sum(a, 'back').toFixed(0)} → ${sum(b, 'back').toFixed(0)}　turn ${sum(a, 'turn').toFixed(0)} → ${sum(b, 'turn').toFixed(0)}`); process.exit();
}
const [, , url = 'http://localhost:8080/', out = 'patrol.json', q = 'smooth', wh = '640x360', names = '', shots = ''] = process.argv, [width, height] = wh.split('x').map(Number);
(async () => {
  const { chromium } = require('playwright'), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width, height } }), rows = []; p.on('pageerror', e => console.log('頁面錯誤', e.message));
  await p.addInitScript(() => { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = f => raf(t => f(window.stopped ?? t)); }); // 量測時把時間停住：草葉不擺動、人不下沉，剩下的差異才是閃爍
  await p.goto(`${url}?q=${q}`); await p.waitForFunction(() => window.campus, null, { timeout: 90000 }); await p.evaluate(() => document.getElementById('play').click());
  const depth = await p.evaluate(async () => (await import('/dev/materials.js')).checkScene(campus)).catch(() => null); // 舊版本沒有 dev/
  if (depth) console.log(JSON.stringify(depth.stats), depth.issues.map(i => `${i.level} ${i.name} ${i.why}`));
  await p.evaluate(() => {
    const c = campus, gl = c.renderer.getContext(), frames = n => new Promise(z => { const f = () => --n < 0 ? z() : requestAnimationFrame(f); f(); });
    const grab = () => { const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, d = new Uint8Array(w * h * 4), l = new Uint8Array(w * h); c.draw(); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, d); for (let i = 0, k = 0; i < l.length; i++, k += 4) l[i] = d[k] * 0.3 + d[k + 1] * 0.59 + d[k + 2] * 0.11; return l; };
    const differ = (a, b, t = 28) => { let n = 0; for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > t) n++; return Math.round(n / a.length * 1e6); };
    window.patrol = async ([, x, z, y, yaw, pitch]) => {
      window.stopped = null; const go = (dx = 0, turn = 0) => { c.goTo({ spawn: [x + dx * Math.cos(yaw), z - dx * Math.sin(yaw), yaw + turn, y] }); c.look(yaw + turn, pitch); }; go(); await frames(14); window.stopped = performance.now(); const [px, py, pz] = [c.player.x, c.player.y, c.player.z], move = (dx, turn = 0) => { Object.assign(c.player, { x: px + dx * Math.cos(yaw), y: py, z: pz - dx * Math.sin(yaw) }); c.motion.px = c.player.x; c.motion.pz = c.player.z; c.look(yaw + turn, pitch); }; move(0); await frames(6);
      const cam = c.camera, at = cam.position.clone(), list = []; for (let k = 0; k < 8; k++) { const t = k / 7 * 0.001; cam.position.set(at.x + t * Math.cos(yaw), at.y + t * 0.4, at.z - t * Math.sin(yaw)); cam.updateMatrixWorld(); list.push(grab()); } cam.position.copy(at); cam.updateMatrixWorld();
      let flip = 0; const n = list[0].length; for (let i = 0; i < n; i++) { let turns = 0, dir = 0, ref = list[0][i]; for (let k = 1; k < 8; k++) { const d = list[k][i] - ref; if (Math.abs(d) > 16) { const s = Math.sign(d); if (s !== dir) turns++; dir = s; ref = list[k][i]; } } if (turns > 1) flip++; }
      let fight = 0; const near0 = cam.near, views = [[0, 0], [0.4, 0], [-0.4, 0], [0, 0.35], [0, -0.35]]; for (const [dx, turn] of views) { move(dx, turn); await frames(6); const shots = [0.13, 0.135, 0.14, 0.145, 0.15].map(v => { cam.near = v; cam.updateProjectionMatrix(); return grab(); }); cam.near = near0; cam.updateProjectionMatrix(); for (let i = 0; i < n; i++) { let lo = 255, hi = 0; for (const l of shots) { if (l[i] < lo) lo = l[i]; if (l[i] > hi) hi = l[i]; } if (hi - lo > 14) { fight++; if (window.mask) window.mask.push(i); } } } move(0); await frames(6);
      const first = grab(); for (let k = 1; k <= 6; k++) { move(k * 0.2); await frames(2); } const moved = differ(first, grab()); for (let k = 5; k >= 0; k--) { move(k * 0.2); await frames(2); } await frames(10); const back = differ(first, grab());
      move(0, Math.PI); await frames(12); const away = differ(first, grab()); if (!moved || !away) throw new Error('鏡頭沒有真的移動，量測無效'); move(0); await frames(1); const early = grab(); await frames(24); const turn = differ(early, grab()); return { fight: Math.round(fight / n / views.length * 1e6), flip: Math.round(flip / n * 1e6), back, turn };
    };
  });
  for (const id of names ? names.split(',') : Object.keys(SPOTS)) { const r = await p.evaluate(v => window.patrol(v), SPOTS[id]); rows.push({ id, name: SPOTS[id][0], ...r }); if (shots) await p.screenshot({ path: `${shots}/${id}.jpg`, quality: 82, type: 'jpeg' }); console.log(JSON.stringify(rows.at(-1))); }
  writeFileSync(out, JSON.stringify({ url, q, size: wh, depth, rows }, null, 1)); await b.close();
})().catch(e => { console.log(e.message); process.exit(1); });
