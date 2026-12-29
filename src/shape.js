// 多邊形的共用規則：畫面、驗證工具用的是同一套，才不會各算各的。
// 有號面積：大於 0 時，照順序接出來的上表面法線會朝下、側面會朝內。
export const windingOf = points => points.reduce((t, [x, z], i) => { const [u, v] = points[(i + 1) % points.length]; return t + x * v - u * z; }, 0);
export const isConvex = points => { let turn = 0; const n = points.length; for (let i = 0; i < n; i++) { const [a, b, c] = [points[i], points[(i + 1) % n], points[(i + 2) % n]], w = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]); if (Math.abs(w) < 1e-7) continue; if (turn && Math.sign(w) !== turn) return false; turn = Math.sign(w); } return true; };
// 把順序統一成「法線朝外」。法線朝內時，陰影的法線偏移會往物體裡面推，表面就會誤判成在陰影裡（鋸齒狀的黑紋、標線變暗）。
export const outward = ({ points, y0, y1, seam }) => { if (seam || windingOf(points) <= 0) return { points, y0, y1 }; const back = v => Array.isArray(v) ? v.slice().reverse() : v; return { points: points.slice().reverse(), y0: back(y0), y1: back(y1) }; };
