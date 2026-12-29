import test from 'node:test';
import assert from 'node:assert/strict';
import { buildWorld, FLOOR0, FLOOR_H, PLACES } from '../src/world.js';
import { createPhysics, createPlayer } from '../src/physics.js';
import { RUN, WALK, advance, createMotion, drawn, lost, wish } from '../src/motion.js';

const world = buildWorld(), physics = createPhysics(world.boxes, world.pits);
const go = (p, want, seconds, fps, each) => { const m = createMotion(p); for (let i = 0; i < seconds * fps; i++) { advance(m, p, physics, want, false, 1 / fps); each?.(m, p); } return m; };
const near = (a, b, eps, what) => assert.ok(Math.abs(a - b) < eps, `${what} ${a} 應接近 ${b}`);

test('斜走跟直走一樣快', () => {
  for (const yaw of [0, 0.7, 2.9]) { near(Math.hypot(...wish(1, 0, false, yaw)), WALK, 1e-9, '側走'); near(Math.hypot(...wish(1, -1, false, yaw)), WALK, 1e-9, '斜走'); near(Math.hypot(...wish(-1, -1, true, yaw)), RUN, 1e-9, '斜跑'); }
  near(Math.hypot(...wish(0.3, 0, false, 1)), WALK * 0.3, 1e-9, '搖桿推一點');
});
test('走的距離不隨畫面更新率改變', () => {
  const far = [24, 30, 60, 75, 144, 240].map(fps => { const p = createPlayer(-22, 118, 0.1); go(p, wish(0, -1, false, 0), 3, fps); return 118 - p.z; });
  for (const d of far) near(d, far[2], 0.1, '距離'); assert.ok(far[2] > 14 && far[2] < 15, `${far[2]}`);
});
test('起步與停下是漸進的，但很快就到位', () => {
  const p = createPlayer(-22, 118, 0.05), m = go(p, [0, 0], 0.5, 60); advance(m, p, physics, [0, -WALK], false, 1 / 60); assert.ok(-m.vz > 0.1 && -m.vz < WALK * 0.5);
  for (let i = 0; i < 30; i++) advance(m, p, physics, [0, -WALK], false, 1 / 60); assert.ok(-m.vz > WALK * 0.98);
  const z = p.z; for (let i = 0; i < 30; i++) advance(m, p, physics, [0, 0], false, 1 / 60); assert.equal(m.vz, 0); assert.ok(z - p.z < 0.5, `滑行 ${z - p.z}`);
});
test('畫面位置每一格都平順前進，不會忽快忽慢', () => {
  for (const fps of [50, 75, 144, 165]) { const p = createPlayer(-22, 118, 0.05), at = []; go(p, [0, -WALK], 2, fps, (m, q) => at.push(drawn(m, q)[1])); const d = at.slice(fps).map((z, i, a) => i ? a[i - 1] - z : null).slice(1); assert.ok(Math.max(...d) - Math.min(...d) < 0.002, `${fps}：${Math.min(...d)}–${Math.max(...d)}`); }
});
test('全速撞牆不會穿過去，貼牆也不留衝力', () => {
  for (const fps of [15, 30, 60, 144]) { const p = createPlayer(9.2, 5, 1), m = go(p, [0, -RUN], 3, fps); assert.ok(p.z > -7, `${fps}`); assert.ok(physics.hits(p.x, p.y, p.z).length === 0); assert.ok(Math.abs(m.vz) < 0.5); }
});
test('不管更新率高低，都走得上前棟西側樓梯', () => {
  for (const fps of [20, 60, 144]) {
    const p = createPlayer(-57.8, 5, 1), m = createMotion(p);
    for (const [x, z] of [[-57.8, 5], [-57.8, 0], [-55.8, 0], [-55.8, 5]]) for (let i = 0; Math.hypot(x - p.x, z - p.z) > 0.2; i++) { assert.ok(i < fps * 20, `${fps} 走不到 ${x},${z}`); const d = Math.hypot(x - p.x, z - p.z), v = Math.min(3, d * 6); advance(m, p, physics, [(x - p.x) / d * v, (z - p.z) / d * v], false, 1 / fps); }
    near(p.y, FLOOR0 + FLOOR_H, 0.15, `${fps} 二樓`);
  }
});
test('掉出校園或位置壞掉時，送回最後站穩的地方', () => {
  const p = createPlayer(0, -20, 0.1), m = go(p, [0, 0], 1, 60), was = { x: p.x, z: p.z }; p.y = -50; advance(m, p, physics, [0, 0], false, 1 / 60); assert.ok(p.y > -0.1, '地面以下會直接回到地面'); p.x = 500; advance(m, p, physics, [0, 0], false, 1 / 60); near(p.x, was.x, 0.01, 'x'); near(p.z, was.z, 0.01, 'z'); assert.equal(m.rescued, 1);
  p.x = NaN; advance(m, p, physics, [0, 0], false, 1 / 60); assert.ok(Number.isFinite(p.x));
  for (const { spawn } of PLACES) if (spawn) assert.ok(!lost({ x: spawn[0], y: 0, z: spawn[1] }));
});
test('到處亂走三千步，不會卡進牆裡、也不會掉出地圖', () => {
  let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (const { spawn: s } of PLACES.filter(p => p.spawn)) { const p = createPlayer(s[0], s[1], s[3] ?? 1), m = createMotion(p); let yaw = 0;
    for (let i = 0; i < 200; i++) { if (i % 12 === 0) yaw = rnd() * 6.283; advance(m, p, physics, wish(0, -1, rnd() < 0.5, yaw), rnd() < 0.03, 1 / 30); assert.equal(m.rescued, 0); }
    assert.equal(physics.hits(p.x, p.y + 0.01, p.z).length, 0, `${p.x},${p.y},${p.z}`); }
});
