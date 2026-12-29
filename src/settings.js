// 使用者設定：畫質、視野、靈敏度、走路晃動、效能監測。存在這台裝置的瀏覽器裡，不上傳。
export const DEFAULTS = { quality: 'auto', fov: 72, sense: 1, bob: 0, hud: false };
const KEY = 'hres3d-settings', clamp = (v, a, b, d) => Number.isFinite(+v) ? Math.min(b, Math.max(a, +v)) : d;
export function clean(s = {}) {
  s = s && typeof s === 'object' ? s : {};
  return {
    quality: ['auto', 'smooth', 'standard', 'high', 'ultra'].includes(s.quality) ? s.quality : DEFAULTS.quality,
    fov: clamp(s.fov, 55, 95, DEFAULTS.fov), sense: clamp(s.sense, 0.3, 2.5, DEFAULTS.sense), bob: clamp(s.bob, 0, 1, DEFAULTS.bob), hud: s.hud === true,
  };
}
export function load(store) { try { return clean(JSON.parse(store.getItem(KEY))); } catch { return { ...DEFAULTS }; } }
export function save(store, s) { try { store.setItem(KEY, JSON.stringify(s)); } catch { /* 無痕模式：這次有效就好 */ } }
