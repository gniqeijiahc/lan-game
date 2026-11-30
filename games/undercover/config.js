// 玩法参数：想改时间、轮数、人数，只改这里
export const CONFIG = {
  MIN_PLAYERS: 3,
  TURN_SECONDS: 30,        // 每一笔的时限，超时跳过
  ROUND_CHOICES: [1, 2, 3, 4, 5], // 第一次投票前画几轮
  DEFAULT_ROUNDS: 2,
  MIN_STROKE: 10,          // 短于这个长度（画布单位，画布宽 600）当作误触，不算一笔
  MAX_POINTS: 300          // 一笔最多记录的点数
}
