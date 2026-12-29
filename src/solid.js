// 地面層的碰撞由看得見的形狀推導，不必每加一個花盆、球場就另外手寫一塊。
// 只補「看得到、碰得到卻沒有碰撞」的東西；已經有碰撞的一律不動。回傳補上的方塊數。
export const GROUND = {
  BASE: 0.06,  // 底部在這個高度以下才算放在地面上
  LIP: 0.065,  // 高於這個厚度，腳就要踩在上面（低於它的標線、地磚看不出陷入）
  STEP: 0.35,  // 物理系統能直接跨上的高度
  FOOT: 0.28,  // 窄於這個寬度的收邊、標線不算站立面
};
export function fillCollision({ boxes, rods, lumps, polys }, solidPoly) {
  const { BASE, LIP, STEP, FOOT } = GROUND, before = boxes.length, solid = boxes.filter(b => b.solid && b.y0 < 0.5), CELL = 4, cells = new Map(), at = v => Math.floor(v / CELL);
  for (const b of solid) if (b.x1 - b.x0 < 200) for (let i = at(b.x0); i <= at(b.x1); i++) for (let j = at(b.z0); j <= at(b.z1); j++) { const k = i * 4096 + j; cells.has(k) ? cells.get(k).push(b) : cells.set(k, [b]); }
  const covered = (x, z, h) => (cells.get(at(x) * 4096 + at(z)) ?? []).some(b => x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1 && b.y1 >= h - 0.05);
  const all = (x0, x1, z0, z1, h) => [[0.5, 0.5], [0.5, 0.06], [0.94, 0.5], [0.5, 0.94], [0.06, 0.5]].every(([u, v]) => covered(x0 + (x1 - x0) * u, z0 + (z1 - z0) * v, h)); // 大片的要整片都有碰撞才算，中間有樹或雕像不算
  const add = (x0, x1, y1, z0, z1) => boxes.push({ color: null, solid: true, x0, x1, y0: 0, y1, z0, z1 }), circle = (x, z, r) => Array.from({ length: 16 }, (_, i) => [x + r * Math.cos(i * Math.PI / 8), z + r * Math.sin(i * Math.PI / 8)]);
  for (let i = 0; i < before; i++) { const b = boxes[i]; if (b.color && !b.solid && b.y0 <= BASE && b.y1 > LIP && b.y1 <= STEP && Math.min(b.x1 - b.x0, b.z1 - b.z0) >= FOOT && !all(b.x0, b.x1, b.z0, b.z1, b.y1)) add(b.x0, b.x1, b.y1, b.z0, b.z1); }
  for (const { a, b, ra, rb, ball } of rods) { // 直立的圓柱：花盆、三角錐、圓形平台
    if (ball || Math.abs(a[0] - b[0]) + Math.abs(a[2] - b[2]) > 0.02) continue; const r = Math.max(ra, rb), y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]); if (y0 > BASE || y1 <= LIP || y1 > 1.5 || r < 0.14 || all(a[0] - r, a[0] + r, a[2] - r, a[2] + r, Math.min(y1, 0.9))) continue;
    if (r > 0.6) solidPoly(circle(a[0], a[2], r), y1); else { const k = r * 0.85; add(a[0] - k, a[0] + k, y1, a[2] - k, a[2] + k); }
  }
  for (const { at: [x, y, z], size: [a, h, c], rot } of lumps) { // 灌木、石頭：取中段的範圍，枝葉邊緣可以擦過去
    if (y - h > 0.25 || y > 0.9 || y + h * 0.7 <= LIP || Math.min(a, c) < 0.2) continue; const s = Math.abs(Math.sin(rot)), q = Math.abs(Math.cos(rot)), u = (a * q + c * s) * 0.62, v = (a * s + c * q) * 0.62, top = y + h * 0.7; if (!covered(x, z, Math.min(top, 0.9))) add(x - u, x + u, top, z - v, z + v);
  }
  for (const { points, y0, y1, flat } of polys) { // 平的多邊形：花圃、圓形廣場
    if (flat || Array.isArray(y0) || Array.isArray(y1) || y0 > BASE || y1 <= LIP || y1 > STEP) continue; const xs = points.map(p => p[0]), zs = points.map(p => p[1]), [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    if (Math.min(x1 - x0, z1 - z0) >= FOOT && !all(x0, x1, z0, z1, y1)) solidPoly(points, y1);
  }
  return boxes.length - before;
}
