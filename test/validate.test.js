// 全校幾何驗證：任何人改了模型，重複、共平面、懸空、穿模都會在這裡被擋下來。
import test from 'node:test';
import assert from 'node:assert/strict';
import * as world from '../src/world.js';
import * as skin from '../src/skin.js';
import { scanWorld, compare } from '../dev/scan.js';

const { issues, stats, passed, parts } = scanWorld({ world, skin }, ['尺寸與座標', '重複模型', '面與法線', '共平面', '懸空', '植物落地', '穿模', '柱與物件', '存在依據']);
const bad = (...types) => issues.filter(i => i.level !== 'minor' && types.includes(i.type)).map(i => `${i.type} ${i.area} ${i.at} ${i.parts.map(p => p.src).join('／')}`);
test('每一項檢查都真的跑了', () => { for (const k of ['尺寸與座標', '重複模型', '面與法線', '共平面', '懸空', '植物落地', '穿模', '柱與物件']) assert.ok(stats[k].checked > 100, k); assert.ok(parts.length > 80000 && passed.length > 100); });
test('沒有座標、尺寸、法線的問題', () => assert.deepEqual(bad('座標', '尺寸', '反向面', '自我交叉', '退化三角形'), []));
test('沒有重複或搶著顯示的面', () => assert.deepEqual(bad('重複模型', '共平面'), []));
test('每一片獨立的牆都有存在依據', () => assert.deepEqual(bad('無依據牆體'), []));
test('沒有懸空、陷入或穿模的構件', () => assert.deepEqual(bad('懸空', '陷入', '穿模'), []));

test('故意放壞的構件，工具抓得到', () => { // 只看「零異常」不能證明工具有用
  const broken = { ...world, buildWorld: (...a) => { const w = world.buildWorld(...a), box = (color, x0, x1, y0, y1, z0, z1) => w.boxes.push({ color, x0, x1, y0, y1, z0, z1, solid: false }); box('red', 200, 201, 5, 6, 200, 201); box('blue', 210, 212, -0.1, 0.5, 200, 202); w.polys.push({ color: 'red', points: [[211, 200], [213, 200], [213, 202], [211, 202]], y0: -0.1, y1: 0.5 }); box('gold', 220, 221, -0.1, 1, 200, 201); box('gold', 220, 221, -0.1, 1, 200, 201); return w; } };
  const found = scanWorld({ world: broken, skin }, ['重複模型', '共平面', '懸空']).issues.filter(i => i.at[0] > 190).map(i => i.type);
  for (const t of ['懸空', '共平面', '重複模型']) assert.ok(found.includes(t), `${t} 沒有抓到：${found}`);
});
test('樓梯口多出來的牆，工具抓得到', () => { // 就是中棟一樓樓梯口被移除的那一道
  const old = { ...world, buildWorld: (...a) => { const w = world.buildWorld(...a); w.boxes.push({ color: 'whiteTile', x0: -16.5, x1: -15.4, y0: 0.9, y1: 4.2, z0: 31.4, z1: 31.6, solid: true }); return w; } };
  assert.equal(scanWorld({ world: old, skin }, ['存在依據']).issues.length, 1);
});
test('前後比較：修好的、還在的、新出現的分得開', () => {
  const i = (type, x) => ({ type, at: [x, 0, 0], parts: [{ name: 'a' }] });
  assert.deepEqual(compare([i('懸空', 0), i('懸空', 9)], [i('懸空', 0.1), i('穿模', 5)]).map(v => v.status), ['仍存在', '已修復', '新出現']);
});
