// 檢查執行中的場景：相機深度範圍、每種材質的深度設定、透明物件的先後、陰影偏移、座標不正常的物件。
// 需要真的把場景建出來，所以在瀏覽器裡跑（除錯介面與自動巡檢都會呼叫）。
export function checkScene({ scene, camera, renderer }) {
  const issues = [], seen = new Set(), report = (level, name, why, fix) => issues.push({ id: `材質-${name}`, type: '材質與深度', level, area: '全校', at: [0, 0, 0], name, src: 'main.js／look.js', parts: [], why, fix });
  const bits = renderer.getContext().getParameter(renderer.getContext().DEPTH_BITS), { near, far } = camera; let meshes = 0;
  if (near < 0.1 || far / near > 10000) report('warn', '相機', `近平面 ${near}、遠平面 ${far}，深度精度會不夠`, '近平面不要小於 0.1 公尺');
  scene.traverse(o => {
    if (o.name === 'debug') return; if (o.matrixWorld.elements.some(v => !Number.isFinite(v))) report('error', o.name || o.type, '位置或大小不是數字', '檢查產生它的算式');
    if (o.isDirectionalLight && o.castShadow && !(o.shadow.normalBias > 0 || o.shadow.bias < 0)) report('error', '陽光陰影', '沒有設定陰影偏移，牆面會出現條紋', '設定 normalBias 或 bias');
    if (!o.isMesh) return; meshes++; for (const m of [o.material].flat()) {
      const k = `${m.uuid}|${o.renderOrder}`; if (seen.has(k)) continue; seen.add(k); const name = m.name || `${m.type} #${m.color?.getHexString?.() ?? ''}`, draws = m.colorWrite !== false;
      if (!m.depthTest && draws) report('error', name, '關閉了深度測試，會穿過前面的牆顯示出來', '打開 depthTest');
      if (m.transparent && draws && m.depthWrite && !o.renderOrder && m.opacity < 1) report('warn', name, '半透明又寫入深度，卻沒有固定先後，換個角度會忽隱忽現', '指定 renderOrder，或關掉 depthWrite');
      if (!m.transparent && !m.depthWrite && draws && o.renderOrder >= 0) report('error', name, '不透明卻不寫入深度，後面的東西會蓋過來', '打開 depthWrite');
      if (m.polygonOffset && Math.abs(m.polygonOffsetFactor) + Math.abs(m.polygonOffsetUnits) > 8) report('warn', name, '深度偏移太大，會透到前面的物件上', '改用分層高度');
    }
  });
  return { issues, stats: { checked: seen.size, meshes, near, far, bits } };
}
