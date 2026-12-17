// 环形公路 + IDM 跟车模型。纯逻辑，不碰 DOM。
// 0 号车是玩家；车按编号排列，i 号车的前车是 i+1 号。
export const P = {
  N: 22, L: 260, LEN: 4.5,
  v0: 15, T: 1.0, a: 0.7, b: 1.8, s0: 2,
  maxBrake: 8, dt: 0.05
}

export function equilibriumSpeed(p = P) {
  const gap = p.L / p.N - p.LEN
  let lo = 0, hi = p.v0
  for (let k = 0; k < 50; k++) {
    const v = (lo + hi) / 2
    if (1 - (v / p.v0) ** 4 - ((p.s0 + v * p.T) / gap) ** 2 > 0) lo = v; else hi = v
  }
  return lo
}

export function createSim(p = P) {
  const ve = equilibriumSpeed(p)
  const x = Array.from({length: p.N}, (_, i) => i * p.L / p.N)
  const v = Array(p.N).fill(ve)
  return {p, x, v, acc: Array(p.N).fill(0), t: 0, ve,
    mode: 'auto',      // auto：和别人一样跟车 | brake：踩刹车中 | cruise：玩家设定车速
    brakeLeft: 0, target: ve, forced: false}
}

export function gapOf(s, i) {
  const {p} = s
  return (s.x[(i + 1) % p.N] - s.x[i] + p.L) % p.L - p.LEN
}

function idm(s, i) {
  const {p} = s, v = s.v[i], gap = Math.max(gapOf(s, i), 0.3)
  const want = p.s0 + Math.max(0, v * p.T + v * (v - s.v[(i + 1) % p.N]) / (2 * Math.sqrt(p.a * p.b)))
  return Math.max(-p.maxBrake, p.a * (1 - (v / p.v0) ** 4 - (want / gap) ** 2))
}

export function step(s) {
  const {p} = s
  for (let i = 0; i < p.N; i++) s.acc[i] = idm(s, i)
  s.forced = false
  if (s.mode === 'brake') {
    s.acc[0] = Math.min(s.acc[0], -3.5)
    if ((s.brakeLeft -= p.dt) <= 0) s.mode = 'auto'
  } else if (s.mode === 'cruise') {
    let u = Math.max(-3, Math.min(1.5, 1.2 * (s.target - s.v[0])))
    const gap = gapOf(s, 0), dv = s.v[0] - s.v[1]
    const need = dv > 0 ? dv * dv / (2 * Math.max(gap - 1.5, 0.3)) : 0
    if (need > 2 || gap < 2.5) {                 // 快撞了：系统强制刹车
      u = Math.min(u, s.acc[0], -need * 1.3); s.forced = true
    }
    s.acc[0] = Math.max(u, -p.maxBrake)
  }
  for (let i = 0; i < p.N; i++) {
    const nv = Math.max(0, s.v[i] + s.acc[i] * p.dt)
    s.x[i] = (s.x[i] + (s.v[i] + nv) / 2 * p.dt) % p.L
    s.v[i] = nv
  }
  s.t += p.dt
}

export function stats(s) {
  let sum = 0, min = Infinity, max = 0, stopped = 0
  for (const v of s.v) { sum += v; min = Math.min(min, v); max = Math.max(max, v); if (v < 1) stopped++ }
  return {avg: sum / s.v.length, min, max, spread: max - min, stopped}
}
