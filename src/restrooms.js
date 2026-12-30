// 教室大樓兩端的廁所：每一處都分成男廁、女廁兩間，中間是實牆，各走各的門。
// 前棟東側（1–3 樓）照學校公開的「112.09.08 東側老舊廁所整修後照片」；
// 前棟西側（2026 年整修，還沒有完工照片）、後棟西側（一樓是幼兒園）的內部是示意，待教師確認。見 docs/RESTROOM_AUDIT.md。
//
// 座標：a = 世界的 x；e = 從走廊側的牆面往室內；u = 從男女廁中間的隔牆往外側；v = 從設備靠著的那面牆往外。
export const RESTROOMS = {
  east: { where: '前棟東側', grade: 'B', mid: 60, t: 0.06, men: 1, look: 'stone', back: 'outer', gate: [0.29, 1.14], gateMen: [0.29, 1.1], open: true },
  west: { where: '前棟西側', grade: 'D', mid: -61, t: 0.05, men: -1, look: 'plain', back: 'mid', gate: [0.35, 1.15] },
  kinder: { where: '後棟西側', grade: 'D', mid: -60.75, t: 0.05, men: -1, look: 'kid', back: 'outer', gate: [0, 0.75], gateMen: [0, 0.8] },
  rear: { where: '後棟西側', grade: 'D', mid: -60.5, t: 0.05, men: -1, look: 'plain', back: 'outer', gate: [0.4, 1.2] },
};

const LOOKS = {
  stone: { wall: 'stoneTile', floor: 'vinylTile', panel: () => 'laminate', door: 'stall', trough: 'ageStone', tap: 'dark' },
  plain: { wall: 'whiteTile', floor: 'terrTile', panel: men => men ? 'mintTop' : 'pinkTop', door: 'plain', trough: 'washed', tap: 'stainless' },
  kid: { wall: 'whiteTile', floor: 'terrTile', panel: men => men ? 'mintTop' : 'pinkTop', door: 'plain', trough: 'washed', tap: 'stainless', kid: true },
};

// x0、x1：隔間淨寬的兩端；zi：走廊側牆的室內面；s：往室內是 z 的正或負；len：室內深度；level：樓層 0 起算
export function buildRestroom({ site, level, x0, x1, a0, a1, y, zi, s, len, box, rod, beam, polys, arcPoints, solidPoly, door, signs, rooms }) {
  const S = RESTROOMS[site], K = LOOKS[S.look], H = 2.82, Z = e => zi + s * e, face = s < 0 ? 0 : Math.PI, stone = S.look === 'stone';
  const R = (c, p, q, h0, h1, e0, e1, solid = true) => box(c, p, q, y + h0, y + h1, Math.min(Z(e0), Z(e1)), Math.max(Z(e0), Z(e1)), solid);
  const say = (more, a, h, e) => signs.push({ x: a, y: y + h, z: Z(e), ry: face, ...more });

  const halves = [S.men, -S.men].map((dir, i) => {
    const men = i === 0, p = S.mid + dir * S.t, w = dir > 0 ? x1 - p : p - x0, gate = men && S.gateMen || S.gate;
    const A = u => p + dir * u, span = (u0, u1) => dir > 0 ? [A(u0), A(u1)] : [A(u1), A(u0)];
    return { men, dir, p, w, gate, A, span, b: (c, u0, u1, ...r) => R(c, ...span(u0, u1), ...r) };
  });

  // ---- 走廊側的牆：男、女各一個門口，中間是實牆 ----
  const TOP = 3.3, head = stone ? 2.65 : 2.3, skin = stone ? 'white' : 'pinkTile';
  const cuts = halves.map(h => h.span(...h.gate)).sort((m, n) => m[0] - n[0]);
  const solidParts = [[a0, cuts[0][0]], ...(cuts[1][0] - cuts[0][1] > 2 * S.t + 0.01 && !stone ? [[cuts[0][1], cuts[1][0]]] : []), [cuts[1][1], a1]];
  for (const [p, q] of solidParts) { R(skin, p, q, 0, TOP, -0.2, 0); R(K.wall, p, q, 0.1, H, 0, 0.012, false); }
  R(skin, cuts[0][0], cuts[1][1], head, TOP, -0.2, 0);
  if (!stone) for (const [p, q] of cuts) for (const [m, n, h0, h1] of [[p, p + 0.04, 0, head], [q - 0.04, q, 0, head], [p + 0.04, q - 0.04, head - 0.05, head]]) R('shutter', m, n, h0, h1, -0.22, 0.02, false);

  // ---- 男女廁之間的隔牆 ----
  const M0 = S.mid - S.t, M1 = S.mid + S.t, U0 = 0.5, U1 = 3.38; // 東側：小便斗那一段的上半是霧灰藍玻璃
  if (stone) {
    R('ageStone', M0, M1, 0, head, -0.2, 0);
    R(K.wall, M0, M1, 0, 2.15, 0, U0); R(K.wall, M0, M1, 0, 1.35, U0, U1); R('blueGlass', M0 + 0.03, M1 - 0.03, 1.35, 2.11, U0, U1); R('greyWood', M0, M1, 2.11, 2.15, U0, U1, false); R(K.wall, M0, M1, 0, 2.15, U1, len);
    R('greyWood', M0 - 0.02, M1 + 0.02, 1.35, 1.38, U0, U1, false); R('greyWood', M0 - 0.02, M1 + 0.02, 2.15, 2.18, 0, len, false);
  } else R(K.wall, M0, M1, 0, H, cuts[1][0] - cuts[0][1] > 2 * S.t + 0.01 ? 0 : -0.2, len);

  for (const h of halves) {
    const { men, w, b, A, span, dir } = h, panel = K.panel(men), kid = K.kid, name = men ? '男廁' : '女廁';
    const V = S.back === 'outer' ? (v0, v1) => [w - v1, w - v0] : (v0, v1) => [v0, v1], V1 = v => S.back === 'outer' ? w - v : v;
    const O = S.back === 'outer' ? (v0, v1) => [v0, v1] : (v0, v1) => [w - v1, w - v0]; // 對面那面牆
    const into = S.back === 'outer' ? dir : -dir; // 走進隔間時的 x 方向
    const [r0, r1] = span(0, w), ga = A((h.gate[0] + h.gate[1]) / 2);
    rooms.push({ name, wc: true, where: S.where, grade: S.grade, label: `${name}（${S.where}${S.grade === 'D' ? '，配置示意' : ''}）`, x0: r0, x1: r1, y, z0: Math.min(Z(0), Z(len)), z1: Math.max(Z(0), Z(len)), door: [ga, Z(-1.7)], dir: face });

    // 地板、天花板、嵌燈、牆面磁磚
    b(K.floor, 0, w, 0, 0.012, -0.2, len, false); b('ceilPanel', 0, w, H, H + 0.03, 0, len, false);
    for (let e = 0.8; e < len; e += stone ? 1.3 : 2.2) b('lamp', ...(stone ? [w / 2 - 0.06, w / 2 + 0.06] : [w / 2 - 0.09, w / 2 + 0.09]), H - 0.012, H, e - (stone ? 0.06 : 0.55), e + (stone ? 0.06 : 0.55), false);
    b(K.wall, w - 0.012, w, 0.1, H, 0.012, len, false); b('stepGrey', w - 0.02, w, 0.012, 0.1, 0.012, len, false); b(K.wall, 0, w, 0.012, 0.86, len - 0.012, len, false);
    if (!stone) { for (const [m, n] of [[0, 0.016], [w - 0.016, w]]) b(panel, m, n, 1.32, 1.46, 0.02, len, false); b('frosted', 0.02, w - 0.02, 0.92, 1.95, len - 0.03, len - 0.02, false); } // 窗戶下半貼霧面，外面看不進來

    // ---- 設備 ----
    const D = stone ? men ? 0.96 : 1.04 : kid ? 0.88 : 1, tall = kid ? 1.3 : 2, k = kid ? 0.78 : 1;
    const bowl = (v, e, solid = true) => { // 坐式馬桶，背靠 v = 0 的牆
      b('white', ...V(v, v + 0.18 * k), 0.012, 0.78 * k, e - 0.19 * k, e + 0.19 * k, solid); b('white', ...V(v + 0.18 * k, v + 0.66 * k), 0.012, 0.39 * k, e - 0.17 * k, e + 0.17 * k, solid);
      b('steelCream', ...V(v + 0.18 * k, v + 0.68 * k), 0.39 * k, 0.42 * k, e - 0.18 * k, e + 0.18 * k, false); b('frostGrey', ...V(v + 0.28 * k, v + 0.58 * k), 0.42 * k, 0.423 * k, e - 0.09 * k, e + 0.09 * k, false);
    };
    const squat = e => { // 蹲式馬桶
      b('white', ...V(0.24, 0.8), 0.012, 0.04, e - 0.14, e + 0.14, false); b('dark', ...V(0.36, 0.74), 0.04, 0.043, e - 0.06, e + 0.06, false); b('white', ...V(0.24, 0.32), 0.04, 0.18, e - 0.14, e + 0.14, false);
      b('steel', ...V(0.012, 0.05), 0.3, 0.95, e - 0.02, e + 0.02, false); b('steel', ...V(0.012, 0.08), 0.62, 0.68, e - 0.1, e + 0.1, false);
    };
    // 一格隔間：門往裡開；first：這一格前面沒有別的隔板
    const stall = (e0, e1, seat, first, open = false) => {
      const c = (e0 + e1) / 2, g = kid ? 0.56 : 0.62, m = e0 + 0.08, n = m + g;
      if (first) b(panel, ...V(0.012, D), 0.1, tall, e0 - 0.0125, e0 + 0.0125); b(panel, ...V(0.012, D), 0.1, tall, e1 - 0.0125, e1 + 0.0125);
      for (const [q, r] of [[e0 + 0.0125, m], [n, e1 - 0.0125]]) b(panel, ...V(D - 0.025, D), 0.1, tall, q, r);
      b('steel', ...V(D - 0.03, D + 0.005), tall, tall + 0.03, e0, e1, false); for (const q of [m - 0.02, n + 0.02]) b('steel', ...V(D - 0.03, D + 0.002), 0.012, 0.1, q - 0.015, q + 0.015, false);
      seat ? bowl(0.012, c) : squat(c);
      b('white', ...V(0.012, 0.18), 1.1 * k, 1.13 * k, e1 - 0.36, e1 - 0.03, false); b('dark', ...V(0.5, 0.6), 0.72 * k, 0.86 * k, e1 - 0.12, e1 - 0.0125, false); // 置物板、紙架
      door({ x: A(V1(D - 0.0125)), z: Z(m + 0.005), y: y + 0.08, w: g - 0.01, h: tall - 0.1, dir: [0, s], into: [into, 0], swing: 1.45, style: K.door, open });
    };
    const urinal = (Q, e, rail) => { // 掛牆小便斗；Q：靠哪一面牆
      const lo = (stone ? 0.14 : 0.42) * k; b('white', ...Q(0.012, 0.3 * k), lo, 1.02 * k, e - 0.17 * k, e + 0.17 * k); b('white', ...Q(0.3 * k, 0.37 * k), lo, 0.55 * k, e - 0.17 * k, e + 0.17 * k, false); b('frostGrey', ...Q(0.3 * k, 0.303 * k), 0.56 * k, 0.97 * k, e - 0.12 * k, e + 0.12 * k, false);
      b('shutter', ...Q(0.012, 0.11), 1.1 * k, 1.22 * k, e - 0.12 * k, e + 0.12 * k, false); b('dark', ...Q(0.11, 0.113), 1.14 * k, 1.18 * k, e + 0.01, e + 0.08 * k, false);
      if (rail) for (const q of [-0.29, 0.29]) { const p = v => A(Q(v, v)[0]); rod('stainless', [p(0.012), y + 1.2, Z(e + q)], [p(0.55), y + 1.2, Z(e + q)], 0.017); rod('stainless', [p(0.55), y + 1.2, Z(e + q)], [p(0.55), y + 0.7, Z(e + q)], 0.017); rod('stainless', [p(0.55), y + 0.7, Z(e + q)], [p(0.012), y + 0.7, Z(e + q)], 0.017); }
    };
    const shield = (Q, e) => b(panel, ...Q(0.012, 0.4), 0.45 * k, 1.3 * k, e - 0.0125, e + 0.0125);
    const trough = (Q, e0, e1, h, n, deep = 0.42) => { // 長條水槽、水龍頭、鏡子
      const c = K.trough, p = v => A(Q(v, v)[0]);
      b(c, ...Q(0.012, deep), h - 0.3, h - 0.2, e0, e1); b(c, ...Q(deep - 0.07, deep), h - 0.2, h, e0, e1); for (const q of [e0, e1 - 0.07]) b(c, ...Q(0.012, deep - 0.07), h - 0.2, h, q, q + 0.07);
      b(K.wall, ...Q(0.012, deep - 0.12), 0.012, h - 0.3, e0 + 0.05, e1 - 0.05); b(c, ...Q(0.012, 0.1), h + 0.28, h + 0.32, e0, e1, false);
      b('steel', ...Q(0.012, 0.022), h + 0.34, h + 0.9, e0, e1, false); b('frosted', ...Q(0.022, 0.027), h + 0.36, h + 0.88, e0 + 0.02, e1 - 0.02, false);
      for (let i = 0; i < n; i++) { const z = Z(e0 + (e1 - e0) * (i + 0.5) / n); rod(K.tap, [p(0.012), y + h + 0.17, z], [p(0.17), y + h + 0.17, z], 0.015); rod(K.tap, [p(0.16), y + h + 0.17, z], [p(0.16), y + h + 0.09, z], 0.013); }
    };
    // 無障礙廁間：佔滿最裡面，橫拉門
    const access = (e0, wood) => {
      const T = 0.08, top = stone ? 2.15 : H, g0 = w - 0.92, g1 = w - 0.04, c = wood ? 'greyWood' : K.wall; // 門口在走道那一側（v 大的一端）
      b(c, ...V(0.012, g0), 0, top, e0, e0 + T); b(c, ...V(g1, w - (S.back === 'outer' ? 0 : 0.012)), 0, top, e0, e0 + T); b(c, ...V(g0, g1), 2.06, top, e0, e0 + T); b('greyWood', ...V(g0 - 0.04, g1), 2.0, 2.06, e0 - 0.02, e0 + T, false);
      const x = A(V1(g1 - 0.01)), d = into; // 鉸鏈端在牆邊，往設備那一側拉開
      door({ x, z: Z(e0 + T + 0.03), y: y + 0.01, w: g1 - g0 - 0.01, h: 2.02, dir: [d, 0], slide: g1 - g0 - 0.06, style: 'woodSlide' });
      say({ access: true, w: 0.3, h: 0.3, bg: '#2f6f9f' }, A(V1(g0 / 2)), 1.62, e0 - 0.012);
      bowl(0.2, len - 0.42);
      b(K.wall, ...V(0.012, 0.2), 0.012, 0.95, len - 0.85, len - 0.012); // 管道間平台
      const p = v => A(V1(v)), rail = (...q) => q.slice(1).forEach((r, i) => rod('stainless', [p(q[i][0]), y + q[i][1], Z(q[i][2])], [p(r[0]), y + r[1], Z(r[2])], 0.018));
      rail([0.2, 0.7, len - 0.06], [0.85, 0.7, len - 0.06], [0.85, 1.3, len - 0.06]); rail([0.2, 0.85, len - 0.78], [0.85, 0.85, len - 0.78], [0.85, 0.7, len - 0.78], [0.2, 0.7, len - 0.78]);
      const q = e0 + 0.62; b('white', ...V(0.012, 0.42), 0.7, 0.84, q - 0.25, q + 0.25); b('frostGrey', ...V(0.1, 0.36), 0.84, 0.843, q - 0.18, q + 0.18, false); rod('stainless', [p(0.06), y + 0.84, Z(q)], [p(0.06), y + 1, Z(q)], 0.014); rod('stainless', [p(0.06), y + 0.99, Z(q)], [p(0.2), y + 0.96, Z(q)], 0.012);
      rail([0.012, 0.82, q - 0.3], [0.46, 0.82, q - 0.3], [0.46, 0.82, q + 0.3], [0.012, 0.82, q + 0.3]); b('frosted', ...V(0.012, 0.02), 1.1, 1.95, q - 0.25, q + 0.25, false);
      b('orange', ...V(0.012, 0.03), 1.05, 1.12, len - 0.85, len - 0.78, false); // 求助鈴
    };
    const closet = e0 => { // 最裡面的工具間（關著的門）
      b(K.wall, ...V(0.012, w - 0.012), 0, H, e0, e0 + 0.08); const [m, n] = V(w - 0.88, w - 0.1); b('shutter', m, n, 0, 2.08, e0 - 0.02, e0, false); b('white', m + 0.05, n - 0.05, 0.02, 2.03, e0 - 0.028, e0 - 0.02, false); b('dark', n - 0.14, n - 0.1, 0.95, 1.08, e0 - 0.05, e0 - 0.028, false);
    };
    const row = (e0, n, step, seats) => { for (let i = 0; i < n; i++) stall(e0 + i * step, e0 + (i + 1) * step, seats.includes(i), i === 0, i === 1); return e0 + n * step; };

    if (site === 'east') {
      if (men) {
        b('stepDark', 0, 0.62, 0.012, 0.018, U0, U1, false); for (let i = 0; i < 4; i++) { urinal(O, U0 + 0.36 + i * 0.72); if (i) shield(O, U0 + i * 0.72); }
        b('vinylWood', ...V(0.012, 0.6), 0.1, 2.1, 3.5, 4.0); for (const [q, r] of [[0.25, 0.85], [1.3, 1.95]]) b('louvre', ...V(0.6, 0.612), q, r, 3.56, 3.94, false); // 百葉木門的工具間
        const e = row(4.02, 3, 0.86, [2]);
        for (let i = 0; i < 6; i++) b('vinylWood', ...V(0.05 + i * 0.13, 0.09 + i * 0.13), 0.05, 2.1, e + 0.06, e + 0.1); b('vinylWood', ...V(0.012, 0.74), 2.1, 2.16, e + 0.05, e + 0.11, false); // 木格柵
        urinal(V, e + 0.5, true);
      } else { trough(O, 0.55, 1.75, 0.74, 4); row(2.42, 6, 0.86, [1, 4]); }
      access(7.62, false);
    } else if (site === 'west') {
      trough(V, 0.3, 1.7, 0.78, 3);
      if (men) { const e = row(1.9, 3, 0.9, [2]); for (let i = 0; i < 3; i++) { urinal(V, e + 0.5 + i * 0.75); shield(V, e + 0.12 + i * 0.75); } shield(V, e + 0.12 + 3 * 0.75); }
      else row(1.9, 6, 0.9, [0, 5]);
      level === 0 ? access(7.55) : closet(8.1);
    } else if (site === 'kinder') { // 幼兒園：低水槽、矮隔間、小尺寸便器
      trough(V, 0.3, 1.6, 0.55, 3, 0.38);
      if (men) { for (let i = 0; i < 3; i++) { urinal(V, 2.1 + i * 0.6); if (i) shield(V, 1.8 + i * 0.6); } row(4.0, 4, 0.86, [0, 1, 2, 3]); } else row(2.0, 6, 0.9, [0, 1, 2, 3, 4, 5]);
    } else { // 後棟二樓
      trough(O, 0.3, 1.7, 0.78, 3);
      if (men) { for (let i = 0; i < 3; i++) { urinal(V, 0.55 + i * 0.75); if (i) shield(V, 0.17 + i * 0.75); } row(2.6, 4, 0.9, [3]); } else row(2.42, 5, 0.9, [4]);
    }
    if (stone) { // 入口牆上的木紋板與波浪標示、門口的地墊與排水溝蓋
      const [m, n] = men ? [a1 - 0.86, a1 - 0.41] : [a0 + 0.21, a0 + 0.74]; signs.push({ mural: men ? 'wcMan' : 'wcWoman', x: (m + n) / 2, y: y + 1.6, z: Z(-0.215), ry: face, w: n - m, h: 3.1 }); R('white', m - 0.03, n + 0.03, 0.03, 3.17, -0.21, -0.2, false);
      b('steel', h.gate[0] + 0.03, h.gate[1], 0.012, 0.016, -0.3, -0.21, false); b('pebbleDark', h.gate[0] + 0.1, h.gate[1], 0.012, 0.022, -1.0, -0.36, false);
    } else {
      say({ text: name, w: 0.72, h: 0.3, bg: men ? '#2b5f9e' : '#b8456b', fg: '#ffffff' }, ga, head + 0.3, -0.24);
      const e = dir * 0.55; // 突出牆面的牌子，走廊上遠遠就看得到
      R('steel', ga + e - 0.012, ga + e + 0.012, head + 0.1, head + 0.46, -0.58, -0.2, false); for (const q of [-1, 1]) signs.push({ text: name, x: ga + e + q * 0.016, y: y + head + 0.28, z: Z(-0.4), ry: q * Math.PI / 2, w: 0.32, h: 0.32, bg: men ? '#2b5f9e' : '#b8456b', fg: '#ffffff', vertical: true });
    }
  }

  if (stone) { // 隔牆前端：繞過牆頭的抿石子水槽、兩面鏡子、TOILET 吊牌
    const c = 'ageStone', r = 0.355, x = S.mid, z = Z(-0.2), rim = arcPoints(x, z, r, -Math.PI / 2, Math.PI / 2, 10);
    for (let i = 0; i < 8; i++) { const q = -Math.PI / 2 + (i + 0.5) * Math.PI / 8; beam(c, [x + r * Math.sin(q), y + 0.6, z + r * Math.cos(q)], [r * Math.PI / 8 + 0.025, 0.4, 0.07], [0, q, 0]); }
    polys.push({ color: c, points: rim, y0: y + 0.4, y1: y + 0.52 }); rod(c, [x, y, z + 0.08], [x, y + 0.4, z + 0.08], 0.16, 0.26); solidPoly(rim, y + 0.8, y);
    for (const h of halves) {
      h.b(c, 0, 0.26, 0.4, 0.52, -0.2, 0.36, false); h.b(c, 0.26, 0.33, 0.4, 0.8, -0.2, 0.36); h.b(c, 0, 0.26, 0.4, 0.8, 0.36, 0.43); h.b(c, 0, 0.22, 0, 0.4, -0.2, 0.36);
      h.b(c, 0, 0.014, 0.8, 2.15, 0, 0.42, false); h.b('frosted', 0.014, 0.02, 1.12, 1.62, -0.17, 0.4, false);
      for (const e of [-0.1, 0.18]) { rod('dark', [h.A(0), y + 0.98, Z(e)], [h.A(0.16), y + 0.98, Z(e)], 0.015); rod('dark', [h.A(0.15), y + 0.98, Z(e)], [h.A(0.15), y + 0.9, Z(e)], 0.013); }
    }
    R('steel', M0 - 0.012, M1 + 0.012, 0.8, 3.28, -0.212, -0.2, false);
    R('steelCream', S.mid - 0.02, S.mid + 0.02, 2.12, 2.96, -0.66, -0.212, false); for (const q of [-1, 1]) signs.push({ mural: 'wcToilet', x: S.mid + q * 0.024, y: y + 2.54, z: Z(-0.436), ry: q * Math.PI / 2, w: 0.44, h: 0.82 });
    if (level === 0) R('track', a0 + 0.05, a1 - 0.4, 0.012, 0.016, -3, -1.06, false); // 一樓走廊的紅色地坪
  }
}
