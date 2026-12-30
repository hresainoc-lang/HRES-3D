// 碰撞與畫面是否一致：從傳送點出發，用遊戲同一套碰撞規則走遍能走到的地方，每一格比對腳下與身體碰到的可見構件。
import { gridOf, inside, middle, size } from './parts.js';
import { topAt } from './checks.js';

const ring = (...v) => v.flatMap(a => v.map(b => [a, b])), FEET = [[0, 0], ...ring(-0.275, 0, 0.275).filter(([a, b]) => a || b)], EDGE = ring(-0.36, -0.275, -0.14, 0, 0.14, 0.275, 0.36); // 身體是 0.28 公尺的方形；碰撞邊緣比畫面多 8 公分以內可以接受，所以找不到支撐時再往外看一圈
const STEP = 0.35, CELL = 0.3, CLEAR = /^(glass|net|chain)$/;
const twig = p => p.kind === 'beam' && [1, 2].every(i => Math.hypot(...p.verts[0].map((v, k) => v - p.verts[i][k])) < 0.07); // 細稈：稻草、樹枝
export function explore(physics, spawns, pits = [], cell = CELL) {
  const key = (i, j, y) => `${i},${j},${Math.round(y * 10)}`, base = (x, z) => pits.some(q => x >= q[0] && x <= q[1] && z >= q[2] && z <= q[3]) ? -Infinity : 0, seen = new Map(), queue = [];
  const fall = (x, y, z) => { // 從 y 往下找第一個站得住的高度
    let best = base(x, z); for (const b of physics.hits(x, -10, z, y + 10.001)) if (b.y1 <= y + 1e-3 && b.y1 > best) best = b.y1; return best; };
  const put = (i, j, y, from) => { const k = key(i, j, y); if (!seen.has(k)) { const s = { x: i * cell, y, z: j * cell, i, j, from }; seen.set(k, s); queue.push(s); } };
  for (const [x, z, y] of spawns) put(Math.round(x / cell), Math.round(z / cell), y ?? 0, null);
  const lost = [], falls = [];
  while (queue.length) {
    const s = queue.pop();
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const i = s.i + a, j = s.j + b, x = i * cell, z = j * cell; let y = s.y; if (Math.abs(x) > 140 || Math.abs(z) > 160) continue;
      const h = physics.hits(x, y, z); if (h.length) { const top = Math.max(...h.map(q => q.y1)); if (top - y > STEP || physics.hits(x, top, z).length) continue; y = top; }
      const to = fall(x, y, z); if (to === -Infinity) { lost.push([x, y, z]); continue; } if (y - to > 1.2) falls.push([x, y, z, to]);
      put(i, j, to, s);
    }
  }
  return { cells: [...seen.values()], lost, falls };
}

export function checkWalk({ parts, physics, spawns, pits, place = () => '', trees = [], doors = [] }) {
  const began = Date.now(), leaves = new Set(doors.flatMap(d => d.boxes)), { cells, lost, falls } = explore(physics, spawns, pits), look = p => p.kind !== 'block' && p.kind !== 'sign' && p.kind !== 'flag' && !p.off, grid = gridOf(parts.filter(look)), through = new Map(), floats = new Map(), sinks = new Map(), issues = [];
  const note = (map, k, s, p, v) => { const e = map.get(k); e ? (e.n++, Math.abs(v) > Math.abs(e.v) && (e.v = v, e.s = s)) : map.set(k, { n: 1, s, p, v }); };
  for (const s of cells) {
    let top = s.y < 0.02 ? -0.03 : -9, by = null, up = -9, over = null; for (const p of grid.near([s.x - 0.36, s.y - 0.4, s.z - 0.36], [s.x + 0.36, s.y + 1.55, s.z + 0.36])) {
      for (const [dx, dz] of FEET) { const h = topAt(p, s.x + dx, s.z + dz); if (h === null) continue; if (h <= s.y + 0.068 && h > top) { top = h; by = p; } if (!dx && !dz && h > s.y + 0.068 && h < s.y + 0.4 && p.min[1] < s.y + 0.068 && h > up && Math.min(size(p)[0], size(p)[2]) > 0.3) { up = h; over = p; } }
      const d = size(p); if (Math.max(...d) < 0.4 || d.slice().sort((a, b) => a - b)[1] < 0.06) continue; // 筆、鍵盤之類的小東西不算
      for (const h of [0.5, 0.8, 1.1, 1.4]) if (inside(p, [s.x, s.y + h, s.z])) { note(through, p.id, s, p, h); break; }
    }
    if (s.y - top > 0.08) for (const p of grid.near([s.x - 0.36, s.y - 0.1, s.z - 0.36], [s.x + 0.36, s.y + 0.07, s.z + 0.36])) for (const [dx, dz] of EDGE) { const h = topAt(p, s.x + dx, s.z + dz); if (h !== null && h <= s.y + 0.068 && h > top) { top = h; by = p; } }
    if (s.y - top > 0.08) note(floats, `${Math.round(s.x / 3)},${Math.round(s.y)},${Math.round(s.z / 3)}`, s, by, s.y - top);
    if (over) note(sinks, over.id, s, over, up - s.y);
  }
  const add = (type, level, { s, p, n }, why, fix) => issues.push({ id: `${type}-${p?.id ?? ''}@${Math.round(s.x * 2)},${Math.round(s.y * 2)},${Math.round(s.z * 2)}`, type, level, area: place(s.x, s.y, s.z), at: [s.x, s.y, s.z].map(v => Math.round(v * 100) / 100), parts: p ? [{ id: p.id, name: `${p.color}（${p.kind}）`, src: p.src, min: p.min, max: p.max }] : [], why, fix, count: n, status: '未修復' });
  for (const e of through.values()) { const d = size(e.p); add('穿過實體', (d[0] * d[1] * d[2] < 0.03 && Math.max(...d) < 0.75) || (Math.min(d[0], d[2]) < 0.045 && e.p.min[1] > e.s.y + 0.3 && e.p.max[1] > e.s.y + 1.9) ? 'minor' : size(e.p).reduce((a, b) => a * b) > 0.15 ? 'error' : 'warn', e, `人可以走進這個看得見的構件（${e.n} 個位置）`, '補上碰撞，或把構件移開走道'); } // 椅子、鞦韆座板、吊著的布簾會動，刻意不擋路：列為輕微
  for (const e of floats.values()) add('腳下懸空', e.v > 0.2 ? 'error' : 'warn', e, `站立處的可見表面在腳下 ${(e.v * 100).toFixed(0)} 公分（${e.n} 個位置）`, '讓碰撞高度與可見表面一致');
  for (const e of sinks.values()) add('腳陷入', twig(e.p) || (e.v < 0.1 && Math.min(size(e.p)[0], size(e.p)[2]) < 0.7) ? 'minor' : e.v > 0.2 ? 'error' : 'warn', e, `腳陷入可見表面 ${(e.v * 100).toFixed(0)} 公分（${e.n} 個位置）`, '讓碰撞高度與可見表面一致');
  for (const [x, y, z, to] of falls) if (y - to > 2.5) add('高處墜落', 'error', { s: { x, y, z }, p: null, n: 1 }, `從這裡走出去會直接掉落 ${(y - to).toFixed(1)} 公尺`, '補上樓板或欄杆的碰撞');
  // 空氣牆：看不見的碰撞方塊，貼著走道的那幾面旁邊完全沒有可見的東西
  const near = gridOf(cells.map(s => ({ min: [s.x, s.y, s.z], max: [s.x, s.y, s.z], s })), 3), air = [];
  for (const b of parts) {
    if (b.kind !== 'block' || b.off || leaves.has(b.raw) || trees.some(t => Math.hypot(t[0] - middle(b)[0], t[1] - middle(b)[2]) < 0.05)) continue; let all = 0, empty = 0, spot = null;
    for (const s of near.near([b.min[0] - 0.7, b.min[1] - 1.6, b.min[2] - 0.7], [b.max[0] + 0.7, b.max[1], b.max[2] + 0.7])) {
      const { x, y, z } = s.s; if (b.max[1] <= y + STEP || b.min[1] >= y + 1.6) continue; const q = [Math.min(Math.max(x, b.min[0]), b.max[0]), 0, Math.min(Math.max(z, b.min[2]), b.max[2])], d = Math.hypot(q[0] - x, q[2] - z); if (d > 0.62 || d < 0.2 || (q[0] !== x && q[2] !== z)) continue;
      all++; const lo = Math.max(y + 0.05, b.min[1]), hi = Math.min(y + 1.9, b.max[1] + 0.06); let hit = false; for (const p of grid.near([q[0] - 0.3, lo, q[2] - 0.3], [q[0] + 0.3, hi, q[2] + 0.3])) if (p.max[0] > q[0] - 0.3 && p.min[0] < q[0] + 0.3 && p.max[2] > q[2] - 0.3 && p.min[2] < q[2] + 0.3 && p.max[1] > lo + 0.05 && p.min[1] < hi) { hit = true; break; } if (!hit) { empty++; spot ??= [q[0], y + 0.8, q[2]]; }
    }
    if (empty > 1 && empty / all > 0.34) air.push({ b, all, empty, spot });
  }
  for (const { b, all, empty, spot } of air) add('空氣牆', empty / all > 0.8 ? 'error' : 'warn', { s: { x: spot[0], y: spot[1], z: spot[2] }, p: b, n: empty }, `看不見的碰撞方塊旁有 ${empty}／${all} 個位置碰得到卻看不到東西`, '縮小碰撞方塊，或補上看得見的構件');
  for (const [x, y, z] of lost.slice(0, 20)) add('掉出場景', 'error', { s: { x, y, z }, p: null, n: 1 }, '往下沒有任何可以站的地方', '補上地板碰撞');
  return { issues, cells: cells.length, spots: cells, falls: falls.length, fell: falls.slice(0, 5), ms: Date.now() - began };
}
