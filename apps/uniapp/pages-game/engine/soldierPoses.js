/**
 * 实现功能：小兵（皮影小兵 · hljpy）动作姿态库
 * 职责：为「移动 / 攻击 / 受击 / 死亡」提供关节角度关键帧（16 关节）。
 *       角度约定与 heroPoses 一致：相对父节点、单位度、正 = 屏幕顺时针；
 *       未列出的节点回落到 manifest 的 rest 角度（全部 0 = 原图持枪站姿）。
 *       rig 原生朝向：面朝左；游戏内向右时由渲染层水平翻转。
 */
export const SOLDIER_POSES = {
  // —— 待机 = 原图持枪站姿（全 0）——
  rest: {},

  // —— 移动（持枪跑步，4 帧循环，与主角 run 同节奏）——
  sRunA: { torso: -6, head: 4, thighN: -34, shinN: 28, thighF: 30, shinF: -22, uArmN: 4, fArmN: 2, uArmF: -12, fArmF: 36, cape: 3 },
  sRunB: { torso: -8, head: 5, thighN: -4, shinN: 20, thighF: 6, shinF: 10, uArmN: 2, fArmN: 0, uArmF: 4, fArmF: 40, cape: 0 },
  sRunC: { torso: -6, head: 4, thighN: 30, shinN: -22, thighF: -32, shinF: 26, uArmN: 6, fArmN: 2, uArmF: 16, fArmF: 44, cape: -2 },
  sRunD: { torso: -8, head: 5, thighN: 6, shinN: 10, thighF: -4, shinF: 20, uArmN: 2, fArmN: 0, uArmF: 4, fArmF: 40, cape: 1 },

  // —— 攻击（向后蓄力 → 向前刺枪）——
  sAtkWindup: { torso: 6, head: -4, uArmN: 14, fArmN: -4, handN: 0, sword: 12, uArmF: -8, fArmF: 30, thighN: -10, shinN: 8, thighF: 12, shinF: -8, cape: 4 },
  sAtkThrust: { torso: -10, head: 6, uArmN: -58, fArmN: -8, handN: 0, sword: -32, uArmF: 20, fArmF: 40, thighN: -28, shinN: 20, thighF: 30, shinF: -18, cape: -8 },
  sAtkFollow: { torso: -4, head: 2, uArmN: -34, fArmN: -4, handN: 0, sword: -18, uArmF: 8, fArmF: 34, thighN: -16, shinN: 12, thighF: 18, shinF: -12, cape: -3 },

  // —— 受击（后仰 → 回正）——
  sHit: { torso: 12, head: 10, uArmN: 8, fArmN: 4, uArmF: 16, fArmF: 24, thighN: 6, shinN: -4, thighF: -10, shinF: 6, cape: -6 },
  sHitBack: { torso: 6, head: 4, uArmN: 4, fArmN: 2, uArmF: 8, fArmF: 14, thighN: 2, shinN: 0, thighF: -4, shinF: 2, cape: -3 },

  // —— 死亡（踉跄 → 向后倒地 → 躺平）——
  sDieStagger: { torso: 10, head: 12, uArmN: 10, fArmN: 6, uArmF: 18, fArmF: 28, thighN: -6, shinN: 4, thighF: 8, shinF: -6, cape: -8 },
  sDieFall: { skirt: 30, torso: 14, head: 10, uArmN: -6, fArmN: 0, uArmF: 22, fArmF: 40, thighN: -18, shinN: 24, thighF: 14, shinF: -16, cape: -14 },
  sDieDown: { skirt: 86, torso: 6, head: 4, uArmN: -30, fArmN: 0, uArmF: 26, fArmF: 44, thighN: -26, shinN: 34, thighF: 20, shinF: -24, cape: -18 },
  sDieEnd: { skirt: 90, torso: 2, head: 0, uArmN: -34, fArmN: 0, uArmF: 28, fArmF: 46, thighN: -28, shinN: 36, thighF: 22, shinF: -26, cape: -20 },
};
