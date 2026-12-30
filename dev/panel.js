import { checkScene } from './materials.js';
// 開發者除錯介面。網址加 ?debug 才會載入；驗證在背景執行緒跑一次，遊戲每一格不做任何檢測。
const RED = '#d92d20', ORANGE = '#e8790c', YELLOW = '#e0b400', GREEN = '#1e9e4a';
const LEVEL = { error: ['嚴重', RED], warn: ['疑似', ORANGE], minor: ['輕微', YELLOW], ok: ['通過', GREEN] };
const MODES = [
  ['normal', '正常畫面', '不畫任何標示。'],
  ['wire', '線框', '所有材質改用線框。'],
  ['bounds', '外框', '鏡頭 12 公尺內每個構件的外框（藍）。'],
  ['solid', '碰撞體', '鏡頭 15 公尺內實際擋住人的方塊（紫）；黃框是玩家的身體。打開的門不擋路，所以不會出現。'],
  ['overlap', '交疊', '重複模型、穿模、可以走進去的實體。', ['重複模型', '穿模', '穿過實體', '空氣牆']],
  ['zfight', '閃爍疑似', '同方向的兩個面太接近，會搶著顯示（Z-Fighting）。', ['共平面', '材質與深度']],
  ['float', '懸空與陷入', '沒有連到地面的構件，以及碰撞高度與看到的表面不一致的地方。', ['懸空', '陷入', '腳下懸空', '腳陷入', '高處墜落', '掉出場景']],
  ['joint', '接合', '綠色：符合接合規則；其他顏色：不符合規則或形狀本身有問題。', ['穿模', '自我交叉', '反向面', '退化三角形', '座標', '尺寸', '無依據牆體']],
  ['cull', 'LOD 與剔除', '每一組的外框。綠：正在畫；橘：遠處的簡化版；灰：被擋住或太遠，沒有畫。'],
];
const CSS = `
#dbg { position: fixed; right: 12px; top: 166px; bottom: 12px; width: 344px; z-index: 5; display: flex; flex-direction: column; gap: 10px; padding: 12px; border-radius: 6px; background: #f3eee2; color: #26302e; font: 14px/1.5 "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif; user-select: text; -webkit-user-select: text; }
#dbg.shut { bottom: auto; width: auto; } #dbg.shut > :not(header) { display: none; }
#dbg header, #dbg .row { display: flex; gap: 8px; align-items: center; } #dbg header b { flex: 1; font-size: 16px; }
#dbg button { min-height: 32px; padding: 0 10px; font-size: 14px; background: #fff; } #dbg select { flex: 1; min-width: 0; font: inherit; font-weight: 700; min-height: 36px; border: 1px solid #26302e; border-radius: 6px; padding: 0 8px; background: #fff; color: #26302e; }
#dbg > select { flex: none; } #dbg p { margin: 0; } #dbg .levels { display: flex; flex-wrap: wrap; gap: 4px 12px; } #dbg label { display: inline-flex; gap: 5px; align-items: center; }
#dbg i { display: inline-block; width: 11px; height: 11px; border-radius: 2px; flex: none; }
#dbg ol { list-style: none; margin: 0; padding: 0; overflow-y: auto; flex: 1; min-height: 60px; border-top: 1px solid #cfc8b8; }
#dbg li button { width: 100%; display: flex; gap: 8px; align-items: baseline; text-align: left; border-radius: 0; border-bottom: 1px solid #cfc8b8; background: none; font-weight: 400; padding: 6px 4px; } #dbg li button:hover { background: #fff; } #dbg li button[aria-current=true] { background: #26302e; color: #f3eee2; }
#dbg dl { margin: 0; display: grid; grid-template-columns: 5em 1fr; gap: 2px 8px; max-height: 42%; overflow-y: auto; font-variant-numeric: tabular-nums; } #dbg dt { color: #5a625f; } #dbg dd { margin: 0; overflow-wrap: anywhere; } #dbg dl:empty { display: none; }`;
const html = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

export async function start(campus) {
  const { THREE, scene, camera, world, culler, player, renderer } = campus;
  document.head.append(html('style', { textContent: CSS }));
  const say = html('p', { role: 'status' }), pick = html('select', { ariaLabel: '顯示模式' }), note = html('p'), levels = html('div', { className: 'levels' }), list = html('ol'), info = html('dl'), era = html('select', { ariaLabel: '資料' }), fold = html('button', { textContent: '收合' }), save = html('button', { textContent: '匯出 JSON' });
  const box = html('section', { id: 'dbg', ariaLabel: '場景驗證' }, html('header', {}, html('b', { textContent: '場景驗證' }), save, fold), say, pick, note, html('div', { className: 'row' }, era), levels, list, info); document.body.append(box);
  for (const [k, name] of MODES) pick.add(new Option(name, k)); era.add(new Option('目前版本的異常', 'now'));
  fold.onclick = () => { fold.textContent = box.classList.toggle('shut') ? '展開' : '收合'; };
  for (const e of ['pointerdown', 'pointerup', 'click', 'wheel', 'touchstart', 'keydown']) box.addEventListener(e, v => v.stopPropagation()); // 操作面板時不要轉動鏡頭或開門

  const layer = new THREE.Group(), marks = new THREE.Group(); layer.name = 'debug'; scene.add(layer, marks);
  const on = { error: true, warn: true, minor: true, ok: true }; let mode = 'normal', data = null, old = null, chosen = null, last = [1e9, 0, 0];
  const lines = (boxes, color, top = false) => { // 一次把很多方塊的 12 條邊畫成一組線
    const at = new Float32Array(boxes.length * 72); boxes.forEach(([x0, y0, z0, x1, y1, z1], i) => { const c = [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]]; let k = i * 72; for (const [a, b] of [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]]) { at.set(c[a], k); at.set(c[b], k + 3); k += 6; } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(at, 3)); const o = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color, depthTest: !top, depthWrite: false, transparent: true, fog: false })); o.renderOrder = 9; o.frustumCulled = false; return o;
  };
  const dots = (points, color, size = 0.22) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3)); const o = new THREE.Points(g, new THREE.PointsMaterial({ color, size, depthTest: false, depthWrite: false, transparent: true, fog: false })); o.renderOrder = 10; o.frustumCulled = false; return o; };
  const clear = g => { for (const o of [...g.children]) { o.geometry.dispose(); o.material.dispose(); g.remove(o); } };
  const wire = v => { const seen = new Set(); scene.traverse(o => { for (const m of [o.material].flat()) if (m && !seen.has(m) && 'wireframe' in m && !o.isPoints) { seen.add(m); m.wireframe = v; } }); };
  const near = (all, r) => { const { x, y, z } = camera.position; return all.filter(b => Math.hypot(Math.max(b[0] - x, 0, x - b[3]), Math.max(b[1] - y, 0, y - b[4]), Math.max(b[2] - z, 0, z - b[5])) < r); };
  const partBox = i => Array.from(data.box.subarray(i * 6, i * 6 + 6)), kinds = () => MODES.find(m => m[0] === mode)[3];
  const source = () => era.value === 'now' ? data?.issues ?? [] : (old?.list ?? []).filter(i => era.value === 'fixed' ? i.status === '已修復' : i.status !== '已修復');
  const visible = () => source().filter(i => on[i.level] && (!kinds() || kinds().includes(i.type)));

  function live() { // 跟著鏡頭走的標示：走動超過 2 公尺才重建
    clear(layer);
    if (mode === 'bounds' && data) layer.add(lines(near(Array.from({ length: data.box.length / 6 }, (_, i) => partBox(i)), 12), '#1769d2'));
    if (mode === 'solid') { layer.add(lines(near(world.boxes.filter(b => b.solid && !b.off).map(b => [b.x0, b.y0, b.z0, b.x1, Math.min(b.y1, b.y0 + 12), b.z1]), 15), '#8a2be2', true)); layer.add(lines([[player.x - 0.28, player.y, player.z - 0.28, player.x + 0.28, player.y + 1.65, player.z + 0.28]], YELLOW, true)); }
    if (mode === 'cull') for (const [color, test] of [[GREEN, z => z.show && !z.lod?.on], [ORANGE, z => z.show && z.lod?.on], ['#7b8380', z => !z.show]]) layer.add(lines(culler.zones.filter(test).map(({ box: [x0, x1, y0, y1, z0, z1] }) => [x0, y0, z0, x1, y1, z1]), color, true));
  }
  function mark() { // 異常的位置
    clear(marks); if (mode === 'normal' && !chosen) return; const all = visible();
    if (mode !== 'normal' && kinds()) for (const k of ['ok', 'minor', 'warn', 'error']) { const pts = k === 'ok' ? mode === 'joint' && on.ok && era.value === 'now' ? data?.passed.map(p => p.at) ?? [] : [] : all.filter(i => i.level === k).map(i => i.at); if (pts.length) marks.add(dots(pts, era.value === 'fixed' ? GREEN : LEVEL[k][1], k === 'ok' ? 0.14 : 0.24)); }
    if (chosen) { const c = LEVEL[chosen.level][1]; marks.add(dots([chosen.at], c, 0.4)); if (chosen.parts?.[0]?.min) marks.add(lines(chosen.parts.map(p => [...p.min, ...p.max]), c, true)); }
  }
  function show() {
    const all = visible(), count = k => source().filter(i => i.level === k && (!kinds() || kinds().includes(i.type))).length; list.textContent = '';
    levels.textContent = ''; for (const [k, [name, color]] of Object.entries(LEVEL)) { const c = html('input', { type: 'checkbox', checked: on[k] }), n = k === 'ok' ? mode === 'joint' ? data?.passed.length ?? 0 : null : count(k); c.onchange = () => { on[k] = c.checked; show(); }; const dot = html('i'); dot.style.background = color; if (n !== null) levels.append(html('label', {}, c, dot, `${name} ${n}`)); }
    for (const i of all.slice(0, 300)) { const dot = html('i'); dot.style.background = era.value === 'fixed' ? GREEN : LEVEL[i.level][1]; const b = html('button', {}, dot, html('span', { textContent: `${i.type}　${i.area}　${i.at.join(', ')}` })); if (i === chosen) b.setAttribute('aria-current', 'true'); b.onclick = () => go(i); list.append(html('li', {}, b)); }
    list.append(html('li', { textContent: all.length ? all.length > 300 ? `還有 ${all.length - 300} 筆，請匯出查看。` : '' : data ? '這個模式沒有異常。' : '' })); mark();
  }
  function detail(i) {
    info.textContent = ''; const rows = [['編號', i.id], ['區域', i.area], ['類型', `${i.type}（${LEVEL[i.level][0]}）`], ['位置', `東 ${i.at[0]}　高 ${i.at[1]}　南 ${i.at[2]}`], ...(i.parts?.[0]?.name ? i.parts.map(p => ['物件', `${p.name}　${p.id}　${p.src}`]) : [['物件', `${i.name ?? ''}　${i.src ?? ''}`]]), ['判定依據', i.why], ['建議修復', i.fix], ['狀態', i.status]];
    for (const [a, b] of rows) if (b) info.append(html('dt', { textContent: a }), html('dd', { textContent: b }));
  }
  function go(i) { // 站到最近、看得到那個位置的走道上
    chosen = i; const free = () => document.pointerLockElement && document.exitPointerLock(); document.addEventListener('pointerlockchange', free, { once: true }); setTimeout(() => document.removeEventListener('pointerlockchange', free), 1500); campus.start(); free(); // 定位後把滑鼠還給面板
    const [x, y, z] = i.at; let best = null, score = 1e9; const s = data?.spots ?? [];
    for (let k = 0; k < s.length; k += 3) { const d = Math.hypot(s[k] - x, s[k + 2] - z), dy = y - s[k + 1]; const v = Math.abs(d - 2.2) + Math.max(0, dy - 3, -dy) * 3; if (v < score) { score = v; best = [s[k], s[k + 1], s[k + 2]]; } }
    if (best) { const [a, h, b] = best, d = Math.hypot(x - a, z - b); campus.goTo({ spawn: [a, b, 0, h + 0.02] }); campus.look(Math.atan2(a - x, b - z), Math.atan2(y - h - 1.5, d)); }
    detail(i); show();
  }
  pick.onchange = () => { if (mode === 'wire') wire(false); mode = pick.value; if (mode === 'wire') wire(true); chosen = null; info.textContent = ''; note.textContent = MODES.find(m => m[0] === mode)[2]; live(); show(); };
  era.onchange = () => { chosen = null; info.textContent = ''; show(); };
  save.onclick = () => { const a = html('a', { href: URL.createObjectURL(new Blob([JSON.stringify({ stats: data?.stats, issues: source() }, null, 1)], { type: 'application/json' })), download: '場景異常清單.json' }); a.click(); URL.revokeObjectURL(a.href); };
  setInterval(() => { const { x, y, z } = camera.position; if (!['bounds', 'solid', 'cull'].includes(mode) || (mode !== 'cull' && Math.hypot(x - last[0], y - last[1], z - last[2]) < (mode === 'solid' ? 0.3 : 2))) return; last = [x, y, z]; live(); }, 400);

  const ray = new THREE.Raycaster(); ray.params.Points.threshold = 0.2; // 直接點畫面上的標記
  renderer.domElement.addEventListener('click', e => { if (mode === 'normal' || !kinds()) return; const locked = document.pointerLockElement; ray.setFromCamera(new THREE.Vector2(locked ? 0 : e.clientX / innerWidth * 2 - 1, locked ? 0 : 1 - e.clientY / innerHeight * 2), camera); let hit = null, far = 0.06; const p = new THREE.Vector3(); for (const i of visible()) { p.set(...i.at); const d = p.distanceTo(ray.ray.origin), off = ray.ray.distanceToPoint(p) / Math.max(1, d); if (off < far && d < 60) { far = off; hit = i; } } if (hit) { chosen = hit; detail(hit); show(); } });

  note.textContent = MODES[0][2]; say.textContent = '正在檢查全校（約 10 到 30 秒，在背景執行）…'; show();
  fetch('./docs/validation/compare.json').then(r => r.ok ? r.json() : null).then(v => { old = v; if (v) { era.add(new Option('修復前的異常：已修復', 'fixed')); era.add(new Option('修復前的異常：仍存在或新出現', 'left')); } }).catch(() => {});
  const job = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  data = await new Promise((yes, no) => { job.onmessage = e => yes({ ...e.data, spots: e.data.at }); job.onerror = e => no(new Error(e.message)); }).catch(e => { say.textContent = `檢查沒有完成：${e.message}`; return null; }); job.terminate(); if (!data) return; const depth = checkScene(campus); data.issues.push(...depth.issues); data.stats.材質與深度 = { found: depth.issues.length, ...depth.stats };
  const n = k => data.issues.filter(i => i.level === k).length; say.textContent = `檢查 ${(data.box.length / 6).toLocaleString()} 個構件、${(data.spots.length / 3).toLocaleString()} 個站立位置：嚴重 ${n('error')}、疑似 ${n('warn')}、輕微 ${n('minor')}。`; live(); show();
  campus.debug = { data, go, mode: k => { pick.value = k; pick.onchange(); } };
}
