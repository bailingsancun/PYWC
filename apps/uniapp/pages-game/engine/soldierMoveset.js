/**
 * 实现功能：小兵（皮影小兵 · hljpy）动作表
 * 职责：定义小兵游戏动作——待机、移动、攻击、受击、死亡；
 *       字段约定与 hero 的 moveset 一致（keyframes / hitboxes / rootMotion / invuln 等）。
 *       判定框 rect 以脚底中心为原点、面朝方向为 +x、y 向上为负（游戏单位，角色标准身高 200）。
 */
export const SOLDIER_MOVESET = {
  idle: {
    id: 'idle',
    name: '待机（持枪立势）',
    type: 'idle',
    duration: 1.2,
    loop: true,
    keyframes: [
      { t: 0, pose: 'rest' },
      { t: 1.2, pose: 'rest' },
    ],
    note: '原图持枪站姿（rig 呼吸摆动由 manifest 的 idle 配置驱动）。',
  },

  move: {
    id: 'move',
    name: '移动（奔跑）',
    type: 'move',
    duration: 0.6,
    loop: true,
    keyframes: [
      { t: 0, pose: 'sRunA' },
      { t: 0.15, pose: 'sRunB' },
      { t: 0.3, pose: 'sRunC' },
      { t: 0.45, pose: 'sRunD' },
      { t: 0.6, pose: 'sRunA' },
    ],
    rootMotion: [{ t: 0, x: 0 }, { t: 0.6, x: 156 }],
    note: '持枪奔跑 4 帧循环；横向位移由游戏物理层控制（建议 260 单位/秒）。',
  },

  attack: {
    id: 'attack',
    name: '攻击（刺枪）',
    type: 'attack',
    duration: 0.5,
    loop: false,
    keyframes: [
      { t: 0, pose: 'rest' },
      { t: 0.14, pose: 'sAtkWindup' },
      { t: 0.24, pose: 'sAtkThrust' },
      { t: 0.34, pose: 'sAtkFollow' },
      { t: 0.5, pose: 'rest' },
    ],
    hitboxes: [
      { start: 0.22, end: 0.32, damage: 10, knockback: 100, rect: { x: 20, y: -150, w: 110, h: 90 } },
    ],
    rootMotion: [
      { t: 0, x: 0, y: 0 },
      { t: 0.24, x: 14, y: 0 },
      { t: 0.5, x: 14, y: 0 },
    ],
    hitstop: 0.02,
    vfx: ['soldier-thrust'],
    sfx: 'soldier-thrust',
    note: '后拉蓄力 → 向前刺枪（0.22–0.32 判定）→ 收枪回位；可被打断。',
  },

  hit: {
    id: 'hit',
    name: '受击',
    type: 'hit',
    duration: 0.4,
    loop: false,
    keyframes: [
      { t: 0, pose: 'rest' },
      { t: 0.06, pose: 'sHit' },
      { t: 0.16, pose: 'sHit' },
      { t: 0.3, pose: 'sHitBack' },
      { t: 0.4, pose: 'rest' },
    ],
    rootMotion: [
      { t: 0, x: 0, y: 0 },
      { t: 0.06, x: -14, y: 0 },
      { t: 0.4, x: -14, y: 0 },
    ],
    note: '受击后仰 0.06–0.16，随后回正；位移 -14 为击退（向后）。',
  },

  death: {
    id: 'death',
    name: '死亡',
    type: 'death',
    duration: 1.4,
    loop: false,
    keyframes: [
      { t: 0, pose: 'rest' },
      { t: 0.12, pose: 'sDieStagger' },
      { t: 0.45, pose: 'sDieFall' },
      { t: 0.8, pose: 'sDieDown' },
      { t: 1.15, pose: 'sDieEnd' },
      { t: 1.4, pose: 'sDieEnd' },
    ],
    rootMotion: [
      { t: 0, x: 0, y: 0 },
      { t: 0.12, x: -6, y: 0 },
      { t: 0.45, x: -16, y: 12 },
      { t: 0.8, x: -26, y: 44 },
      { t: 1.15, x: -30, y: 58 },
      { t: 1.4, x: -30, y: 58 },
    ],
    note: '踉跄 → 向后倒地（skirt 旋转 90°）→ 躺平；y 下沉让身体贴地，播完停在末帧。',
  },
};

/** 预览页的动作顺序 */
export const SOLDIER_MOVE_ORDER = ['idle', 'move', 'attack', 'hit', 'death'];
