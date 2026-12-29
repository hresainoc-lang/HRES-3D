// 場景驗證用：把 buildWorld() 的資料轉成「凸多面體」清單，瀏覽器與 Node 共用。只在開發時載入，遊戲本身不會用到。
// 每個構件：{ id, kind, color, src, solid, verts, faces, min, max, thin, open }
//   src 是產生它的程式位置（檔名:行號）；verts/faces 需要時才算（六萬多個方塊，先不展開）。

// 建立校園時記下每筆資料是哪一行程式加進去的。暫時接手 push，建完就還原，不必改遊戲程式。
export function traced(build) {
  const push = Array.prototype.push, from = new WeakMap(), limit = Error.stackTraceLimit; let busy = false;
  Error.stackTraceLimit = 9;
  Array.prototype.push = function (...items) {
    if (!busy) for (const it of items) if (it && !from.has(it) && typeof it === 'object' && !Array.isArray(it) && ('color' in it || 'text' in it || 'w' in it)) {
      busy = true;
      const lines = new Error().stack.split('\n').slice(2).map(l => /src\/([\w-]+\.js):(\d+)/.exec(l)).filter(Boolean).map(m => `${m[1]}:${m[2]}`);
      from.set(it, lines); busy = false;
    }
    return push.apply(this, items);
  };
  try { return { world: build(), from }; } finally { Array.prototype.push = push; Error.stackTraceLimit = limit; }
}
// 共用的小工具（box、beam、rod…）不是真正的來源，往外找一層
const helper = /^(world|doors)\.js:(\d+)$/;
const origin = (lines, floor) => { const l = (lines ?? []).filter((v, i, a) => v !== a[i - 1]), i = Math.max(0, l.findIndex(v => { const m = helper.exec(v); return !m || +m[2] > floor; })); return l.slice(i, i + 3).join(' ← ') || '?'; }; // 最近的在前，後面是呼叫它的地方

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = v => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

const BOX = [[0, 4, 6, 2], [1, 3, 7, 5], [0, 1, 5, 4], [2, 6, 7, 3], [0, 2, 3, 1], [4, 5, 7, 6]]; // 頂點編號 = x*4 + y*2 + z；每面由外側看是逆時針
// 尤拉角 YXZ：先繞 z、再繞 x、最後繞 y（與 main.js 相同）
export function axes([rx, ry, rz]) {
  const [a, b, c, d, e, f] = [Math.cos(rx), Math.sin(rx), Math.cos(ry), Math.sin(ry), Math.cos(rz), Math.sin(rz)];
  return [[c * e + d * b * f, a * f, -d * e + c * b * f], [-c * f + d * b * e, a * e, d * f + c * b * e], [d * a, -b, c * a]];
}
const corners = (at, half, ax) => Array.from({ length: 8 }, (_, i) => { const s = [i & 4 ? 1 : -1, i & 2 ? 1 : -1, i & 1 ? 1 : -1]; return at.map((v, k) => v + s[0] * half[0] * ax[0][k] + s[1] * half[1] * ax[1][k] + s[2] * half[2] * ax[2][k]); });
const bounds = verts => { const min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9]; for (const v of verts) for (let k = 0; k < 3; k++) { if (v[k] < min[k]) min[k] = v[k]; if (v[k] > max[k]) max[k] = v[k]; } return { min, max }; };
const prism = (lo, hi) => { const n = lo.length; return { verts: [...lo, ...hi], faces: [[...Array(n).keys()], [...Array(n).keys()].map(i => 2 * n - 1 - i), ...Array.from({ length: n }, (_, i) => [i, n + i, n + (i + 1) % n, (i + 1) % n])] }; };

export function shape(p) { // 需要頂點與面的時候才展開；面一律整理成法線朝外
  if (p.verts) return p;
  const [a, b] = [p.min, p.max]; p.verts = corners(a.map((v, i) => (v + b[i]) / 2), a.map((v, i) => (b[i] - v) / 2), [[1, 0, 0], [0, 1, 0], [0, 0, 1]]); p.faces = BOX; return p;
}
export function planes(p) { // 每個面：{ n 朝外法線, d, pts }
  if (p.planes) return p.planes;
  shape(p); const mid = p.verts.reduce((t, v) => t.map((q, i) => q + v[i] / p.verts.length), [0, 0, 0]);
  return p.planes = p.faces.map(f => {
    let pts = f.map(i => p.verts[i]), n = [0, 0, 0]; for (let i = 0; i < pts.length; i++) { const u = pts[i], v = pts[(i + 1) % pts.length]; n[0] += (u[1] - v[1]) * (u[2] + v[2]); n[1] += (u[2] - v[2]) * (u[0] + v[0]); n[2] += (u[0] - v[0]) * (u[1] + v[1]); }
    const area = Math.hypot(...n) / 2; n = unit(n); if (!p.open && dot(n, sub(pts[0], mid)) < 0) { n = n.map(v => -v); pts = pts.slice().reverse(); }
    return { n, d: dot(n, pts[0]), pts, area };
  });
}

export function partsOf({ world, from }, { skin = null, floor = 100 } = {}) {
  const parts = [], add = (kind, i, o, extra) => { const p = { id: `${kind}-${i}`, kind, color: o.color ?? null, src: origin(from.get(o), floor), solid: !!o.solid, ...extra }; if (!p.min) Object.assign(p, bounds(p.verts)); parts.push(p); return p; };
  let shown = 0; world.boxes.forEach((b, i) => { // 有顏色的用錯開後的位置（與畫面相同），沒有顏色的是純碰撞
    const v = b.color && skin ? skin[shown++] : b; add(b.color ? 'box' : 'block', i, b, { min: [v.x0, v.y0, v.z0], max: [v.x1, v.y1, v.z1], raw: b, off: !!b.off });
  });
  world.beams.forEach((b, i) => { const ax = axes(b.rot); add('beam', i, b, { verts: corners(b.at, b.size.map(v => v / 2), ax), faces: BOX, ax }); });
  world.rods.forEach((r, i) => {
    if (r.ball) { const [x, y, z] = r.a, k = r.ball; add('ball', i, r, { min: [x - k, y - k, z - k], max: [x + k, y + k, z + k] }); return; }
    const d = unit(sub(r.b, r.a)), u = unit(cross(d, Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), v = cross(d, u), ring = (c, k) => Array.from({ length: 10 }, (_, j) => { const q = j * Math.PI / 5; return c.map((w, m) => w + Math.max(k, 1e-4) * (u[m] * Math.cos(q) + v[m] * Math.sin(q))); });
    add('rod', i, r, prism(ring(r.a, r.ra), ring(r.b, r.rb)));
  });
  world.polys.forEach((q, i) => {
    const h = (v, j) => Array.isArray(v) ? v[j] : v, lo = q.points.map(([x, z], j) => [x, h(q.y0, j), z]), hi = q.points.map(([x, z], j) => [x, h(q.y1, j), z]);
    add('poly', i, q, q.flat ? { verts: hi, faces: [hi.map((_, j) => j)], open: true, raw: q } : { ...prism(lo, hi), raw: q });
  });
  world.arcs.forEach((a, i) => { const n = Math.max(3, Math.ceil((a.to - a.from) * a.r / 0.5)); for (let j = 0; j < n; j++) { // 弧面沒有厚度：切成小段平面
    const at = k => { const q = a.from + (a.to - a.from) * k / n; return [a.x + a.r * Math.sin(q), a.z + a.r * Math.cos(q)]; }, [p, q] = [at(j), at(j + 1)];
    add('arc', `${i}.${j}`, a, { verts: [[p[0], a.y0, p[1]], [q[0], a.y0, q[1]], [q[0], a.y1, q[1]], [p[0], a.y1, p[1]]], faces: [[0, 1, 2, 3]], open: true });
  } });
  world.lumps.forEach((l, i) => { const c = Math.cos(l.rot), s = Math.sin(l.rot); const verts = []; for (const [y, k] of [[-0.95, 0.3], [-0.5, 0.85], [0, 1], [0.5, 0.85], [0.95, 0.3]]) for (let j = 0; j < 8; j++) { const q = j * Math.PI / 4, a = Math.cos(q) * k * l.size[0], b = Math.sin(q) * k * l.size[2]; verts.push([l.at[0] + a * c + b * s, l.at[1] + y * l.size[1], l.at[2] - a * s + b * c]); }
    const faces = [[0, 1, 2, 3, 4, 5, 6, 7], [39, 38, 37, 36, 35, 34, 33, 32]]; for (let r = 0; r < 4; r++) for (let j = 0; j < 8; j++) faces.push([r * 8 + j, r * 8 + (j + 1) % 8, r * 8 + 8 + (j + 1) % 8, r * 8 + 8 + j]); add('lump', i, l, { verts, faces }); });
  world.signs.forEach((g, i) => { const ax = axes([g.rx ?? 0, g.ry ?? 0, 0]); const P = (a, b) => [g.x, g.y, g.z].map((v, k) => v + a * g.w / 2 * ax[0][k] + b * g.h / 2 * ax[1][k]); add('sign', i, g, { color: `牌子${g.text ? '「' + g.text.replace(/\s+/g, ' ').slice(0, 14) + '」' : ''}`, verts: [P(-1, -1), P(1, -1), P(1, 1), P(-1, 1)], faces: [[0, 1, 2, 3]], open: true }); });
  world.rings.forEach((r, i) => { const e = r.R + r.r, t = r.r, h = r.axis === 'x' ? [t, e, e] : [e, t, e]; add('ring', i, r, { min: r.at.map((v, k) => v - h[k]), max: r.at.map((v, k) => v + h[k]) }); });
  world.flags.forEach((f, i) => add('flag', i, f, { min: [f.at[0] - 0.2, f.at[1] - 0.5, f.at[2] - 0.2], max: [f.at[0] + 0.2, f.at[1] + 0.02, f.at[2] + 0.2] }));
  world.arches.forEach((a, i) => { for (const s of [-1, 1]) { const x = [a.x + s * a.rx, a.x + s * a.width / 2].sort((p, q) => p - q); add('arch', `${i}.${s}`, a, { min: [x[0], a.y0, a.z], max: [x[1], a.y1, a.z + a.depth] }); } add('arch', `${i}.0`, a, { min: [a.x - a.rx, a.y0 + a.ry, a.z], max: [a.x + a.rx, a.y1, a.z + a.depth] }); });
  world.tracks.forEach((t, i) => { const n = 24, P = (r, s, q) => [t.cx + s * t.half + s * r * Math.sin(q), t.cz - r * Math.cos(q)]; // 環形跑道：兩個半圓加兩段直道
    const piece = (k, pts) => add('poly', `track-${i}.${k}`, t, { color: 'track', src: 'main.js', verts: pts.map(([x, z]) => [x, t.y ?? 0.05, z]), faces: [pts.map((_, j) => j)], open: true, raw: { points: pts } });
    for (const s of [-1, 1]) { for (let j = 0; j < n; j++) piece(`${s}.${j}`, [P(t.inner, s, j * Math.PI / n), P(t.outer, s, j * Math.PI / n), P(t.outer, s, (j + 1) * Math.PI / n), P(t.inner, s, (j + 1) * Math.PI / n)]); piece(`s${s}`, [[-1, t.inner], [1, t.inner], [1, t.outer], [-1, t.outer]].map(([a, r]) => [t.cx + a * t.half, t.cz + s * r])); }
  });
  parts.forEach((p, i) => { p.i = i; });
  return parts;
}

// 空間索引：3 公尺格子
export function gridOf(parts, cell = 3) {
  const cells = new Map(), at = v => Math.floor(v / cell), E = 0.026, lo = v => at(v - E), hi = v => at(v + E); // 每格多收 2.6 公分，貼在格線兩側的構件才不會漏掉
  for (const p of parts) for (let x = lo(p.min[0]); x <= hi(p.max[0]); x++) for (let y = lo(p.min[1]); y <= hi(p.max[1]); y++) for (let z = lo(p.min[2]); z <= hi(p.max[2]); z++) { const k = (x + 512) * 1048576 + (y + 64) * 1024 + z + 512, l = cells.get(k); l ? l.push(p) : cells.set(k, [p]); }
  return {
    cells, near(min, max) { const out = new Set(); for (let x = at(min[0]); x <= at(max[0]); x++) for (let y = at(min[1]); y <= at(max[1]); y++) for (let z = at(min[2]); z <= at(max[2]); z++) for (const p of cells.get((x + 512) * 1048576 + (y + 64) * 1024 + z + 512) ?? []) out.add(p); return out; },
    pairs(run, grow = 0, use = () => true) { // 外框相距 grow 以內的每一對恰好給一次：只在兩者共有的第一格裡回報
      for (const [k, list] of cells) { const cx = Math.floor(k / 1048576) - 512, cy = Math.floor(k % 1048576 / 1024) - 64, cz = k % 1024 - 512, own = list.filter(use).sort((a, b) => a.min[0] - b.min[0]);
        for (let i = 0; i < own.length; i++) { const a = own[i]; for (let j = i + 1; j < own.length; j++) { const b = own[j]; if (b.min[0] > a.max[0] + grow) break;
          if (b.min[1] > a.max[1] + grow || a.min[1] > b.max[1] + grow || b.min[2] > a.max[2] + grow || a.min[2] > b.max[2] + grow) continue;
          if (Math.max(lo(a.min[0]), lo(b.min[0])) !== cx || Math.max(lo(a.min[1]), lo(b.min[1])) !== cy || Math.max(lo(a.min[2]), lo(b.min[2])) !== cz) continue;
          run(a, b); } } }
    },
  };
}

const AABB = p => p.kind === 'box' || p.kind === 'block' || p.kind === 'arch';
const edges = p => { if (p.edges) return p.edges; const out = []; for (const f of shape(p).faces) for (let i = 0; i < f.length; i++) { const e = unit(sub(p.verts[f[(i + 1) % f.length]], p.verts[f[i]])); if (Math.hypot(...e) > 0.5 && !out.some(o => Math.abs(dot(o, e)) > 0.9995)) out.push(e); } return p.edges = out; };
// 分離軸檢測：回傳兩個凸形狀的間隔；負值是最小穿入深度
export function gap(a, b) {
  if (AABB(a) && AABB(b)) return Math.max(a.min[0] - b.max[0], b.min[0] - a.max[0], a.min[1] - b.max[1], b.min[1] - a.max[1], a.min[2] - b.max[2], b.min[2] - a.max[2]);
  let best = -1e9; const test = n => { let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (const v of a.verts) { const d = dot(v, n); if (d < a0) a0 = d; if (d > a1) a1 = d; } for (const v of b.verts) { const d = dot(v, n); if (d < b0) b0 = d; if (d > b1) b1 = d; } const g = Math.max(a0 - b1, b0 - a1); if (g > best) best = g; };
  shape(a); shape(b); for (const p of [a, b]) for (const f of planes(p)) test(f.n);
  if (best > 0.05) return best;
  for (const e of edges(a)) for (const f of edges(b)) { const n = cross(e, f), l = Math.hypot(...n); if (l > 0.02) test(n.map(v => v / l)); }
  return best;
}
export const inside = (p, [x, y, z], pad = 0) => {
  if (x < p.min[0] - pad || x > p.max[0] + pad || y < p.min[1] - pad || y > p.max[1] + pad || z < p.min[2] - pad || z > p.max[2] + pad || p.open) return false;
  return AABB(p) || planes(p).every(f => dot(f.n, [x, y, z]) <= f.d + pad);
};
export const size = p => p.max.map((v, i) => v - p.min[i]);
export const middle = p => p.max.map((v, i) => (v + p.min[i]) / 2);
