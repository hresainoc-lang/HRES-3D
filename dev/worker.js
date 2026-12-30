// 在背景執行緒跑全校驗證，畫面不會卡住
import * as world from '../src/world.js';
import * as skin from '../src/skin.js';
import { scanWorld } from './scan.js';
const { parts, issues, passed, stats, spots } = scanWorld({ world, skin });
const box = new Float32Array(parts.length * 6); parts.forEach((p, i) => box.set([...p.min, ...p.max], i * 6));
const at = new Float32Array(spots.length * 3); spots.forEach((s, i) => at.set([s.x, s.y, s.z], i * 3));
postMessage({ issues, passed, stats, box, at, name: parts.map(p => `${p.color ?? '碰撞體'}（${p.kind}）　${p.src}`) }, [box.buffer, at.buffer]);
