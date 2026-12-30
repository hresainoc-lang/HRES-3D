// 每一片「有一端沒接到任何東西」的直立構件，都要有存在的理由。模型沒有重疊，不代表它應該在那裡。
// 新增或改動牆體後，如果驗證回報「無依據牆體」：先確認真實校園有沒有這道牆，再決定移除或登記。
import { size } from './parts.js';

export function looseWalls(parts, grid) {
  const out = [];
  for (const p of parts) {
    if (p.kind !== 'box' || !p.color || /glass|net|chain|window|screen/i.test(p.color)) continue; const s = size(p);
    if (s[1] < 1.6 || Math.min(s[0], s[2]) > 0.62 || p.min[1] > 14) continue; const k = s[0] >= s[2] ? 0 : 2, o = 2 - k; if (s[k] < 0.45) continue;
    const ends = [0, 1].filter(e => { // 端頭 12 公分內，有沒有另一個同樣高的構件
      const at = e ? p.max[k] : p.min[k], a = [0, p.min[1] + 0.5, 0], b = [0, p.max[1] - 0.3, 0]; a[k] = at - (e ? 0.02 : 0.12); b[k] = at + (e ? 0.12 : 0.02); a[o] = p.min[o] - 0.03; b[o] = p.max[o] + 0.03;
      for (const q of grid.near(a, b)) if (q !== p && q.color && q.kind !== 'sign' && q.kind !== 'block' && q.max[1] - q.min[1] > 1.2 && q.max[1] > p.min[1] + 1.4 && q.min[1] < p.min[1] + 0.9 && [0, 1, 2].every(i => q.max[i] >= a[i] && q.min[i] <= b[i])) return false; return true;
    }).length;
    if (ends) out.push({ p, ends, length: s[k] });
  }
  return out;
}

// [程式檔, 顏色, x0, x1, z0, z1, 樓面高（省略 = 不限）, 用途]；範圍是構件中心要落在哪裡
const LIST = [
  ['basement.js', 'wall', -13, 14, 16.5, 30, -2.7, '地下室大廳的方柱，撐住一樓樓板（位置是推測）'],
  ['basement.js', 'wall', -10.5, 11, 37, 40.5, -2.7, '地下室環形階梯兩端的擋土牆'],
  ['basement.js', 'slab', -17, -16, 32, 37, -2.7, '西側樓梯通地下室那一段的外牆'],
  ['courtyard.js', 'whiteTile', -52, -30, 6, 19, 0, '中庭兩側的外牆立柱'],
  ['courtyard.js', 'whiteTile', -63.2, -62.8, -7, 4, 0, '前棟西端的外牆磁磚'],
  ['courtyard.js', 'whiteTile', -63, -57, 6, 19, 0, '西側連廊的矮牆，端頭接台階開口'],
  ['courtyard.js', 'postGrey', -59, -57, 9, 16, null, '月洞圓環旁撐住連廊的柱子'],
  ['eastend.js', 'white', 61, 63, 3, 4.5, null, '前棟東端走廊轉角的柱子'],
  ['kinder.js', 'white', -51, -49, 21, 22.5, 0.9, '幼兒教室凸出的柱子'],
  ['library.js', 'pinkTile', 13, 14, 29, 30.5, 8.1, '圖書館門旁的柱子'],
  ['library.js', 'white', 6, 7, 33, 34, 8.1, '圖書館中央的柱子'],
  ['lift.js', 'granite', 13, 15, 32.5, 33, null, '電梯門廳的牆'],
  ['outdoor.js', 'orangeBrick', -20, -5, 72, 77, 1, '司令台兩側的紅磚牆'],
  ['outdoor.js', 'white', -18, -7, 73, 77.5, 2.1, '司令台兩側的內牆'],
  ['outdoor.js', 'cream', -18, -7, 74, 76, 1, '司令台側牆上的門片'],
  ['outdoor.js', 'granite', -18, -7, 72.5, 74, 1, '司令台背牆'],
  ['presumed.js', 'wood', -9, -7.5, 7, 13, 4.5, '校長室靠牆的書櫃（推測）'],
  ['rooms.js', 'pinkTile', 13, 14, 24, 25.5, 4.5, '二樓東走廊的柱子'],
  ['rooms.js', 'pinkTile', -5, 6, 29.5, 30.5, 4.5, '二樓室內走廊的柱子'],
  ['rooms.js', 'pinkTile', -50, -19.5, 29, 30, 4.5, '後棟二樓教室之間的柱子'],
  ['rooms.js', 'white', -3, 8, 32.3, 33, 4.5, '資科程創教室與走廊的隔牆，端頭是門'],
  ['rooms.js', 'steelCream', 7.5, 8.6, 38, 39.5, 4.5, '資科程創教室櫃子的側板'],
  ['rooms.js', 'steelCream', 7.5, 8.2, -6.2, -4, 0.9, '健康中心靠牆的櫃子（推測）'],
  ['rooms.js', 'whiteTile', -63, -19, 31.5, 32.2, 0, '後棟南側走廊的矮牆'],
  ['restrooms.js', 'white', 61, 61.7, 3.4, 3.6, null, '東側男廁入口旁掛標示的牆（112.09.08 整修後照片）'],
  ['restrooms.js', 'whiteTile', -62.8, -59.1, -4.4, -4.2, 0.9, '前棟西側無障礙廁間的牆，端頭是橫拉門（配置示意）'],
  ['restrooms.js', 'whiteTile', -60.9, -60.6, 21, 29.5, 0.9, '幼兒園男女廁之間的隔牆，端頭在兩個門口中間（配置示意）'],
  ['toilets.js', 'mural', -8, -4.5, 7.9, 8.2, 0.9, '男廁小便斗之間的隔板（推測）'],
  ['world.js', 'white', -73, -56, -38, 135, 0, '校門與後門的門柱'],
  ['world.js', 'white', -14, -11, -34.2, -33.8, 1.8, '校門口的校名塔'],
  ['world.js', 'orange', -14.5, -13.5, -34, -33, 1.6, '校門口的校名塔'],
  ['world.js', 'stoneGrey', -14, -8, -34.5, -33.5, 0, '校名塔下的石牆'],
  ['world.js', 'whiteTile', 16, 62.1, 6.4, 6.6, 0, '前棟走廊外側的矮牆，端頭是台階開口'],
  ['world.js', 'whiteTile', -15.6, -15.4, 6, 19, 0, '中棟西走廊外側的矮牆，端頭是出入口'],
  ['world.js', 'wall', -12.8, -12.4, 32, 37, null, '西側樓梯與教室之間的隔牆'],
  ['world.js', 'pinkTile', -13, 13.5, 6, 7, null, '川堂樓梯口兩側的門柱'],
  ['world.js', 'whiteTile', -16.7, -16.4, 31, 37, null, '西側樓梯間的外牆，北端接走廊開口'],
  ['world.js', 'steelCream', -5, 6, 15, 30, 0.9, '處室沿中央通道的櫃牆'],
  ['world.js', 'wall', -5, 6, 13, 14.2, 0.9, '處室中央通道的柱子'],
  ['world.js', 'pinkTile', 13, 13.4, 28.5, 30, 4.5, '二樓東走廊門邊的牆'],
  ['world.js', 'whiteTile', -16, -15.4, 18, 18.6, null, '中棟與後棟交角的柱子'],
  ['world.js', 'washed', 22.5, 30, 18.5, 41.5, null, '羽球館的舞台、準備室、器材室與坡道牆'],
  ['world.js', 'steel', 39.9, 40.3, 83, 134, 0, '中央廚房的圍牆'],
];
export const basisOf = p => { const c = p.min.map((v, i) => (v + p.max[i]) / 2), file = p.src.split(':')[0]; return LIST.find(([f, color, x0, x1, z0, z1, y]) => f === file && color === p.color && c[0] >= x0 && c[0] <= x1 && c[2] >= z0 && c[2] <= z1 && (y === null || Math.abs(p.min[1] - y) < 0.35))?.[7] ?? null; };
