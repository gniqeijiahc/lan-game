// 预判对决：玩法参数，想改手感改这里
export const CONFIG = {
  SIZE: 7,              // 棋盘边长
  LIVES: 3,             // 每人生命数
  MIN_PLAYERS: 2,
  MAX_PLAYERS: 6,
  PICK_SECONDS: 15,     // 每回合秘密选择时间
  SHOW_MS: 3200,        // 揭晓动画时间
  SHRINK_EVERY: 5,      // 每几回合塌掉最外圈
  MAX_INSET: 2,         // 最多塌 2 圈（7×7 → 3×3）
  FINAL_TURNS: 10       // 缩到最小后再打几回合，还没分出胜负就比剩余生命
}
