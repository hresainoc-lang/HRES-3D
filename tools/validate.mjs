// 場景驗證（命令列）。node tools/validate.mjs [專案資料夾] [輸出.json]
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { writeFileSync } from 'node:fs';
import { traced, partsOf } from '../dev/parts.js';
import { validate, LEVELS } from '../dev/checks.js';

export async function scan(root = '.', only = null) {
  const at = f => import(pathToFileURL(resolve(root, 'src', f)).href), { buildWorld, placeAt } = await at('world.js'), { separate, seatSigns } = await at('skin.js');
  const tr = traced(buildWorld), skin = separate(tr.world.boxes); seatSigns(tr.world.signs, skin);
  const parts = partsOf(tr, { skin }); return { parts, world: tr.world, ...validate({ world: tr.world, parts, trees: tr.world.trees, only, place: (x, y, z) => placeAt(x, y, z, tr.world.rooms) }) };
}
if (process.argv[1]?.endsWith('validate.mjs')) {
  const [, , root = '.', out] = process.argv, { issues, stats, parts } = await scan(root), sum = {};
  for (const i of issues) { sum[i.type] ??= { 嚴重: 0, 疑似: 0, 輕微: 0 }; sum[i.type][LEVELS[i.level]]++; }
  console.log(`${parts.length} 個構件，檢查 ${(stats.ms / 1000).toFixed(1)} 秒`); console.table(sum); if (out) writeFileSync(out, JSON.stringify({ parts: parts.length, stats, issues }));
  process.exitCode = issues.some(i => i.level === 'error') ? 1 : 0;
}
