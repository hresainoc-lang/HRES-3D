// 場景驗證的各項檢查。每一項都先用格子索引找出鄰近的構件，再做精確的幾何判斷；外框重疊本身不算異常。
import { dot, gap, gridOf, inside, middle, planes, shape, size } from './parts.js';

import { basisOf, looseWalls } from './basis.js';
import { APART } from '../src/standard.js';

export const LEVELS = { error: '嚴重', warn: '疑似', minor: '輕微', ok: '通過' };
export const RULES = {
  TOUCH: 0.021,     // 相距 2 公分內視為有接觸
  SAME: 0.0015,     // 同向的兩個面相距 1.5 公釐內：任何距離都會閃
  NEAR: APART,     // 4.5 公釐內：約 100 公尺外開始閃（24 位元深度、近平面 0.14 公尺）
  NEAR_FINE: 0.0025, // 小零件（中間邊 < 7 公分或最長邊 < 30 公分）最遠只畫到 63 公尺，那裡的深度精度是 1.7 公釐
  PATCH: 0.0006,    // 重疊的面積至少 6 平方公分才算看得到
  SLIVER: 0.008,    // 重疊的寬度至少 8 公釐
};
const CLEAR = /^(glass|net|chain)$/;
const tiny = p => { const s = size(p).sort((a, b) => a - b); return s[1] < 0.07 || s[2] < 0.3; }; // 與畫面的遠近裁切同一條規則
const round = (v, k = 100) => Math.round(v * k) / k;
const crossed = P => { const n = P.length, o = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])); for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) { if (!i && j === n - 1) continue; const [a, b, c, d] = [P[i], P[i + 1], P[j], P[(j + 1) % n]]; if (o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0) return true; } return false; };
const hash = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0).toString(36); };

// 找出一點「站得住」的最高表面：在 y 以下、含 pad 的容許
const surfaceUnder = (grid, x, z, y, skip) => { let top = -1e9, by = null; for (const p of grid.near([x - 0.01, y - 6, z - 0.01], [x + 0.01, y + 0.05, z + 0.01])) { if (p === skip || p.kind === 'block' || p.kind === 'sign') continue; const h = topAt(p, x, z); if (h !== null && h <= y + 0.05 && h > top) { top = h; by = p; } } return { top, by }; };
// 垂直線穿過凸構件的最高點
export function topAt(p, x, z) {
  if (x < p.min[0] || x > p.max[0] || z < p.min[2] || z > p.max[2]) return null; if (p.kind === 'box') return p.max[1];
  let lo = -1e9, hi = 1e9; if (p.open) { const f = planes(p)[0]; if (Math.abs(f.n[1]) < 0.1) return null; const y = (f.d - f.n[0] * x - f.n[2] * z) / f.n[1]; let on = false; const q = f.pts; for (let i = 0, j = q.length - 1; i < q.length; j = i++) if ((q[i][2] > z) !== (q[j][2] > z) && x < (q[j][0] - q[i][0]) * (z - q[i][2]) / (q[j][2] - q[i][2]) + q[i][0]) on = !on; return on ? y : null; }
  for (const f of planes(p)) { const r = f.d - f.n[0] * x - f.n[2] * z; if (Math.abs(f.n[1]) < 1e-6) { if (r < 0) return null; } else if (f.n[1] > 0) hi = Math.min(hi, r / f.n[1]); else lo = Math.max(lo, r / f.n[1]); }
  return hi > lo ? hi : null;
}

export function validate({ world, parts, trees = [], place = () => '', only = null }) {
  const issues = [], passed = [], stats = {}, began = Date.now(), grid = gridOf(parts), seen = p => p.kind !== 'block' && !p.off;
  const outdoors = world.pits ?? [];
  const inPit = (x, z) => outdoors.some(q => x >= q[0] && x <= q[1] && z >= q[2] && z <= q[3]);
  const report = (type, level, at, list, why, fix, more = {}) => {
    const key = `${type}|${at.map(v => Math.round(v * 5)).join()}|${list.map(p => p.kind + p.color).sort().join()}`;
    issues.push({ id: `${type}-${hash(key)}`, type, level, area: place(...at), at: at.map(v => round(v)), parts: list.map(p => ({ id: p.id, name: `${p.color ?? '碰撞體'}（${p.kind}）`, src: p.src, min: p.min.map(v => round(v, 1000)), max: p.max.map(v => round(v, 1000)) })), why, fix, status: '未修復', ...more });
  };
  const run = (name, check) => { if (only && !only.includes(name)) return; const t = Date.now(), n = issues.length; const done = check() ?? 0; stats[name] = { checked: done, found: issues.length - n, ms: Date.now() - t }; };

  // 1 座標與尺寸
  run('尺寸與座標', () => {
    for (const p of parts) {
      const s = size(p), at = middle(p);
      if (![...p.min, ...p.max].every(Number.isFinite)) { report('座標', 'error', [0, 0, 0], [p], '座標不是數字', '檢查產生它的算式'); continue; }
      if (p.raw && 'x0' in p.raw && (p.raw.x1 <= p.raw.x0 || p.raw.y1 <= p.raw.y0 || p.raw.z1 <= p.raw.z0)) report('反向面', 'error', at, [p], '方塊的起訖顛倒，面會朝內', '對調起訖座標');
      if (Math.max(...s) > 320 || p.min[1] < -8 || p.max[1] > 40) { if (p.kind !== 'block') report('尺寸', 'warn', at, [p], `尺寸 ${s.map(v => v.toFixed(1)).join('×')} 公尺，超出校園的合理範圍`, '確認單位是公尺'); }
      if (p.kind === 'beam' && Math.min(...p.raw?.size ?? [1]) < 0) report('反向面', 'error', at, [p], '尺寸是負的', '改成正值');
    }
    return parts.length;
  });

  // 1b 有一端沒接到任何東西的牆：要在 basis.js 說明用途，否則就是多餘的
  run('存在依據', () => {
    const list = looseWalls(parts, grid); for (const { p, ends, length } of list) { const why = basisOf(p); if (why) { passed.push({ at: middle(p).map(v => round(v)), why: `存在依據：${why}` }); continue; } report('無依據牆體', 'warn', middle(p), [p], `寬 ${length.toFixed(2)} 公尺的直立構件，${ends === 2 ? '兩端都' : '有一端'}沒有接到其他牆或柱，也沒有登記用途`, '確認真實校園有沒有這道牆。沒有就從生成程式移除；有就在 dev/basis.js 登記用途'); }
    return list.length;
  });

  // 2 重複模型
  run('重複模型', () => {
    const map = new Map(); for (const p of parts) { if (!seen(p)) continue; const k = `${p.kind}|${p.color}|${p.verts && !p.raw?.box ? shape(p).verts.map(v => v.map(q => Math.round(q * 500)).join()).sort().join(';') : [...p.min, ...p.max].map(v => Math.round(v * 500)).join()}`; if (map.has(k)) report('重複模型', 'warn', middle(p), [map.get(k), p], '同顏色、同位置、同大小的構件出現兩次', '刪掉其中一個'); else map.set(k, p); }
    return parts.length;
  });

  // 3 多邊形本身：退化、自我交叉、不是凸的、順序反
  run('面與法線', () => {
    let n = 0; for (const p of parts) {
      if (p.kind !== 'poly') continue; n++; const P = p.raw.points, m = P.length; let turn = 0, bad = false, area = 0;
      for (let i = 0; i < m; i++) { const [a, b, c] = [P[i], P[(i + 1) % m], P[(i + 2) % m]], w = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]); area += a[0] * b[1] - b[0] * a[1]; if (Math.abs(w) < 1e-7) continue; if (turn && Math.sign(w) !== turn) bad = true; turn ||= Math.sign(w); }
      if (Math.abs(area) < 1e-5) report('退化三角形', 'warn', middle(p), [p], '多邊形面積接近零', '刪掉重複的點');
      else if (bad && crossed(P)) report('自我交叉', 'error', middle(p), [p], '多邊形的邊互相交叉', '重新排列頂點順序');
      const lo = i => Array.isArray(p.raw.y0) ? p.raw.y0[i] : p.raw.y0, hi = i => Array.isArray(p.raw.y1) ? p.raw.y1[i] : p.raw.y1; if (P.some((_, i) => hi(i) < lo(i) - 1e-6)) report('反向面', 'error', middle(p), [p], '某個角的頂面低於底面', '對調 y0、y1');
    }
    return n;
  });

  // 4 共平面（Z-Fighting）
  run('共平面', () => {
    const map = new Map(), Q = 0.005; let n = 0;
    for (const p of parts) if (seen(p) && !CLEAR.test(p.color) && !['ring', 'flag', 'ball', 'lump'].includes(p.kind)) for (const f of planes(p)) {
      if (f.area !== undefined && f.area < RULES.PATCH) continue; if (p.kind === 'rod' && f.pts.length < 6) continue;
      if (f.n[1] < -0.9 && f.pts[0][1] <= 0.001 && !inPit(f.pts[0][0], f.pts[0][2])) continue; n++; // 貼地的底面看不到
      const both = p.open && p.kind !== 'poly' && p.kind !== 'sign' ? [1, -1] : [1];
      for (const s of both) { const k = `${f.n.map(v => Math.round(v * s * 50)).join()}|${Math.floor(f.d * s / Q)}`, e = { p, f, s, d: f.d * s }; map.has(k) ? map.get(k).push(e) : map.set(k, [e]); }
    }
    const found = new Map();
    for (const [k, list] of map) {
      const [nk, dk] = k.split('|'), next = map.get(`${nk}|${+dk + 1}`), all = next ? list.concat(next) : list; if (all.length < 2) continue;
      const n0 = list[0].f.n, ax = Math.abs(n0[0]) > 0.7 ? 1 : 0, ay = Math.abs(n0[2]) > 0.7 ? 1 : 2, box = e => e.box ??= [Math.min(...e.f.pts.map(q => q[ax])), Math.max(...e.f.pts.map(q => q[ax])), Math.min(...e.f.pts.map(q => q[ay])), Math.max(...e.f.pts.map(q => q[ay]))];
      const m0 = list.length, order = all.map((e, i) => [e, i]).sort((a, b) => box(a[0])[0] - box(b[0])[0]);
      for (let i = 0; i < order.length; i++) for (let j = i + 1; j < order.length; j++) {
        const [a, ia] = order[i], [b, ib] = order[j], A = box(a), B = box(b); if (B[0] > A[1] - RULES.SLIVER / 2) break;
        if ((ia >= m0 && ib >= m0) || a.p === b.p || a.p.color === b.p.color || Math.min(A[3], B[3]) - Math.max(A[2], B[2]) < RULES.SLIVER / 2) continue;
        if (a.p.kind === 'arc' && b.p.kind === 'arc' && a.p.id.split('.')[0] === b.p.id.split('.')[0]) continue;
        const cut = clip(a.f.pts, b.f.pts, ax, ay); if (!cut) continue;
        const [cu, cv] = cut.mid, h = (f, s) => (f.d - f.n[ax] * cu - f.n[ay] * cv) / f.n[3 - ax - ay], w0 = h(a.f), w1 = h(b.f), apart = Math.abs(w0 - w1) * Math.abs(n0[3 - ax - ay]); if (apart >= (tiny(a.p) || tiny(b.p) ? RULES.NEAR_FINE : RULES.NEAR) || dot(a.f.n, b.f.n) * a.s * b.s < 0.9995) continue;
        const at = [0, 0, 0]; at[ax] = cu; at[ay] = cv; at[3 - ax - ay] = Math.max(w0, w1); // 重疊處有沒有露在外面
        const spots = [cut.mid, ...cut.pts.map(q => [q[0] * 0.6 + cu * 0.4, q[1] * 0.6 + cv * 0.4])], sign = a.s, open = spots.filter(([u, v]) => { const q = [0, 0, 0], hh = f => (f.d - f.n[ax] * u - f.n[ay] * v) / f.n[3 - ax - ay]; q[ax] = u; q[ay] = v; q[3 - ax - ay] = a.f.n[3 - ax - ay] * sign > 0 ? Math.max(hh(a.f), hh(b.f)) : Math.min(hh(a.f), hh(b.f)); for (let t = 0; t < 3; t++) q[t] += a.f.n[t] * sign * 0.012; for (const o of grid.near(q, q)) if (o !== a.p && o !== b.p && seen(o) && !CLEAR.test(o.color) && inside(o, q, 0.0005)) return false; return true; });
        if (!open.length) continue;
        const key = [a.p.id, b.p.id].sort().join('|') + nk; if (found.has(key)) continue; found.set(key, 1);
        report('共平面', apart < RULES.SAME && !(a.f.n[1] * a.s < -0.99 && cut.area < 0.06) ? cut.area > 0.004 ? 'error' : 'warn' : 'minor', at, [a.p, b.p], `兩個同方向的面只差 ${(apart * 1000).toFixed(1)} 公釐，重疊 ${cut.area.toFixed(3)} 平方公尺`, '依表面分層規則把外側的面移出 1 公分，或刪掉看不到的面', { area2: round(cut.area, 1000), apart: round(apart, 1e5), normal: a.f.n.map(v => round(v * a.s)) });
      }
    }
    return n;
  });

  // 5 懸空：從地面往上，彼此有接觸的構件連成一片；連不到地面的就是懸空
  run('懸空', () => {
    const up = parts.map((_, i) => i), find = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, join = (a, b) => { a = find(a); b = find(b); if (a !== b) up[a] = b; }, GROUND = parts.length; up.push(GROUND);
    for (const p of parts) if (seen(p) && p.min[1] <= 0.03 && !(p.min[1] > -0.05 && inPit(...middle(p).filter((_, i) => i !== 1)))) join(p.i, GROUND);
    let n = 0; grid.pairs((a, b) => { if (find(a.i) === find(b.i)) return; n++; const tol = a.kind === 'sign' || b.kind === 'sign' || a.kind === 'flag' || b.kind === 'flag' ? 0.05 : RULES.TOUCH; if (gap(a, b) <= tol) join(a.i, b.i); }, 0.05, seen);
    for (const p of parts) if (seen(p) && find(p.i) !== find(GROUND) && trees.some(([x, z, s = 1, y = 0]) => { const m = middle(p); return Math.hypot(m[0] - x, m[2] - z) < 1.3 * s + size(p)[0] / 2 && m[1] > y + 1.2 * s; })) join(p.i, GROUND); // 綁在樹上的旗串
    const groups = new Map(); for (const p of parts) if (seen(p) && find(p.i) !== find(GROUND)) { const r = find(p.i); groups.has(r) ? groups.get(r).push(p) : groups.set(r, [p]); }
    for (const list of groups.values()) {
      const min = [0, 1, 2].map(k => Math.min(...list.map(p => p.min[k]))), max = [0, 1, 2].map(k => Math.max(...list.map(p => p.max[k]))), at = min.map((v, k) => (v + max[k]) / 2), long = Math.hypot(...max.map((v, k) => v - min[k]));
      let near = 1, who = null; for (const p of list.slice(0, 40)) for (const o of grid.near(p.min.map(v => v - 0.5), p.max.map(v => v + 0.5))) if (seen(o) && find(o.i) !== find(p.i)) { const g = gap(p, o); if (g < near) { near = g; who = o; } }
      report('懸空', long > 0.25 ? 'error' : 'warn', at, [...list.sort((a, b) => size(b).reduce((x, y) => x * y) - size(a).reduce((x, y) => x * y)).slice(0, 3), ...(who ? [who] : [])], `${list.length} 個構件沒有連到任何會落地的東西，離最近的構件${near < 1 ? ` ${(near * 100).toFixed(1)} 公分` : '超過 50 公分'}`, '接到支撐它的牆、地板或支架', { count: list.length, apart: round(near, 1000) });
    }
    return n;
  });

  // 6 植物與地面
  run('植物落地', () => {
    trees.forEach(([x, z, s = 1, y = 0, k], i) => { const { top, by } = surfaceUnder(grid, x, z, y + 1.2, null), ground = Math.max(top, inPit(x, z) ? -1e9 : -0.03), t = { id: `tree-${i}`, kind: 'tree', color: `植物${k ?? ''}`, src: 'trees', min: [x - 0.2, y, z - 0.2], max: [x + 0.2, y + 1, z + 0.2] };
      if (y - ground > 0.06) report('懸空', y - ground > 0.15 ? 'error' : 'warn', [x, y, z], by ? [t, by] : [t], `植物底部離下方表面 ${((y - ground) * 100).toFixed(0)} 公分`, '把種植高度改成下方表面的高度'); else if (ground - y > 0.75) report('陷入', 'warn', [x, y, z], by ? [t, by] : [t], `植物底部在表面下 ${((ground - y) * 100).toFixed(0)} 公分`, '確認花台高度'); });
    return trees.length;
  });

  // 7 穿模：家具、植物等「物件」穿過牆或樓板，從另一面露出來
  run('穿模', () => {
    let n = 0; const thinOf = p => { const s = size(p), k = s.indexOf(Math.min(...s)); return [k, s[k]]; };
    const wall = p => (p.kind === 'box' || p.kind === 'arch') && !CLEAR.test(p.color) && (() => { const s = size(p), [k, t] = thinOf(p); return t >= 0.08 && t <= 0.5 && s.filter((_, i) => i !== k).every(v => v > 0.8); })();
    const cut = new Map();
    grid.pairs((a, b) => { for (const [w, o] of [[a, b], [b, a]]) {
      if (!wall(w) || wall(o) || o.kind === 'sign' || CLEAR.test(o.color)) continue; const [k] = thinOf(w), s = size(o); n++;
      const front = w.min[k] - o.min[k], back = o.max[k] - w.max[k]; if (front < 0.03 || back < 0.03) continue; // 兩面都要露出 3 公分以上
      const wide = Math.max(...s.filter((_, i) => i !== k)), deep = -gap(w, o); if (deep < 0.02) continue;
      const at = [0, 1, 2].map(i => i === k ? (w.min[i] + w.max[i]) / 2 : (Math.max(w.min[i], o.min[i]) + Math.min(w.max[i], o.max[i])) / 2); cut.set(`${o.id}|${w.id}`, { w, o, at, front, back, wide });
    } }, 0, seen);
    const joints = {}; stats.cuts = cut.size; for (const { w, o, at, front, back } of cut.values()) { const why = joint(o, w); if (why) { joints[why] = (joints[why] ?? 0) + 1; passed.push({ at: at.map(v => round(v)), why }); continue; } report('穿模', 'warn', at, [o, w], `從牆或樓板的兩面各露出 ${(front * 100).toFixed(0)}、${(back * 100).toFixed(0)} 公分`, '縮短或移開，讓它停在牆面上'); }
    stats.joints = joints;
    return n;
  });
  // 8 柱子穿過家具或車輛
  run('柱與物件', () => {
    let n = 0; const post = p => { if (p.kind !== 'box' && p.kind !== 'rod') return false; const [x, y, z] = size(p); return y > 2 && x >= 0.15 && z >= 0.15 && x < 0.9 && z < 0.9; }, loose = p => { const s = size(p); return p.min[1] !== p.max[1] && s[1] < 2 && Math.min(...s) > 0.1 && Math.max(...s) < 5 && !/^(world|roads|basement|lift)\.js/.test(p.src); }, hit = new Map();
    grid.pairs((a, b) => { for (const [c, o] of [[a, b], [b, a]]) { if (!post(c) || !loose(o)) continue; n++; if (gap(c, o) > -0.05 || (Math.min(...size(o)) < 0.36 && Math.max(...size(o)) > 2 && !o.src.startsWith('car')) || [0, 2].every(i => o.min[i] < c.min[i] && o.max[i] > c.max[i])) continue; // 梁與矮牆接在柱上、環抱柱子的防撞墊與圓檯都合理
      const cy = c.max[1], s = size(o), t = size(c); if (o.min[1] < c.min[1] || o.max[1] > cy || (s[0] < t[0] + 0.12 && s[2] < t[2] + 0.12)) continue; hit.set(`${o.src}|${c.id}`, [o, c]); } }, 0, seen);
    for (const [o, c] of hit.values()) report('穿模', 'warn', middle(o), [o, c], `柱子穿過物件 ${(-gap(o, c) * 100).toFixed(0)} 公分`, '把物件移到柱子之間');
    return n;
  });
  stats.ms = Date.now() - began;
  const order = { error: 0, warn: 1, minor: 2 }; issues.sort((a, b) => order[a.level] - order[b.level] || a.type.localeCompare(b.type)); const used = new Map(); for (const i of issues) { const n = used.get(i.id) ?? 0; used.set(i.id, n + 1); if (n) i.id += `.${n}`; }
  return { issues, stats, passed };
}

// 允許的接合。回傳規則名稱代表合理，null 代表要列出來。o：穿過去的構件，w：被穿過的牆或板
export const JOINTS = {
  地面: '構件的底部埋在地面鋪面裡',
  柱與牆板: '柱、門柱、樓電梯塔貫穿矮牆、牆、樓板或遊具平台',
  樓板與牆: '結構樓板、平台、屋頂板與牆相接',
  地坪收邊: '地坪、防水層鋪到牆腳下方',
  貼面收邊: '6 公分內的貼面、窗台、線板從牆的端頭或開口邊緣經過',
  牆與牆: '兩道牆或女兒牆在轉角、丁字處相接',
  同組構件: '同一座遊具、階梯的零件接在平台邊緣',
  梁與牆: '梁架在牆頂或貼著樓板底',
};
export function joint(o, w) {
  const s = size(o), t = size(w), flat = t[1] <= Math.min(t[0], t[2]), long = Math.max(s[0], s[2]), slim = Math.min(...s);
  if (flat && w.max[1] < 0.145) return '地面';
  if (o.color === w.color && o.src === w.src || (flat && o.src.split(':')[0] === w.src.split(':')[0] && [0, 2].some(i => Math.min(o.max[i], w.max[i]) - Math.max(o.min[i], w.min[i]) < 0.65))) return '同組構件';
  if (s[1] > 5 || o.src.startsWith('lift') || (s[1] > 1 && s[1] > 1.2 * long && (flat || s[1] > 2.2 || (s[1] >= 1.1 && long < 0.55)))) return '柱與牆板';
  if (flat && s[1] > 0.6 && slim < 0.25 && o.src.split(':')[0] === w.src.split(':')[0]) return '柱與牆板';
  if (!flat && s[1] <= 0.95 && Math.min(s[0], s[2]) > 0.6 && s[1] >= 0.2) return '樓板與牆';
  if (!flat && s[1] < 0.06 && Math.min(s[0], s[2]) > 0.2 && Math.abs(o.min[1] - w.min[1]) < 0.95 && o.max[1] - w.min[1] < 0.95) return '地坪收邊';
  const k = t.indexOf(Math.min(...t)), rim = [0, 1, 2].some(i => i !== k && (Math.min(o.max[i], w.max[i]) - w.min[i] < 0.42 || w.max[i] - Math.max(o.min[i], w.min[i]) < 0.42));
  if (slim < 0.075 && rim) return '貼面收邊';
  if (o.kind === 'box' && slim >= 0.08 && slim <= 0.55 && s[1] > 0.8 && !flat && rim) return '牆與牆';
  if (!flat && s[1] < 0.6 && long > 1.5 && w.max[1] - o.max[1] < 0.6) return '梁與牆';
  return null;
}

// 兩個凸多邊形在平面上的交集：回傳面積與中心；太小或太窄就當作沒有
function clip(P, Q, u, v) {
  let out = P.map(p => [p[u], p[v]]); const q = Q.map(p => [p[u], p[v]]); let sign = 0; for (let i = 0; i < q.length; i++) { const a = q[i], b = q[(i + 1) % q.length]; sign += a[0] * b[1] - b[0] * a[1]; }
  for (let i = 0; i < q.length && out.length; i++) { const a = q[i], b = q[(i + 1) % q.length], side = p => ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) * Math.sign(sign), next = []; for (let j = 0; j < out.length; j++) { const c = out[j], d = out[(j + 1) % out.length], sc = side(c), sd = side(d); if (sc >= 0) next.push(c); if ((sc > 0 && sd < 0) || (sc < 0 && sd > 0)) { const t = sc / (sc - sd); next.push([c[0] + (d[0] - c[0]) * t, c[1] + (d[1] - c[1]) * t]); } } out = next; }
  if (out.length < 3) return null; let area = 0, round_ = 0, mid = [0, 0]; for (let i = 0; i < out.length; i++) { const a = out[i], b = out[(i + 1) % out.length], w = a[0] * b[1] - b[0] * a[1]; area += w; mid[0] += (a[0] + b[0]) * w; mid[1] += (a[1] + b[1]) * w; round_ += Math.hypot(b[0] - a[0], b[1] - a[1]); }
  if (Math.abs(area) < 1e-9) return null; mid = mid.map(m => m / 3 / area); area = Math.abs(area) / 2; if (area < RULES.PATCH || 2 * area / round_ < RULES.SLIVER / 2) return null;
  return { area, mid, pts: out };
}
