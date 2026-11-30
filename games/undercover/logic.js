// 规则函数（纯逻辑，不碰网页和联机）。只有房主的页面会调用它们。
// s.phase: 'draw' 轮流画 | 'vote' 投票 | 'over' 结束

export function newGame(ids, rounds, pair, rand = Math.random) {
  const order = ids.slice()
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [order[i], order[j]] = [order[j], order[i]] }
  const flip = rand() < 0.5
  return {
    phase: 'draw', order, alive: order.slice(),
    spy: order[Math.floor(rand() * order.length)],
    civWord: pair[flip ? 1 : 0], spyWord: pair[flip ? 0 : 1],
    round: 1, left: rounds,       // left：距离投票还要画几轮（含本轮）
    turn: order[0], turnNo: 1,
    votes: {}, cands: null,       // cands：平票重投时的候选人
    last: null,                   // 上一次投票结果 {votes:[[投票人,被投人]], out, tie}
    result: null                  // {winner:'civ'|'spy', why}
  }
}

export const wordOf = (s, id) => id === s.spy ? s.spyWord : s.civWord

const finish = (s, winner, why) => { s.phase = 'over'; s.turn = null; s.votes = {}; s.cands = null; s.result = {winner, why} }

const toVote = s => { s.phase = 'vote'; s.turn = null; s.votes = {}; s.cands = null }

// 轮到 order 里 after 之后的下一位在场玩家；绕回开头就算画完一轮
export function nextTurn(s) {
  if (s.phase !== 'draw') return
  const i = s.order.indexOf(s.turn)
  const next = s.order.slice(i + 1).find(id => s.alive.includes(id))
  s.turnNo++
  if (next) { s.turn = next; return }
  if (--s.left <= 0) return toVote(s)
  s.round++
  s.turn = s.order.find(id => s.alive.includes(id))
}

function resumeDrawing(s) {
  s.phase = 'draw'; s.votes = {}; s.cands = null
  s.left = 1; s.round++; s.turnNo++
  s.turn = s.order.find(id => s.alive.includes(id))
}

export function canVote(s, voter, target) {
  return s.phase === 'vote' && voter !== target && s.alive.includes(voter) && s.alive.includes(target) &&
    (!s.cands || s.cands.includes(target))
}

export function castVote(s, voter, target) {
  if (!canVote(s, voter, target) || s.votes[voter]) return false
  s.votes[voter] = target
  if (s.alive.every(id => s.votes[id])) closeVote(s)
  return true
}

export function closeVote(s) {
  if (s.phase !== 'vote') return
  const votes = Object.entries(s.votes)
  if (!votes.length) return
  const count = {}
  for (const [, t] of votes) count[t] = (count[t] || 0) + 1
  const max = Math.max(...Object.values(count))
  const top = Object.keys(count).filter(id => count[id] === max)
  if (top.length > 1) {
    s.last = {votes, out: null, tie: true}
    if (s.cands) return finish(s, 'spy', 'tie')
    s.cands = top; s.votes = {}
    return
  }
  const out = top[0]
  s.last = {votes, out, tie: false}
  s.alive = s.alive.filter(id => id !== out)
  if (out === s.spy) return finish(s, 'civ', 'caught')
  if (s.alive.length <= 2) return finish(s, 'spy', 'survived')
  resumeDrawing(s)
}

export function removePlayer(s, id) {
  if (s.phase === 'over' || !s.alive.includes(id)) return
  if (id === s.spy) { s.alive = s.alive.filter(x => x !== id); return finish(s, 'civ', 'spyLeft') }
  if (s.phase === 'draw' && s.turn === id) nextTurn(s)       // 正在画的人走了：先换人，再移出
  s.alive = s.alive.filter(x => x !== id)
  if (s.alive.length <= 2) return finish(s, 'spy', 'fewLeft')
  if (s.phase !== 'vote') return
  delete s.votes[id]
  for (const [v, t] of Object.entries(s.votes)) if (t === id) delete s.votes[v]   // 投给他的人要重新投
  if (s.cands) {
    s.cands = s.cands.filter(x => x !== id)
    if (s.cands.length < 2) { s.cands = null; s.votes = {} }   // 平票的人走了一个：重新全体投票
  }
  if (s.alive.every(x => s.votes[x])) closeVote(s)
}
