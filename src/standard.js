// 全校共用的尺寸基準（單位都是公尺；x 往東、z 往南、y 往上；原點是正門中線的地面）。
// 各模組一律從這裡取值，不要自己再寫一份。說明見 docs/BUILDING_RULES.md。
export const FLOOR0 = 0.9;   // 一樓地板高（正門有一段紅磚階梯）
export const FLOOR_H = 3.6;  // 樓層高
export const SLAB = 0.3;     // 樓板厚
export const RAIL = 1.1;     // 欄杆、走廊矮牆高
export const ROAD_Y = 0.03;  // 柏油路面

export const LAYER = 0.02;   // 地面貼層：第 n 層的頂面在 0.02 × n。上下兩層一定差 2 公分的倍數，遠看也不會搶著顯示
export const layerY = n => LAYER * n;
export const APART = 0.0045; // 同方向又重疊的兩個面，至少要差這麼多（驗證工具的門檻）

export const GROUND = {
  BASE: 0.06,  // 底部在這個高度以下才算放在地面上
  LIP: 0.065,  // 高於這個厚度，腳就要踩在上面（低於它的標線、地磚看不出陷入）
  STEP: 0.35,  // 人能直接跨上的高度
  FOOT: 0.28,  // 窄於這個寬度的收邊、標線不算站立面
};
export const BODY = { RADIUS: 0.28, HEIGHT: 1.65 }; // 玩家的身體
