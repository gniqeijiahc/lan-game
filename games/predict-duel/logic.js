// 预判对决：纯规则（不碰界面和联机）
import {CONFIG} from './config.js'

export const MOVES = [[0, 0], [0, -1], [0, 1], [-1, 0], [1, 0]]                       // 原地、上下左右
export const DIRS = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]  // 8 个炮口方向

const int = v => Number.isInteger(v)
const same = (a, b) => a[0] === b[0] && a[1] === b[1]
export const inside = (x, y, inset) => x >= inset && y >= inset && x < CONFIG.SIZE - inset && y < CONFIG.SIZE - inset
export const lastTurn = () => CONFIG.SHRINK_EVERY * CONFIG.MAX_INSET + CONFIG.FINAL_TURNS
// 本回合结束时最外圈会不会塌
export const willShrink = s => s.turn % CONFIG.SHRINK_EVERY === 0 && s.inset < CONFIG.MAX_INSET

// 开局：随机落点，彼此不相邻（含斜角）
export function newGame(ids, rand = Math.random) {
  for (;;) {
    const spots = []
    for (let tries = 0; spots.length < ids.length && tries < 500; tries++) {
      const p = [Math.floor(rand() * CONFIG.SIZE), Math.floor(rand() * CONFIG.SIZE)]
      if (spots.every(q => Math.max(Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1])) > 1)) spots.push(p)
    }
    if (spots.length < ids.length) continue
    return {phase: 'pick', turn: 1, inset: 0, order: ids.slice(), result: null,
      pl: Object.fromEntries(ids.map((id, i) => [id, {x: spots[i][0], y: spots[i][1], hp: CONFIG.LIVES, reload: false}]))}
  }
}

export const aliveIds = s => s.order.filter(id => s.pl[id] && s.pl[id].hp > 0)

// 校验一个行动是否合法；合法时返回干净的副本
export function cleanAction(s, id, a) {
  const p = s.pl[id]
  if (!p || p.hp <= 0 || !a || typeof a !== 'object' || !int(a.dx) || !int(a.dy)) return null
  if (a.t === 'move') {
    if (!MOVES.some(m => same(m, [a.dx, a.dy])) || !inside(p.x + a.dx, p.y + a.dy, s.inset)) return null
  } else if (a.t === 'fire') {
    if (p.reload || !DIRS.some(d => same(d, [a.dx, a.dy]))) return null
  } else return null
  return {t: a.t, dx: a.dx, dy: a.dy}
}

// 炮弹路径：从 (x,y) 沿方向飞，打中第一个人就停，否则飞到当前边界
export function trace(s, positions, x, y, dx, dy) {
  const cells = []
  let hit = null
  for (let cx = x + dx, cy = y + dy; inside(cx, cy, s.inset); cx += dx, cy += dy) {
    cells.push([cx, cy])
    hit = Object.keys(positions).find(id => same(positions[id], [cx, cy])) || null
    if (hit) break
  }
  return {cells, hit}
}

// 结算一回合。choices: {id: action}，没交的算原地不动。直接修改 s，返回给动画用的事件。
export function resolve(s, choices) {
  const ids = aliveIds(s)
  const acts = Object.fromEntries(ids.map(id => [id, cleanAction(s, id, choices[id]) || {t: 'move', dx: 0, dy: 0}]))
  const from = Object.fromEntries(ids.map(id => [id, [s.pl[id].x, s.pl[id].y]]))
  const to = Object.fromEntries(ids.map(id => {
    const a = acts[id]
    return [id, a.t === 'move' ? [from[id][0] + a.dx, from[id][1] + a.dy] : from[id].slice()]
  }))

  // 1. 移动：撞同一格、互换位置、走向没动的人，都退回原位；退回可能又挡住别人，所以反复检查
  const bumped = new Set()
  for (let changed = true; changed;) {
    changed = false
    const block = new Set()
    for (const a of ids) {
      if (same(from[a], to[a])) continue
      for (const b of ids) {
        if (a === b) continue
        if (same(to[a], to[b]) || (same(to[a], from[b]) && same(to[b], from[a]))) block.add(a)
      }
    }
    for (const id of block) { to[id] = from[id].slice(); bumped.add(id); changed = true }
  }
  for (const id of ids) { s.pl[id].x = to[id][0]; s.pl[id].y = to[id][1] }

  // 2. 开炮：所有炮弹同时飞
  const shots = [], hits = new Set()
  for (const id of ids) {
    const a = acts[id]
    s.pl[id].reload = a.t === 'fire'
    if (a.t !== 'fire') continue
    const t = trace(s, to, to[id][0], to[id][1], a.dx, a.dy)
    shots.push({by: id, cells: t.cells, hit: t.hit})
    if (t.hit) hits.add(t.hit)
  }
  for (const id of hits) s.pl[id].hp--              // 同一回合被几炮打中也只扣 1 条命

  const ev = {turn: s.turn, from, to, bumped: [...bumped], shots, hits: [...hits], fell: [], shrunk: false,
    hp: Object.fromEntries(ids.map(id => [id, s.pl[id].hp]))}

  // 3. 缩圈（炮击后已经分出胜负就不用塌了）
  if (aliveIds(s).length > 1 && willShrink(s)) {
    s.inset++
    ev.shrunk = true
    const out = aliveIds(s).filter(id => !inside(s.pl[id].x, s.pl[id].y, s.inset))
    for (const id of out) s.pl[id].hp--
    for (const id of out) {
      const p = s.pl[id]
      const at = [p.x, p.y]
      if (p.hp > 0) {
        const free = []
        for (let y = 0; y < CONFIG.SIZE; y++) for (let x = 0; x < CONFIG.SIZE; x++) {
          if (!inside(x, y, s.inset)) continue
          if (aliveIds(s).some(o => o !== id && s.pl[o].x === x && s.pl[o].y === y)) continue
          free.push([x, y])
        }
        const dist = c => (c[0] - at[0]) ** 2 + (c[1] - at[1]) ** 2
        free.sort((a, b) => dist(a) - dist(b))
        ;[p.x, p.y] = free[0]
      }
      ev.fell.push({id, to: [p.x, p.y], hp: p.hp})
    }
  }

  checkEnd(s, ids)
  if (!s.result) s.turn++
  return ev
}

// before：本回合开始时还活着的人（用来判定同归于尽）
function checkEnd(s, before) {
  const alive = aliveIds(s)
  if (alive.length === 1) s.result = {winners: alive, why: 'last'}
  else if (alive.length === 0) s.result = {winners: [], why: 'mutual', among: before}
  else if (s.turn >= lastTurn()) {
    const best = Math.max(...alive.map(id => s.pl[id].hp))
    const top = alive.filter(id => s.pl[id].hp === best)
    s.result = {winners: top.length === 1 ? top : [], why: 'time', among: top}
  }
  if (s.result) s.phase = 'over'
}

// 有人中途离开
export function removePlayer(s, id) {
  if (!s.pl[id] || s.result) return
  s.pl[id].hp = 0
  s.pl[id].gone = true
  const alive = aliveIds(s)
  if (alive.length <= 1) { s.result = {winners: alive, why: 'left'}; s.phase = 'over' }
}
