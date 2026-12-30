// 一次完整的場景驗證。命令列、測試、瀏覽器除錯介面都走這裡，結果才會一樣。
//   use：{ world.js, skin.js } 兩個模組，可以是目前版本，也可以是舊版本（修復前後比較）
import { traced, partsOf } from './parts.js';
import { validate } from './checks.js';
import { checkWalk } from './walk.js';
import { createPhysics } from '../src/physics.js';

export function scanWorld({ world: { buildWorld, placeAt }, skin: { separate, seatSigns } }, only = null) {
  const tr = traced(buildWorld), w = tr.world, skin = separate(w.boxes); seatSigns(w.signs, skin);
  const parts = partsOf(tr, { skin }), out = { parts, world: w, ...validate({ world: w, parts, trees: w.trees, only, place: (x, y, z) => placeAt(x, y, z, w.rooms) }) };
  if (!only || only.includes('碰撞')) { // 把所有的門打開，從校門走遍全校
    const off = new Map(w.boxes.map(b => [b, b.off])); for (const d of w.doors) for (const b of d.boxes) b.off = true;
    const r = checkWalk({ parts, physics: createPhysics(w.boxes, w.pits), pits: w.pits, trees: w.trees, doors: w.doors, spawns: [[-1, -29, 0]], place: (x, y, z) => placeAt(x, y, z, w.rooms) }); for (const [b, v] of off) b.off = v;
    out.issues.push(...r.issues); out.spots = r.spots; out.stats.碰撞 = { checked: r.cells, found: r.issues.length, ms: r.ms, falls: r.falls };
  }
  const order = { error: 0, warn: 1, minor: 2 }; out.issues.sort((a, b) => order[a.level] - order[b.level] || (a.type < b.type ? -1 : a.type > b.type ? 1 : 0)); return out;
}

// 修復前後比較：同類型、相距 0.6 公尺內而且牽涉同樣的構件，當成同一筆（隱形的牆很長，回報的位置會移動，放寬到 30 公尺）
export function compare(before, after) {
  const key = i => `${i.type}|${i.parts.map(p => p.name).sort().join()}`, map = new Map(); for (const i of after) { const k = key(i); map.has(k) ? map.get(k).push(i) : map.set(k, [i]); }
  const used = new Set(), list = before.map(i => { const hit = (map.get(key(i)) ?? []).find(j => !used.has(j) && Math.hypot(...i.at.map((v, k) => v - j.at[k])) < (i.type === '空氣牆' ? 30 : 0.6)); if (hit) used.add(hit); return { ...i, status: hit ? '仍存在' : '已修復' }; });
  return [...list, ...after.filter(i => !used.has(i)).map(i => ({ ...i, status: '新出現' }))];
}
