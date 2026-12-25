/**
 * 实现功能：主角（皮影将官）动作姿态库
 * 职责：提供横版动作小游戏全部操作动作的关节角度关键帧数据（58 个姿态，含空中两段轻击、消耗品动作、受击与战败）。
 *       角度与 manifest / battle/score.js 的约定一致：相对父节点、单位度、正 = 屏幕顺时针；
 *       未列出的节点回落到 manifest 的 rest 角度（见 rig-engine 的 setAngles / REST 规则）。
 *       数据来源：docs/hero-moveset-design.md §5（初版数值，经预览后微调）。
 * 坐标系：rig 本地坐标（角色原生朝左）；游戏内需要面朝右时由渲染层整体水平翻转。
 */
export const HERO_POSES = {
  // —— 待机（持剑拄地）：空姿态 = 全部回落 manifest 的 rest 角度 ——
  rest: {},

  // —— 基础战斗站姿（复用 battle/score.js 的 combatPoses.general.ready）——
  ready: { torso: -3, head: 0, uArmN: 42, fArmN: 42, handN: -5, sword: 38, uArmF: 32, fArmF: 68, thighN: -24, shinN: 8, thighF: 24, shinF: -6, cape: -58 },

  // —— 移动（跑步，4 帧循环）——
  // 左右臂反相摆动（runA 持剑臂后摆/辅助臂前摆，runC 相反），均屈臂；sword 固定 90 → 剑与小臂始终垂直。
  runA: { torso: 8, head: -6, thighN: -34, shinN: 28, thighF: 30, shinF: -22, uArmN: -18, fArmN: 72, handN: 0, sword: 90, uArmF: 40, fArmF: 62, cape: -68 },
  runB: { torso: 10, head: -7, thighN: -4, shinN: 20, thighF: 6, shinF: 10, uArmN: 8, fArmN: 68, handN: 0, sword: 90, uArmF: 8, fArmF: 68, cape: -52 },
  runC: { torso: 8, head: -6, thighN: 30, shinN: -22, thighF: -32, shinF: 26, uArmN: 36, fArmN: 60, handN: 0, sword: 90, uArmF: -22, fArmF: 74, cape: -48 },
  runD: { torso: 10, head: -7, thighN: 6, shinN: 10, thighF: -4, shinF: 20, uArmN: 8, fArmN: 68, handN: 0, sword: 90, uArmF: 8, fArmF: 68, cape: -64 },

  // —— 闪避（普通·低姿滑步）：不旋转身体，下蹲压低前滑，靠 rootMotion 位移 ——
  dCrouch: { torso: 22, head: -10, thighN: -52, shinN: 66, thighF: 44, shinF: -42, uArmN: 36, fArmN: 70, handN: 0, sword: 30, uArmF: 34, fArmF: 80, cape: -42 },
  dSlideA: { torso: 30, head: -14, thighN: -55, shinN: 75, thighF: 40, shinF: -35, uArmN: 60, fArmN: 40, handN: 0, sword: 30, uArmF: 30, fArmF: 70, cape: -53 },
  dSlideB: { torso: 24, head: -10, thighN: -35, shinN: 45, thighF: 30, shinF: -25, uArmN: 70, fArmN: 30, handN: 0, sword: 20, uArmF: 50, fArmF: 60, cape: -43 },
  dEnd: { torso: 14, head: -6, thighN: -30, shinN: 40, thighF: 26, shinF: -24, uArmN: 30, fArmN: 60, handN: 0, sword: 30, uArmF: 26, fArmF: 70, cape: -58 },

  // —— 攻击 1 · 横斩（自上而下劈到右前下方；剑的总角度 = uArmN+fArmN+handN+sword）——
  a1Windup: { torso: 8, head: -6, uArmN: 76, fArmN: 24, handN: 0, sword: 62, uArmF: 44, fArmF: 70, thighN: -30, shinN: 20, thighF: 26, shinF: -18, cape: -46 },
  a1Strike: { torso: -12, head: 8, uArmN: 80, fArmN: -20, handN: 0, sword: 0, uArmF: 59, fArmF: 30, thighN: -42, shinN: 28, thighF: 36, shinF: -26, cape: -80 },
  a1Follow: { torso: -8, head: 6, uArmN: 72, fArmN: -12, handN: 0, sword: -25, uArmF: 40, fArmF: 50, thighN: -32, shinN: 22, thighF: 28, shinF: -20, cape: -68 },

  // —— 攻击 2 · 反撩（自右下撩到右上）——
  a2Windup: { torso: 10, head: -6, uArmN: 50, fArmN: 0, handN: 0, sword: -10, uArmF: 40, fArmF: 74, thighN: -32, shinN: 22, thighF: 28, shinF: -20, cape: -48 },
  a2Strike: { torso: -10, head: 8, uArmN: 100, fArmN: 10, handN: 0, sword: 40, uArmF: 56, fArmF: 30, thighN: -40, shinN: 30, thighF: 34, shinF: -24, cape: -76 },
  a2Follow: { torso: -6, head: 4, uArmN: 90, fArmN: 4, handN: 0, sword: 26, uArmF: 34, fArmF: 50, thighN: -30, shinN: 20, thighF: 26, shinF: -18, cape: -66 },

  // —— 攻击 3 · 回旋终结（高举后大劈）——
  a3Windup: { torso: 12, head: -8, uArmN: 150, fArmN: 10, handN: 0, sword: 15, uArmF: 42, fArmF: 42, thighN: -28, shinN: 18, thighF: 32, shinF: -22, cape: -44 },
  a3Strike: { torso: -20, head: 12, uArmN: 85, fArmN: -15, handN: 0, sword: -10, uArmF: 62, fArmF: 24, thighN: -48, shinN: 34, thighF: 42, shinF: -30, cape: -88 },
  a3Follow: { torso: -14, head: 8, uArmN: 78, fArmN: -12, handN: 0, sword: -48, uArmF: -8, fArmF: 60, thighN: -38, shinN: 26, thighF: 32, shinF: -22, cape: -78 },

  // —— 重击 ——
  hWindup: { torso: 16, head: -8, uArmN: 56, fArmN: 84, handN: 0, sword: 88, uArmF: 50, fArmF: 78, handF: -10, thighN: -42, shinN: 48, thighF: 36, shinF: -30, cape: -42 },
  hStrike: { torso: -20, head: 12, uArmN: 85, fArmN: -15, handN: 0, sword: -10, uArmF: 72, fArmF: 20, thighN: -52, shinN: 38, thighF: 46, shinF: -32, cape: -86 },
  hFollow: { torso: -12, head: 6, uArmN: 78, fArmN: -8, handN: 0, sword: -20, uArmF: 22, fArmF: 52, thighN: -36, shinN: 24, thighF: 30, shinF: -20, cape: -70 },

  // —— 蓄力重击（下蹲蓄力 → 向前突刺；cHold 复用 battle/score.js 的 crouchCharge）——
  cHold: { torso: -12, head: 12, uArmN: -25, fArmN: 125, handN: -5, sword: 7, uArmF: 65, fArmF: 70, handF: -15, thighN: -70, shinN: 112, thighF: 72, shinF: -116, cape: -48 },
  cRelease: { torso: -20, head: 14, uArmN: 100, fArmN: 4, handN: 0, sword: 0, uArmF: -20, fArmF: 45, thighN: -60, shinN: 85, thighF: 55, shinF: -35, cape: -88 },
  cFollow: { torso: -8, head: 6, uArmN: 75, fArmN: 15, handN: 0, sword: 20, uArmF: 20, fArmF: 52, thighN: -40, shinN: 30, thighF: 36, shinF: -24, cape: -70 },

  // —— 处决（刺入 → 剑留在敌人体内 → 转身 → 站立拔剑）——
  eWindup: { torso: 6, head: -4, uArmN: 30, fArmN: 70, handN: 0, sword: 50, uArmF: 30, fArmF: 70, thighN: -30, shinN: 14, thighF: 28, shinF: -12, cape: -50 },
  eThrust: { torso: -18, head: 10, uArmN: 102, fArmN: 4, handN: 0, sword: 0, uArmF: -18, fArmF: 46, thighN: -52, shinN: 64, thighF: 48, shinF: -32, cape: -78 },
  eHold: { torso: -20, head: 10, uArmN: 104, fArmN: 2, handN: 0, sword: 0, uArmF: -20, fArmF: 46, thighN: -54, shinN: 66, thighF: 50, shinF: -34, cape: -80 },
  eRelease: { torso: -6, head: 2, uArmN: 20, fArmN: 60, handN: 0, sword: 0, uArmF: 20, fArmF: 60, thighN: -26, shinN: 16, thighF: 24, shinF: -14, cape: -58 },
  eStand: { torso: 0, head: 0, uArmN: 8, fArmN: 56, handN: 0, uArmF: 8, fArmF: 60, handF: 12, thighN: -18, shinN: 12, thighF: 18, shinF: -10, cape: -54 },
  eReach: { torso: 4, head: -2, uArmN: -110, fArmN: 10, handN: 0, uArmF: 14, fArmF: 60, thighN: -20, shinN: 14, thighF: 20, shinF: -12, cape: -40 },
  ePull: { torso: -4, head: 2, uArmN: -30, fArmN: 40, handN: 0, sword: 0, uArmF: 20, fArmF: 60, thighN: -22, shinN: 14, thighF: 22, shinF: -12, cape: -50 },
  eBack: { torso: -3, head: 0, uArmN: 30, fArmN: 50, handN: 0, sword: 30, uArmF: 20, fArmF: 60, thighN: -20, shinN: 10, thighF: 22, shinF: -8, cape: -56 },

  // —— 战败（被击倒：扶着剑单膝跪地）——
  // 剑保持竖直插地：torso + uArmN + fArmN + handN + sword ≈ 0（0° = 剑尖朝下）
  defeatHit: { torso: 12, head: -8, uArmN: 18, fArmN: 58, handN: 0, sword: -78, uArmF: 26, fArmF: 62, handF: 8, thighN: -28, shinN: 34, thighF: 26, shinF: -22, cape: -46 },
  defeatDrop: { torso: -2, head: -14, uArmN: 58, fArmN: 40, handN: 0, sword: -96, uArmF: 10, fArmF: 66, handF: 8, thighN: -18, shinN: -20, thighF: 60, shinF: -58, cape: -50 },
  defeatKneel: { torso: -8, head: -38, uArmN: 75, fArmN: 25, handN: 0, sword: -92, uArmF: 4, fArmF: 62, handF: 8, thighN: -5, shinN: -85, thighF: 86, shinF: -86, cape: -44 },
  defeatEnd: { torso: -10, head: -48, uArmN: 75, fArmN: 25, handN: 0, sword: -90, uArmF: 2, fArmF: 64, handF: 8, thighN: -5, shinN: -85, thighF: 86, shinF: -86, cape: -40 },

  // —— 受击（游戏本体受击硬直）——
  hurt: { torso: 14, head: -10, uArmN: 18, fArmN: 64, handN: 0, sword: 30, uArmF: 40, fArmF: 80, thighN: -28, shinN: 20, thighF: 24, shinF: -16, cape: -42 },

  // —— 使用消耗品（辅助手 handF 操作；近手持剑保持 manifest rest 的拄地姿态）——
  // 取药瓶/燃烧瓶：手到腰侧；手部朝向 + 后续姿态由 moveset 的 use.tilt 控制道具倾角
  itemReach: { torso: 4, head: -4, uArmF: -20, fArmF: 112, handF: 40, thighN: -18, shinN: 12, thighF: 20, shinF: -8, cape: -54 },
  // 举瓶到嘴边（手在脸前）
  drinkRaise: { torso: 2, head: 2, uArmF: 0, fArmF: 132, handF: 10, cape: -56 },
  // 仰头饮下（手贴到嘴边、头后仰）
  drinkSip: { torso: -5, head: 14, uArmF: 16, fArmF: 156, handF: -10, cape: -54 },
  // 饮尽（再仰一点，停顿）
  drinkTilt: { torso: -7, head: 20, uArmF: 20, fArmF: 160, handF: -15, cape: -52 },
  // 燃烧瓶：后引（手举到肩后上方）
  moltWind: { torso: 12, head: -6, uArmF: -150, fArmF: 40, handF: -10, thighN: -26, shinN: 18, thighF: 24, shinF: -14, cape: -44 },
  // 掷出（手臂前甩伸直）
  moltThrow: { torso: -12, head: 8, uArmF: 125, fArmF: -10, handF: 0, thighN: -38, shinN: 26, thighF: 32, shinF: -22, cape: -74 },
  // 收势（抛投随挥）
  moltFollow: { torso: -8, head: 6, uArmF: 50, fArmF: 36, handF: 0, thighN: -32, shinN: 22, thighF: 28, shinF: -18, cape: -66 },

  // —— 跳跃 ——
  jCrouch: { torso: 10, head: -6, thighN: -46, shinN: 56, thighF: 40, shinF: -36, uArmN: 30, fArmN: 60, handN: 0, sword: 20, uArmF: 30, fArmF: 72 },
  jRise: { torso: -4, head: 4, thighN: -30, shinN: 46, thighF: 22, shinF: -18, uArmN: 20, fArmN: 50, handN: 0, sword: -50, uArmF: -10, fArmF: 60, cape: -40 },
  jFall: { torso: 6, head: -4, thighN: -20, shinN: 26, thighF: 16, shinF: -12, uArmN: 40, fArmN: 42, handN: 0, sword: 10, uArmF: 20, fArmF: 60, cape: -64 },
  jLand: { torso: 14, head: -8, thighN: -52, shinN: 66, thighF: 46, shinF: -40, uArmN: 30, fArmN: 72, handN: 0, sword: 40, uArmF: 30, fArmF: 82, cape: -58 },

  // —— 空中轻击 · 一段（滞空斜斩，自右上向左下）——
  aLight1Wind: { torso: 8, head: -6, uArmN: 110, fArmN: 24, handN: 0, sword: 46, uArmF: 46, fArmF: 60, thighN: -36, shinN: 50, thighF: 28, shinF: -24, cape: -44 },
  aLight1Strike: { torso: -10, head: 8, uArmN: 84, fArmN: -16, handN: 0, sword: 2, uArmF: 56, fArmF: 34, thighN: -34, shinN: 44, thighF: 32, shinF: -26, cape: -76 },
  aLight1Follow: { torso: -4, head: 4, uArmN: 70, fArmN: -8, handN: 0, sword: -16, uArmF: 40, fArmF: 52, thighN: -28, shinN: 36, thighF: 26, shinF: -20, cape: -64 },

  // —— 空中轻击 · 二段（反手回斩，自下向上再压下）——
  aLight2Wind: { torso: 12, head: -8, uArmN: 40, fArmN: 20, handN: 0, sword: 96, uArmF: 38, fArmF: 66, thighN: 22, shinN: -8, thighF: -30, shinF: 36, cape: -42 },
  aLight2Strike: { torso: -16, head: 10, uArmN: 112, fArmN: -12, handN: 0, sword: -42, uArmF: 62, fArmF: 28, thighN: -48, shinN: 58, thighF: 44, shinF: -34, cape: -86 },
  aLight2Follow: { torso: -10, head: 6, uArmN: 92, fArmN: -8, handN: 0, sword: -30, uArmF: 34, fArmF: 50, thighN: -34, shinN: 40, thighF: 30, shinF: -24, cape: -70 },

  // —— 跳劈（空中重击，按 L 触发）——
  jsWindup: { torso: -10, head: -8, uArmN: 150, fArmN: 10, handN: 0, sword: 15, uArmF: 50, fArmF: 30, thighN: -42, shinN: 62, thighF: 30, shinF: -30, cape: -38 },
  jsStrike: { torso: -18, head: 12, uArmN: 82, fArmN: -14, handN: 0, sword: -8, uArmF: 64, fArmF: 24, thighN: -52, shinN: 72, thighF: 42, shinF: -34, cape: -84 },
  jsLand: { torso: 16, head: -10, thighN: -56, shinN: 72, thighF: 50, shinF: -42, uArmN: 80, fArmN: 0, handN: 0, sword: -70, uArmF: 40, fArmF: 70, cape: -66 },
};
