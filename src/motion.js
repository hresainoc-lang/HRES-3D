// 走路的手感：平順的起步與停下、固定步長的物理、掉出校園時送回安全的位置。純計算，方便測試。
export const WALK = 5, RUN = 9, TICK = 1 / 120;

// x、z 是按鍵或搖桿的方向；斜走不會比較快
export function wish(x, z, run, yaw) {
  const k = Math.max(1, Math.hypot(x, z)), v = (run ? RUN : WALK) / k, s = Math.sin(yaw), c = Math.cos(yaw);
  return [(x * c + z * s) * v, (z * c - x * s) * v];
}
export const createMotion = p => ({ vx: 0, vz: 0, spare: 0, px: p.x, pz: p.z, safe: { x: p.x, y: p.y, z: p.z }, since: 0, stride: 0, rescued: 0 });
export function settle(m, p) { Object.assign(m, createMotion(p)); } // 瞬間移動之後

const LIMIT = { x0: -90, x1: 100, z0: -60, z1: 150, low: -8 };
export const lost = p => !Number.isFinite(p.x + p.y + p.z) || p.y < LIMIT.low || p.x < LIMIT.x0 || p.x > LIMIT.x1 || p.z < LIMIT.z0 || p.z > LIMIT.z1;

// 每一格呼叫一次。physics.step 一律用固定的小步長，結果不隨畫面更新率改變；回傳這一格走了幾步
export function advance(m, p, physics, [wx, wz], jump, dt) {
  m.spare = Math.min(m.spare + dt, 0.1); let n = 0;
  while (m.spare >= TICK - 1e-9) {
    m.spare -= TICK; n++;
    const go = wx || wz ? 11 : 15, k = 1 - Math.exp(-(p.grounded ? go : go * 0.35) * TICK); // 停下比起步俐落；在空中不易改變方向
    m.vx += (wx - m.vx) * k; m.vz += (wz - m.vz) * k; if (!wx && !wz && Math.hypot(m.vx, m.vz) < 0.05) m.vx = m.vz = 0;
    m.px = p.x; m.pz = p.z;
    physics.step(p, m.vx, m.vz, jump && n === 1, TICK);
    const ax = (p.x - m.px) / TICK, az = (p.z - m.pz) / TICK; // 被牆擋住的方向不留速度，離開牆面才不會突然彈出去
    if (Math.abs(ax) < Math.abs(m.vx) * 0.2) m.vx = ax; if (Math.abs(az) < Math.abs(m.vz) * 0.2) m.vz = az;
    m.stride += Math.hypot(p.x - m.px, p.z - m.pz) * (p.grounded ? 1 : 0);
    if (lost(p)) { Object.assign(p, m.safe, { vy: 0, grounded: false }); const r = m.rescued + 1, stride = m.stride; settle(m, p); m.rescued = r; m.stride = stride; return n; }
    m.since += TICK; if (p.grounded && m.since > 0.5) { m.since = 0; m.safe = { x: p.x, y: p.y + 0.02, z: p.z }; }
  }
  return n;
}
// 畫面用的位置：在上一步與這一步之間內插，更新率不是 120 的倍數也不會抖
export function drawn(m, p) { const t = Math.min(1, m.spare / TICK); return [m.px + (p.x - m.px) * t, m.pz + (p.z - m.pz) * t]; }
