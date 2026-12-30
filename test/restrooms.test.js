// 廁所男女分區、獨立出入口、通行，以及樓梯頂樓不再有懸空牆板。
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildWorld } from '../src/world.js';

const world = buildWorld(), halls = world.rooms.filter(r => r.wc && !r.solo);
const body = 0.28, R = r => ({ men: r.name === '男廁' });
const solid = world.boxes.filter(b => b.solid && !b.off);
// 站在 (x, z) 會不會撞到東西（只看腰到頭）
const free = (x, z, y) => !solid.some(b => b.x0 < x + body && b.x1 > x - body && b.z0 < z + body && b.z1 > z - body && b.y1 > y + 0.36 && b.y0 < y + 1.65);
// 從門外開始鋪格子，走得到哪裡；bounds 限制在這處廁所與門前走廊
const flood = (x, z, y, [x0, x1, z0, z1]) => {
  const s = 0.05, key = (i, j) => `${i},${j}`, seen = new Set([key(0, 0)]), todo = [[0, 0]];
  while (todo.length) { const [i, j] = todo.pop(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const m = i + a, n = j + b, X = x + m * s, Z = z + n * s, k = key(m, n); if (seen.has(k) || X < x0 || X > x1 || Z < z0 || Z > z1 || !free(X, Z, y)) continue; seen.add(k); todo.push([m, n]); } }
  return [...seen].map(k => { const [i, j] = k.split(',').map(Number); return [x + i * s, z + j * s]; });
};

test('教室大樓每一處廁所都是男、女各一間', () => {
  assert.equal(halls.length, 16); assert.equal(world.rooms.filter(r => r.name === '廁所').length, 0);
  const at = new Map(); for (const r of halls) { const k = `${r.where}${r.y}`; at.set(k, [...at.get(k) ?? [], r]); }
  assert.equal(at.size, 8);
  for (const [k, list] of at) { assert.deepEqual(list.map(r => r.name).sort(), ['女廁', '男廁'], k); const [a, b] = list.sort((m, n) => m.x0 - n.x0); assert.ok(b.x0 - a.x1 >= 0.09, `${k} 中間要有隔牆`); assert.ok(Math.abs(a.door[0] - b.door[0]) > 0.6, `${k} 要有各自的門口`); }
});

test('男女廁之間走不過去，也看不過去；各自從自己的門口走到最裡面', () => {
  for (const r of halls) {
    const pair = halls.find(q => q !== r && q.where === r.where && q.y === r.y), deep = r.dir ? 1 : -1, near = r.dir ? r.z0 : r.z1, tag = `${r.label} ${r.y}`;
    // 只在廁所裡面走：不經過走廊就到不了另一邊
    const inside = flood((r.door[0]), near + deep * 0.35, r.y, [Math.min(r.x0, pair.x0), Math.max(r.x1, pair.x1), r.z0, r.z1]);
    assert.ok(inside.every(([x]) => x > r.x0 - 0.05 && x < r.x1 + 0.05), `${tag} 不能從裡面走到另一間`);
    const far = Math.max(...inside.map(([, z]) => (z - near) * deep)), len = r.z1 - r.z0;
    assert.ok(far > len - 2.6, `${tag} 走得到 ${far.toFixed(2)}／${len.toFixed(2)} 公尺`);
    // 眼睛高度的隔牆從前到後沒有缺口
    const wall = [Math.min(r.x1, pair.x1), Math.max(r.x0, pair.x0)];
    for (let z = r.z0 + 0.05; z < r.z1 - 0.05; z += 0.1) assert.ok(solid.some(b => b.color && !/^glass$/.test(b.color) && b.x0 < wall[1] && b.x1 > wall[0] && b.z0 <= z && b.z1 >= z && b.y0 < r.y + 1.5 && b.y1 > r.y + 1.5), `${tag} z=${z.toFixed(2)} 的隔牆有缺口`);
  }
});

test('男廁有小便斗、女廁沒有；兩邊的隔間與水槽不是同一套', () => {
  const inRoom = (r, b) => b.x0 >= r.x0 - 0.02 && b.x1 <= r.x1 + 0.02 && b.z0 >= r.z0 - 0.02 && b.z1 <= r.z1 + 0.02 && b.y0 >= r.y - 0.05 && b.y1 < r.y + 3.3;
  const doors = r => world.doors.filter(d => Math.abs(d.y - r.y) < 0.2 && d.x > r.x0 && d.x < r.x1 && d.z > r.z0 && d.z < r.z1 && !d.slide).length, sensors = r => world.boxes.filter(b => b.color === 'shutter' && inRoom(r, b) && b.y0 > r.y + 0.8 && b.y1 < r.y + 1.3).length;
  for (const r of halls) { const n = sensors(r); if (R(r).men) assert.ok(n >= 3, `${r.label} 小便斗 ${n}`); else assert.equal(n, 0, r.label); assert.ok(doors(r) >= 3, r.label); }
  const count = (where, y, name) => doors(halls.find(r => r.where === where && r.y === y && r.name === name));
  assert.notEqual(count('前棟東側', 0.9, '男廁'), count('前棟東側', 0.9, '女廁'));
});

test('沒有照片的廁所標明是示意', () => {
  for (const r of halls) { assert.equal(r.grade, r.where === '前棟東側' ? 'B' : 'D'); assert.equal(/示意/.test(r.label), r.grade === 'D', r.label); }
});

test('六座樓梯的頂樓：梯井中間沒有懸空的牆板', () => {
  // 三樓（後棟二樓）樓板以上，梯井範圍內的扶手牆只能貼著樓板邊
  const wells = [[-59, -54.6, 3.3, -6.3, 8.1], [53.6, 58, 3.3, -6.3, 8.1], [-58.5, -54.1, 21.6, 29.2, 4.5]];
  for (const [x0, x1, za, zb, y] of wells) {
    const mid = (x0 + x1) / 2, lo = Math.min(za, zb), hi = Math.max(za, zb);
    const plate = world.boxes.filter(b => b.color && b.x0 > mid - 0.3 && b.x1 < mid + 0.3 && b.z1 - b.z0 > 0.5 && b.z0 > lo && b.z1 < hi && b.y0 > y - 0.1 && b.y1 < y + 1.3 && b.y1 - b.y0 > 0.6);
    assert.deepEqual(plate, [], `${x0} 頂樓`);
  }
});
