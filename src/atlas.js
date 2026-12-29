// 把許多小牌子的圖排進同一張大貼圖，一區牌子只要畫一次。排法是純計算，方便測試。
export const PAD = 6; // 牌子之間的留白，縮小後不會互相滲色

// sizes：[寬, 高]。由高到矮一排一排放；回傳每張的位置，放不下的換下一頁
export function pack(sizes, side = 2048) {
  const order = sizes.map((_, i) => i).sort((a, b) => sizes[b][1] - sizes[a][1] || sizes[b][0] - sizes[a][0]), at = [], pages = [];
  let page = -1, x = side, y = 0, row = 0;
  for (const i of order) {
    const w = sizes[i][0] + PAD * 2, h = sizes[i][1] + PAD * 2; if (w > side || h > side) throw new Error('牌子比貼圖還大');
    if (x + w > side) { x = 0; y += row; row = h; if (page < 0 || y + h > side) { page++; y = 0; pages.push({ w: 0, h: 0 }); } }
    at[i] = { page, x: x + PAD, y: y + PAD }; x += w; pages[page].w = Math.max(pages[page].w, x); pages[page].h = Math.max(pages[page].h, y + h);
  }
  return { at, pages };
}

// items：[{ key, canvas, quad }]，key 相同的共用同一塊圖；quad 是四個角 [左上, 右上, 左下, 右下] 與法線
export function build(THREE, items, look, transparent) {
  const once = new Map(); for (const it of items) if (!once.has(it.key)) once.set(it.key, it.canvas);
  const list = [...once.values()], where = new Map([...once.keys()].map((k, i) => [k, i])), { at, pages } = pack(list.map(c => [c.width, c.height]));
  return pages.map((page, n) => {
    const c = document.createElement('canvas'); c.width = page.w; c.height = page.h; const g = c.getContext('2d');
    list.forEach((img, i) => { if (at[i].page !== n) return; const { x, y } = at[i], w = img.width, h = img.height;
      if (!transparent) { g.drawImage(img, x - PAD, y - PAD, w + PAD * 2, h + PAD * 2); } g.drawImage(img, x, y); }); // 先放大一點墊底，邊緣才有同色的留白
    const pos = [], nor = [], uv = [], index = [];
    for (const it of items) { const i = where.get(it.key); if (at[i].page !== n) continue; const { x, y } = at[i], b = pos.length / 3, w = list[i].width, h = list[i].height;
      for (const p of it.quad.points) { pos.push(...p); nor.push(...it.quad.normal); } for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) uv.push((x + u * w) / page.w, 1 - (y + v * h) / page.h); index.push(b, b + 2, b + 1, b + 2, b + 3, b + 1); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(index);
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
    return new THREE.Mesh(geo, look.lit(new THREE.MeshLambertMaterial({ map, transparent })));
  });
}
