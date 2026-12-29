// 避免閃爍：兩個同方向的面疊在同一平面（或相距不到 GAP）時，顯示卡分不出前後，畫面就會閃。
// 這裡只調整「畫出來」的方塊，把其中一面往外推 LIFT；碰撞用的方塊不變。
export const GAP = 0.006, LIFT = 0.01;
const AXES = [['x0', 'x1', 'y0', 'y1', 'z0', 'z1'], ['y0', 'y1', 'x0', 'x1', 'z0', 'z1'], ['z0', 'z1', 'x0', 'x1', 'y0', 'y1']];

// 樓板接縫與地底的底面永遠看不到，不必處理
const hiddenBottom = y => y <= 0 || [0.9, 4.5, 8.1].some(f => Math.abs(y - f) < 0.03);

// 找出互相重疊的面。回傳 [外側方塊, 內側方塊, 面的欄位名, 方向]
// only：只找牽涉到這些方塊的重疊（其餘的上一輪已經確認過，沒有移動就不必再比）
export function clashes(boxes, only = null) {
  const found = [], n = boxes.length, at = new Float64Array(n), hot = only ? Uint8Array.from(boxes, b => only.has(b) ? 1 : 0) : null;
  for (const [n0, n1, u0, u1, v0, v1] of AXES) for (const sign of [-1, 1]) {
    const key = sign < 0 ? n0 : n1, area = b => (b[u1] - b[u0]) * (b[v1] - b[v0]);
    const planes = new Map(), touched = new Set();
    for (let i = 0; i < n; i++) {
      const b = boxes[i], q = b[key]; if (key === 'y0' && hiddenBottom(q)) continue;
      const k = Math.floor(q / GAP), list = planes.get(k); at[i] = q; list ? list.push(i) : planes.set(k, [i]);
      if (hot?.[i]) { touched.add(k); touched.add(k - 1); }
    }
    for (const [k, own] of planes) {
      if (hot && !touched.has(k)) continue;
      const next = planes.get(k + 1), m0 = own.length, m = m0 + (next?.length ?? 0); if (m < 2) continue;
      const ids = next ? own.concat(next) : own, low = Float64Array.from(ids, i => boxes[i][u0]), order = Array.from(ids, (_, i) => i).sort((p, q) => low[p] - low[q]); // 兩格合在一起，沿 u 方向掃過去
      const A0 = new Float64Array(m), A1 = new Float64Array(m), B0 = new Float64Array(m), B1 = new Float64Array(m), Q = new Float64Array(m);
      for (let i = 0; i < m; i++) { const id = ids[order[i]], b = boxes[id]; A0[i] = b[u0]; A1[i] = b[u1]; B0[i] = b[v0]; B1[i] = b[v1]; Q[i] = at[id]; }
      for (let i = 0; i < m; i++) {
        const end = A1[i] - 0.005, c0 = B0[i], c1 = B1[i], q = Q[i], mine = order[i] < m0;
        for (let j = i + 1; j < m && A0[j] < end; j++) {
          if ((B1[j] < c1 ? B1[j] : c1) - (B0[j] > c0 ? B0[j] : c0) < 0.005 || !(mine || order[j] < m0) || Math.abs(q - Q[j]) >= GAP) continue;
          if ((A1[j] < A1[i] ? A1[j] : A1[i]) - (A0[j] > A0[i] ? A0[j] : A0[i]) < 0.005) continue;
          const ia = ids[order[i]], ib = ids[order[j]], a = boxes[ia], b = boxes[ib];
          if (a.color === b.color || (hot && !hot[ia] && !hot[ib])) continue;
          const d = (q - Q[j]) * sign; // 正值：a 較靠外。完全同平面時，讓面積較小的（通常是細節）在外側
          const aOut = Math.abs(d) > 1e-6 ? d > 0 : area(a) < area(b);
          found.push(aOut ? [a, b, key, sign] : [b, a, key, sign]);
        }
      }
    }
  }
  return found;
}

export function separate(boxes) {
  const skin = boxes.filter(b => b.color).map(b => ({ ...b }));
  for (let pass = 0, moved = null; pass < 12; pass++) {
    const list = clashes(skin, moved);
    if (!list.length) break;
    moved = new Set();
    for (const [out, inner, key, sign] of list) if ((out[key] - inner[key]) * sign < LIFT) { out[key] = inner[key] + sign * LIFT; moved.add(out); }
  }
  return skin;
}

// 牌子與彩繪貼在牆上：如果陷進牆面或貼得太近，往外移到牆面前 LIFT 的位置
export function seatSigns(signs, skin) {
  const near = new Map(), CELL = 2; // 依「哪一個面、在哪裡」分格，每塊牌子只比附近的方塊
  for (const b of skin) for (const n of ['x', 'z']) { const u = n === 'x' ? 'z' : 'x'; for (const e of ['0', '1']) { const f = n + e, c = Math.floor(b[f] / CELL); for (let i = Math.floor(b[u + 0] / CELL); i <= Math.floor(b[u + 1] / CELL); i++) { const k = f + c + ',' + i, list = near.get(k); list ? list.push(b) : near.set(k, [b]); } } }
  for (const s of signs) {
    const q = Math.round((s.ry ?? 0) / (Math.PI / 2));
    if (s.rx || Math.abs((s.ry ?? 0) - q * Math.PI / 2) > 1e-6) continue;
    const alongX = q % 2 !== 0, sign = [1, 1, -1, -1][(q % 4 + 4) % 4], n = alongX ? 'x' : 'z', u = alongX ? 'z' : 'x', key = n + (sign > 0 ? 1 : 0);
    let best = null; const hit = new Set();
    for (let c = Math.floor((s[n] - 0.07) / CELL); c <= Math.floor((s[n] + 0.07) / CELL); c++) for (let i = Math.floor((s[u] - s.w / 2) / CELL); i <= Math.floor((s[u] + s.w / 2) / CELL); i++) for (const b of near.get(key + c + ',' + i) ?? []) hit.add(b);
    for (const b of hit) {
      const d = (s[n] - b[key]) * sign;
      if (d <= -0.06 || d >= LIFT) continue;
      const w = Math.min(b[u + 1], s[u] + s.w / 2) - Math.max(b[u + 0], s[u] - s.w / 2), h = Math.min(b.y1, s.y + s.h / 2) - Math.max(b.y0, s.y - s.h / 2);
      if (w > 0.02 && h > 0.02 && (best === null || (b[key] - best) * sign > 0)) best = b[key];
    }
    if (best !== null) s[n] = best + sign * 0.012;
  }
}
