// 四級畫質與自動選擇。純計算，方便測試。只影響「怎麼畫」，不影響校園配置、碰撞與任何功能。
// dpr：每個畫面點最多算幾倍像素；shadow：陰影圖邊長；msaa：邊緣平滑取樣；ao：牆角暗影取樣數（0 = 關）；
// grass：立體草的密度；reach：細小零件與簡化模型的距離倍率
export const LEVELS = [
  { id: 'smooth', name: '流暢', fine: false, dpr: 1, shadow: 2048, msaa: 0, ao: 0, grass: 0.3, reach: 0.75 },
  { id: 'standard', name: '標準', fine: true, dpr: 1.25, shadow: 4096, msaa: 2, ao: 8, grass: 0.6, reach: 0.9 },
  { id: 'high', name: '高畫質', fine: true, dpr: 1.5, shadow: 4096, msaa: 4, ao: 12, grass: 1, reach: 1 },
  { id: 'ultra', name: '極致展示', fine: true, dpr: 2, shadow: 6144, msaa: 4, ao: 24, grass: 1.8, reach: 1.7 },
];
export const TOP = 2; // 自動模式最高只用到「高畫質」；「極致展示」要自己選
export const indexOf = id => LEVELS.findIndex(l => l.id === id);

// 網址的 ?q=：保留原本的 high、low；auto 或沒寫就是自動
export function fromQuery(q) { return q === 'low' ? 'smooth' : indexOf(q) >= 0 ? q : null; }

// 第一次開啟時先猜一級，之後依實際速度修正
export function guess({ gpu = '', touch = false, cores = 4 }) {
  if (/swiftshader|llvmpipe|software|basic render/i.test(gpu)) return 0;
  if (/rtx|radeon rx|geforce gtx 1[06]|apple m\d|arc.*a[57]/i.test(gpu)) return 2;
  if (touch) return cores >= 6 ? 1 : 0;
  return /intel.*(hd|uhd) graphics|mali|adreno|powervr/i.test(gpu) ? 1 : cores >= 8 ? 2 : 1;
}

// 自動：每秒呼叫一次。先換畫質等級，降到「流暢」還不夠快才交給 pace.js 降解析度。
// 降級沒有變快（例如螢幕本來就鎖 30 格）就還原並停手；曾經跑不動的等級不再嘗試，才不會來回切換。
export const createAuto = level => ({ level, slow: 0, calm: 0, before: 0, from: level, wasted: 0, tooHard: LEVELS.length, done: false, skip: 0 });
export function autoStep(a, fps) { // 回傳新的等級，沒有變動回傳 null
  if (a.done) return null;
  if (a.skip > 0) { a.skip--; return null; } // 剛切換的那兩秒在編譯、重畫陰影，不算數
  if (a.before) {
    const gain = fps / a.before; a.before = 0;
    if (gain < 1.06) { if (++a.wasted > 1 || a.level === 0) { a.done = true; const back = a.from; if (back === a.level) return null; a.level = back; return back; } } else { a.wasted = 0; a.from = a.level; }
  }
  if (fps < 40) {
    a.calm = 0;
    if (++a.slow < 3 || a.level === 0) return null;
    a.slow = 0; a.before = fps; if (!a.wasted) a.from = a.level; a.tooHard = Math.min(a.tooHard, a.level); a.level--; a.skip = 2; return a.level;
  }
  a.slow = 0;
  if (fps > 57 && a.level < TOP && a.level + 1 < a.tooHard) { if (++a.calm >= 12) { a.calm = 0; a.level++; a.skip = 2; return a.level; } } else a.calm = 0;
  return null;
}
