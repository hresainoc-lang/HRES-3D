// 效能監測：每秒整理一次實際量到的數字。統計部分是純計算，方便測試。
export function summary(times) { // times：每一格花的毫秒數
  if (!times.length) return { fps: 0, ms: 0, low: 0, p95: 0, worst: 0 };
  const s = [...times].sort((a, b) => a - b), sum = s.reduce((a, b) => a + b, 0), tail = s.slice(Math.floor(s.length * 0.99) - (s.length < 100 ? 1 : 0)), at = q => s[Math.min(s.length - 1, Math.floor(s.length * q))];
  return { fps: 1000 * s.length / sum, ms: sum / s.length, low: 1000 * tail.length / tail.reduce((a, b) => a + b, 0), p95: at(0.95), worst: s.at(-1) }; // low：最慢 1% 的平均 FPS
}
export function gpuName(gl) {
  const e = gl.getExtension('WEBGL_debug_renderer_info'); return String(e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
}
export const num = n => Math.round(n).toLocaleString('en-US');

export function createMeter(el, renderer, describe) {
  let last = 0, told = 0, on = false; const times = [];
  return {
    show(v) { on = v; el.hidden = !v; times.length = 0; last = 0; },
    frame(now) { // 每畫完一格呼叫
      if (!on) return; if (last && now - last < 1000) times.push(now - last); last = now;
      if (now - told < 1000 || !times.length) return; told = now;
      const s = summary(times), { calls, triangles } = renderer.info.render, m = renderer.info.memory, d = describe(); times.length = 0;
      el.textContent = [`FPS ${s.fps.toFixed(0)}　最慢 1% ${s.low.toFixed(0)}`, `Frame Time ${s.ms.toFixed(1)} ms　最長 ${s.worst.toFixed(0)} ms`, `Draw Calls ${num(calls)}`, `Triangles ${num(triangles)}`,
        `幾何 ${num(m.geometries)}　貼圖 ${num(m.textures)}`, `畫質 ${d.quality}`, `解析度 ${d.size}`].join('\n');
    },
  };
}
