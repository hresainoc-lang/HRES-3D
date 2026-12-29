import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, TOP, autoStep, createAuto, fromQuery, guess, indexOf } from '../src/quality.js';
import { clean, load, save, DEFAULTS } from '../src/settings.js';
import { summary } from '../src/perf.js';
import { PAD, pack } from '../src/atlas.js';
import { readFileSync } from 'node:fs';

const play = (speed, start, seconds = 120) => { const a = createAuto(start); let changes = 0; for (let i = 0; i < seconds; i++) if (autoStep(a, speed(a.level)) !== null) changes++; return { a, changes }; };
test('四級畫質由低到高，成本只增不減', () => {
  assert.deepEqual(LEVELS.map(l => l.name), ['流暢', '標準', '高畫質', '極致展示']);
  for (let i = 1; i < LEVELS.length; i++) for (const k of ['dpr', 'shadow', 'msaa', 'ao', 'grass', 'reach']) assert.ok(LEVELS[i][k] >= LEVELS[i - 1][k], `${LEVELS[i].id}.${k}`);
});
test('網址的 ?q= 保留原本的 high、low', () => { assert.equal(fromQuery('high'), 'high'); assert.equal(fromQuery('low'), 'smooth'); assert.equal(fromQuery('nope'), null); assert.equal(fromQuery(null), null); });
test('自動畫質：跑不動就降一級，而且會穩定下來', () => {
  const { a, changes } = play(l => [70, 50, 22][l], 2); assert.equal(a.level, 1); assert.ok(changes <= 2, `${changes}`);
  assert.equal(play(l => [20, 14, 8][l], 2).a.level, 0);
});
test('自動畫質：很順才往上升，最高到高畫質，升上去跑不動就不再試', () => {
  assert.equal(play(() => 60, 0).a.level, TOP); assert.equal(play(() => 60, 1).a.level, 2);
  const { a, changes } = play(l => l === 2 ? 30 : 60, 1, 400); assert.equal(a.level, 1); assert.ok(changes <= 3, `${changes}`);
});
test('自動畫質：螢幕鎖在 30 格時，降級沒有用就還原', () => { const { a, changes } = play(() => 30, 2, 300); assert.equal(a.level, 2); assert.ok(changes <= 4, `${changes}`); });
test('第一次開啟的猜測不會離譜', () => {
  assert.equal(guess({ gpu: 'Google SwiftShader' }), 0); assert.equal(guess({ gpu: 'NVIDIA GeForce RTX 3060', cores: 12 }), 2);
  assert.equal(guess({ gpu: 'Intel(R) UHD Graphics 630', cores: 12 }), 1); assert.equal(guess({ gpu: 'Mali-G57', touch: true, cores: 8 }), 1);
});
test('設定：壞掉或超出範圍的內容會修正，存得進也讀得回', () => {
  assert.deepEqual(clean(null), DEFAULTS); assert.deepEqual(clean({ quality: 'x', fov: 999, sense: 'abc', bob: -3, hud: 1 }), { ...DEFAULTS, fov: 95 });
  assert.equal(DEFAULTS.bob, 0, '走路晃動預設關閉');
  const box = new Map(), store = { getItem: k => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) }; save(store, { ...DEFAULTS, fov: 80 }); assert.equal(load(store).fov, 80);
  assert.deepEqual(load(null), DEFAULTS); save(null, DEFAULTS); box.set('hres3d-settings', '{'); assert.deepEqual(load(store), DEFAULTS);
});
test('效能統計：平均、最慢 1% 都由每一格的時間算出來', () => {
  const s = summary([...Array(99).fill(10), 110]); assert.ok(Math.abs(s.ms - 11) < 1e-9 && Math.abs(s.fps - 1000 / 11) < 1e-9); assert.ok(Math.abs(s.low - 1000 / 110) < 1e-9); assert.equal(summary([]).fps, 0);
});
test('牌子排進大貼圖：不重疊、不超出邊界', () => {
  const sizes = Array.from({ length: 300 }, (_, i) => [60 + i * 37 % 700, 40 + i * 53 % 900]), { at, pages } = pack(sizes); assert.equal(at.filter(Boolean).length, 300);
  for (const p of pages) assert.ok(p.w <= 2048 && p.h <= 2048);
  for (let i = 0; i < 300; i++) for (let j = i + 1; j < 300; j++) { const a = at[i], b = at[j]; if (a.page !== b.page) continue; assert.ok(a.x + sizes[i][0] + PAD <= b.x || b.x + sizes[j][0] + PAD <= a.x || a.y + sizes[i][1] + PAD <= b.y || b.y + sizes[j][1] + PAD <= a.y, `${i},${j}`); }
});
test('基準版本完整保留，比較頁兩個版本都指得到', () => {
  const at = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'); assert.match(at('baseline/index.html'), /baseline\/src\/main\.js/); assert.match(at('baseline/src/main.js'), /window\.campus/);
  assert.match(at('compare.html'), /baseline\/index\.html/); for (const id of ['quality', 'fov', 'sense', 'bob', 'hud', 'meter', 'loadbar']) assert.match(at('index.html'), new RegExp(`id="${id}"`));
});
