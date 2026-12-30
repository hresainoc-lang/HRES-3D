// 場景驗證（命令列）
//   node tools/validate.mjs [專案資料夾] [輸出.json]
//   node tools/validate.mjs --compare 修復前.json 修復後.json 輸出資料夾    產生異常清單（csv）與前後對照（json）
//   ONLY=共平面,碰撞 node tools/validate.mjs    只跑其中幾項
import { pathToFileURL } from 'node:url';
import { resolve, join } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import { LEVELS } from '../dev/checks.js';
import { scanWorld, compare } from '../dev/scan.js';

const load = (root, f) => import(pathToFileURL(resolve(root, 'src', f)).href);
export const scan = async (root = '.', only = null) => scanWorld({ world: await load(root, 'world.js'), skin: await load(root, 'skin.js') }, only);
const table = issues => { const sum = {}; for (const i of issues) { sum[i.type] ??= { 嚴重: 0, 疑似: 0, 輕微: 0 }; sum[i.type][LEVELS[i.level]]++; } return sum; };

if (process.argv[1]?.endsWith('validate.mjs')) {
  const [, , a = '.', b, c, d] = process.argv;
  if (a === '--compare') {
    const [before, after] = [b, c].map(f => JSON.parse(readFileSync(f))), list = compare(before.issues, after.issues), cell = v => `"${String(v).replace(/"/g, '""')}"`;
    const row = i => [i.id, i.area, i.parts.map(p => p.name).join('／'), i.parts.map(p => p.id).join('／'), i.parts.map(p => p.src).join('／'), ...i.at, i.type, LEVELS[i.level], i.why, i.fix, i.status];
    writeFileSync(join(d, 'issues.csv'), '\ufeff' + [['編號', '校園區域', '物件名稱', '物件ID', '程式檔案', 'x（東）', 'y（高）', 'z（南）', '異常類型', '嚴重程度', '判定依據', '建議修復', '修復狀態'], ...list.map(row)].map(r => r.map(cell).join()).join('\r\n') + '\r\n');
    const sum = { before: table(before.issues), after: table(after.issues), status: {} }; for (const i of list) { sum.status[i.type] ??= { 已修復: 0, 仍存在: 0, 新出現: 0 }; sum.status[i.type][i.status]++; }
    writeFileSync(join(d, 'compare.json'), JSON.stringify({ ...sum, stats: { before: before.stats, after: after.stats }, list: list.map(({ id, type, level, area, at, why, status, parts }) => ({ id, type, level, area, at, why, status, src: parts.map(p => p.src.split(' ← ')[0]).join('、'), name: parts.map(p => p.name).join('、') })) })); console.table(sum.status);
  } else {
    const { issues, stats, parts } = await scan(a, process.env.ONLY?.split(',').filter(Boolean) ?? null);
    console.log(`${parts.length} 個構件，檢查 ${((stats.ms + (stats.碰撞?.ms ?? 0)) / 1000).toFixed(1)} 秒`); console.table(table(issues)); if (b) writeFileSync(b, JSON.stringify({ parts: parts.length, stats, issues }));
    process.exitCode = issues.some(i => i.level === 'error') ? 1 : 0;
  }
}
