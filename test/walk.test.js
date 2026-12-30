// 走遍全校：從校門出發，用和遊戲相同的碰撞計算找出所有站得到的位置。
import test from 'node:test';
import assert from 'node:assert/strict';
import * as world from '../src/world.js';
import * as skin from '../src/skin.js';
import { scanWorld } from '../dev/scan.js';

const { issues, stats } = scanWorld({ world, skin }, ['碰撞']), list = t => issues.filter(i => i.type === t && i.level !== 'minor').map(i => `${i.area} ${i.at}`);
test('走得到的範圍涵蓋全校', () => assert.ok(stats.碰撞.checked > 250000, `只走到 ${stats.碰撞.checked} 個位置`));
test('不會掉出場景、不會從高處墜落、腳下都有東西', () => assert.deepEqual([...list('掉出場景'), ...list('高處墜落'), ...list('腳下懸空')], []));
test('看得到的實體都擋得住', () => assert.deepEqual(list('穿過實體'), []));
test('隱形的牆只有校門口那一道', () => assert.ok(list('空氣牆').length <= 1, list('空氣牆').join('；')));
