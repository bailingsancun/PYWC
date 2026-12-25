/**
 * 实现功能：主角（皮影将官）横版动作小游戏的动作表
 * 职责：把 docs/hero-moveset-design.md 的动作设计落成数据：每个动作的
 *       关键帧（时间 + 姿态名）、判定框、取消窗口、无敌/霸体区间、建议位移、特效与未来视觉手势映射。
 * 结构约定（与 animator.js 配套）：
 *   - keyframes: [{ t, pose }]，相邻帧用 smoothstep 插值；未列出的节点回落 manifest 的 rest。
 *   - hitboxes: [{ start, end, damage, knockback, rect:{x,y,w,h} }]；rect 以角色脚底中心为原点、
 *     面朝方向为 +x、y 向上为负（屏幕坐标，与 canvas 一致）。
 *   - invuln / armor: [start, end] 或 null；cancel: { start, end, into[] }。
 *   - rootMotion: [{ t, x }]：建议位移（预览器显示数值，实际由游戏物理层执行）。
 *   - charge + release：蓄力重击；预览按 previewCharge 秒蓄力后接 release 演示。
 *   - gestures: 后续「纯视觉 IO」的手势映射（当前为草案）。
 */
export const HERO_MOVESET = {
  idle: {
    id: 'idle',
    name: '待机（持剑拄地）',
    type: 'idle',
    duration: 1.2,
    loop: true,
    keyframes: [
      { t: 0, pose: 'rest' },
      { t: 1.2, pose: 'rest' },
    ],
    note: '静立待机（manifest 的 rest 角度 = 持剑拄地）；游戏内叠加 rig 自带的呼吸摆动。',
  },

  run: {
    id: 'run',
    name: '移动（跑）',
    type: 'move',
    duration: 0.6,
    loop: true,
    keyframes: [
      { t: 0, pose: 'runA' },
      { t: 0.15, pose: 'runB' },
      { t: 0.3, pose: 'runC' },
      { t: 0.45, pose: 'runD' },
      { t: 0.6, pose: 'runA' },
    ],
    rootMotion: [{ t: 0, x: 0 }, { t: 0.6, x: 156 }],
    note: '横向位移由物理层控制（建议 260 单位/秒）。',
  },

  dodge: {
    id: 'dodge',
    name: '闪避（滑步）',
    type: 'move',
    duration: 0.52,
    loop: false,
    keyframes: [
      { t: 0, pose: 'ready' },
      { t: 0.07, pose: 'dCrouch' },
      { t: 0.16, pose: 'dSlideA' },
      { t: 0.3, pose: 'dSlideB' },
      { t: 0.42, pose: 'dEnd' },
      { t: 0.52, pose: 'ready' },
    ],
    invuln: [0.05, 0.36],
    rootMotion: [
      { t: 0, x: 0, y: 0 },
      { t: 0.16, x: 60, y: 8 },
      { t: 0.42, x: 165, y: 2 },
      { t: 0.52, x: 180, y: 0 },
    ],
    cancel: { start: 0.4, end: 0.52, into: ['attack1', 'jump'] },
    /** 闪避残影（虚影）：在 start~end 期间每 interval 秒留一个半透明残影，向身后错开 step 像素、fade 秒淡出 */
    afterimage: { start: 0.04, end: 0.44, interval: 0.05, step: 24, fade: 0.4, opacity: 0.42 },
    note: '普通闪避：下蹲压低后前冲滑步（不旋转身体、不腾空）；带残影（虚影）特效；闪避不可被打断，0.40 起可接攻击/跳跃。',
  },

  attack1: {
    id: 'attack1',
    name: '攻击 1 · 横斩',
    type: 'attack',
    duration: 0.42,
    loop: false,
    keyframes: [
      { t: 0, pose: 'ready' },
      { t: 0.06, pose: 'a1Windup' },
      { t: 0.14, pose: 'a1Strike' },
      { t: 0.24, pose: 'a1Follow' },
      { t: 0.42, pose: 'ready' },
    ],
    hitboxes: [
      { start: 0.12, end: 0.24, damage: 10, knockback: 80, rect: { x: 28, y: -150, w: 96, h: 100 } },
    ],
    cancel: { start: 0.22, end: 0.42, into: ['attack2', 'dodge', 'jump'] },
    rootMotion: [{ t: 0, x: 0, y: 0 }, { t: 0.14, x: 14, y: 4 }, { t: 0.42, x: 14, y: 0 }],
    hitstop: 0.02,
    vfx: ['slash-arc-1'],
    sfx: 'slash-1',
    gestures: ['swing'],
  },

  attack2: {
    id: 'attack2',
    name: '攻击 2 · 反撩',
    type: 'attack',
    duration: 0.45,
    loop: false,
    keyframes: [
      { t: 0, pose: 'ready' },
      { t: 0.08, pose: 'a2Windup' },
      { t: 0.18, pose: 'a2Strike' },
      { t: 0.3, pose: 'a2Follow' },
      { t: 0.45, pose: 'ready' },
    ],
    hitboxes: [
      { start: 0.16, end: 0.28, damage: 12, knockback: 70, rect: { x: 24, y: -160, w: 98, h: 110 } },
    ],
    cancel: { start: 0.26, end: 0.45, into: ['attack3', 'dodge', 'jump'] },
    rootMotion: [{ t: 0, x: 0, y: 0 }, { t: 0.18, x: 12, y: -6 }, { t: 0.45, x: 12, y: 0 }],
    hitstop: 0.02,
    vfx: ['slash-arc-2'],
    sfx: 'slash-2',
    gestures: ['swing'],
  },

  attack3: {
    id: 'attack3',
    name: '攻击 3 · 回旋终结',
    type: 'attack',
    duration: 0.75,
    loop: false,
    keyframes: [
      { t: 0, pose: 'ready' },
      { t: 0.1, pose: 'a3Windup' },
      { t: 0.22, pose: 'a3Strike' },
      { t: 0.34, pose: 'a3Follow' },
      { t: 0.55, pose: 'ready' },
      { t: 0.75, pose: 'ready' },
    ],
    hitboxes: [
      { start: 0.2, end: 0.36, damage: 20, knockback: 160, rect: { x: 20, y: -170, w: 124, h: 130 } },
    ],
    cancel: { start: 0.52, end: 0.75, into: ['dodge', 'jump'] },
    rootMotion: [{ t: 0, x: 0, y: 0 }, { t: 0.1, x: 4, y: -8 }, { t: 0.22, x: 20, y: 8 }, { t: 0.34, x: 20, y: 4 }, { t: 0.75, x: 20, y: 0 }],
    hitstop: 0.04,
    vfx: ['slash-arc-3'],
    sfx: 'slash-3',
    gestures: ['swing'],
  },

  execute: {
    id: 'execute',
    name: '处决',
    type: 'finisher',
    duration: 1.5,
    loop: false,
    keyframes: [
      { t: 0, pose: 'ready' },
      { t: 0.1, pose: 'eWindup' },
      { t: 0.2, pose: 'eThrust' },
      { t: 0.3, pose: 'eHold' },
      { t: 0.44, pose: 'eRelease' },
      { t: 0.7, pose: 'eStand' },
      { t: 0.84, pose: 'eReach' },
      { t: 0.98, pose: 'ePull' },
      { t: 1.12, pose: 'eBack' },
      { t: 1.25, pose: 'ready' },
      { t: 1.5, pose: 'ready' },
    ],
    hitboxes: [
      { start: 0.16, end: 0.28, damage: 100, knockback: 0, rect: { x: 20, y: -150, w: 110, h: 100 } },
    ],
    invuln: [0, 1.2],
    armor: [0, 1.3],
    rootMotion: [
      { t: 0, x: 0, y: 0 },
      { t: 0.2, x: 30, y: 0 },
      { t: 0.3, x: 30, y: 0 },
      { t: 0.5, x: 0, y: 0 },
      { t: 1.25, x: 0, y: 0 },
      { t: 1.5, x: 0, y: 0 },
    ],
    /** 转身：到这些时刻翻转朝向（+1 面向右 / -1 面向左） */
    flips: [0.52, 1.1],
    /** 剑脱离手：at 时刻固定在世界（留在敌人体内），until 起被拔出回手（fade 秒内插值） */
    detach: { node: 'sword', at: 0.24, until: 0.92, fade: 0.1 },
    /** 银灰色粒子特效事件 */
    particles: {
      color: '#c3c9cf',
      events: [
        { t: 0.2, kind: 'burst', count: 60, speed: 300, life: [0.35, 0.9], size: [1.4, 3.6] },
        { t: 0.26, kind: 'stream', until: 0.92, rate: 80, speed: 44, life: [0.5, 1.1], size: [1.2, 3.0] },
        { t: 0.92, kind: 'burst', count: 66, speed: 320, life: [0.4, 0.95], size: [1.4, 3.8] },
      ],
    },
    hitstop: 0.06,
    vfx: ['execute-thrust', 'execute-pull'],
    sfx: 'execute-finish',
    gestures: ['x'],
    note: '刺击（剑入敌身）→ 剑留在敌人体内 → 主角转身 → 站立拔剑；银灰色粒子（刺入爆发、留剑拖尾、拔剑爆发）。',
  },

  hurt: {
    id: 'hurt',
    name: '受击（后仰）',
    type: 'hit',
    duration: 0.3,
    loop: false,
    keyframes: [
      { t: 0, pose: 'ready' },
      { t: 0.06, pose: 'hurt' },
      { t: 0.16, pose: 'hurt' },
      { t: 0.3, pose: 'ready' },
    ],
    rootMotion: [
      { t: 0, x: 0, y: 0 },
      { t: 0.06, x: -14, y: 0 },
      { t: 0.3, x: -14, y: 0 },
    ],
    note: '游戏本体受击硬直：快速后仰再回正；不进入预览默认动作序（可由游戏逻辑加载）。',
  },

  defeat: {
    id: 'defeat',
    name: '战败（扶剑单膝跪地）',
    type: 'state',
    duration: 1.7,
    loop: false,
    keyframes: [
      { t: 0, pose: 'ready' },
      { t: 0.14, pose: 'defeatHit' },
      { t: 0.45, pose: 'defeatDrop' },
      { t: 0.9, pose: 'defeatKneel' },
      { t: 1.2, pose: 'defeatEnd' },
      { t: 1.7, pose: 'defeatEnd' },
    ],
    rootMotion: [
      { t: 0, x: 0, y: 0 },
      { t: 0.14, x: -10, y: 0 },
      { t: 0.45, x: -10, y: 14 },
      { t: 0.9, x: -10, y: 28 },
      { t: 1.2, x: -10, y: 28 },
      { t: 1.7, x: -10, y: 28 },
    ],
    note: '战败/倒地：受击后仰 → 屈膝下沉 → 扶着竖直插地的剑单膝跪地 → 低头停住（末帧保持）；y 位移 +28 单位使膝盖落在脚底基准面。',
  },

  jump: {
    id: 'jump',
    name: '跳跃',
    type: 'move',
    duration: 0.65,
    loop: false,
    keyframes: [
      { t: 0, pose: 'ready' },
      { t: 0.06, pose: 'jCrouch' },
      { t: 0.2, pose: 'jRise' },
      { t: 0.42, pose: 'jFall' },
      { t: 0.5, pose: 'jLand' },
      { t: 0.65, pose: 'ready' },
    ],
    rootMotion: [
      { t: 0, x: 0, y: 0 },
      { t: 0.06, x: 0, y: 0 },
      { t: 0.2, x: 0, y: -80 },
      { t: 0.34, x: 0, y: -95 },
      { t: 0.42, x: 0, y: -45 },
      { t: 0.5, x: 0, y: 0 },
      { t: 0.65, x: 0, y: 0 },
    ],
    note: '预览含示意滞空弧线（y 轴：-80 → -95 → 0）；实际起跳后上升/下落段由物理（重力）驱动，落地硬直约 0.10s。',
  },

  airLight1: {
    id: 'airLight1',
    name: '空中轻击 · 一段',
    type: 'air',
    duration: 0.42,
    loop: false,
    keyframes: [
      { t: 0, pose: 'jFall' },
      { t: 0.06, pose: 'aLight1Wind' },
      { t: 0.14, pose: 'aLight1Strike' },
      { t: 0.24, pose: 'aLight1Follow' },
      { t: 0.42, pose: 'jFall' },
    ],
    hitboxes: [
      // 斩击判定向下延伸 120 单位：即使跳到最高点也能扫到地面/低处的敌人
      { start: 0.12, end: 0.24, damage: 9, knockback: 60, rect: { x: 14, y: -130, w: 100, h: 250 } },
    ],
    cancel: { start: 0.2, end: 0.42, into: ['airLight2', 'dodge'] },
    airHang: { gravityScale: 0.12, fallCap: -26 },
    rootMotion: [
      { t: 0, x: 0, y: 0 },
      { t: 0.14, x: 4, y: 0 },
      { t: 0.42, x: 6, y: 0 },
    ],
    hitstop: 0.02,
    vfx: ['air-slash-1'],
    sfx: 'air-slash-1',
    note: '空中按 J 的第一段轻击（伤害 9）；滞空：重力 ×0.12、下落速度上限 26 单位/秒；0.20–0.42 可接第二段或空中闪避；每次跳跃仅能触发一轮两段。',
  },

  airLight2: {
    id: 'airLight2',
    name: '空中轻击 · 二段',
    type: 'air',
    duration: 0.48,
    loop: false,
    keyframes: [
      { t: 0, pose: 'jFall' },
      { t: 0.05, pose: 'aLight2Wind' },
      { t: 0.13, pose: 'aLight2Strike' },
      { t: 0.24, pose: 'aLight2Follow' },
      { t: 0.48, pose: 'jFall' },
    ],
    hitboxes: [
      { start: 0.11, end: 0.25, damage: 14, knockback: 110, rect: { x: 12, y: -150, w: 116, h: 280 } },
    ],
    cancel: { start: 0.26, end: 0.48, into: ['dodge'] },
    airHang: { gravityScale: 0.1, fallCap: -22 },
    rootMotion: [
      { t: 0, x: 0, y: 0 },
      { t: 0.13, x: 5, y: 0 },
      { t: 0.48, x: 10, y: 0 },
    ],
    hitstop: 0.03,
    vfx: ['air-slash-2'],
    sfx: 'air-slash-2',
    note: '空中第一段之后（取消窗口内或回到下落态）再按 J 触发第二段（伤害 14）；同样滞空（重力 ×0.10、下落上限 22）；两段用完后本次跳跃不可再出空中轻击。',
  },

  jumpSlash: {
    id: 'jumpSlash',
    name: '空中重击（跳劈）',
    type: 'air',
    duration: 0.7,
    loop: false,
    keyframes: [
      { t: 0, pose: 'jsWindup' },
      { t: 0.1, pose: 'jsStrike' },
      { t: 0.3, pose: 'jsLand' },
      { t: 0.5, pose: 'ready' },
      { t: 0.7, pose: 'ready' },
    ],
    hitboxes: [
      // 劈斩向下延伸 120 单位：从高处直落也能劈中地面敌人
      { start: 0.14, end: 0.3, damage: 18, knockback: 120, rect: { x: 10, y: -160, w: 110, h: 280 } },
      { start: 0.28, end: 0.34, damage: 8, knockback: 160, rect: { x: -40, y: -40, w: 150, h: 70 } },
    ],
    cancel: { start: 0.35, end: 0.7, into: ['dodge'] },
    rootMotion: [
      { t: 0, x: 0, y: -40 },
      { t: 0.14, x: 6, y: -20 },
      { t: 0.3, x: 10, y: 0 },
      { t: 0.7, x: 10, y: 0 },
    ],
    hitstop: 0.03,
    vfx: ['jump-slash', 'impact-ring'],
    sfx: 'jump-slash',
    gestures: ['swing'],
    note: '空中按 L（重击）触发；引擎把下坠速度直接提到 620 并直落地面；0.14–0.30 为劈斩判定、0.28–0.34 为落地冲击波；落地后到 0.7s 为后摇，仅可按 K 闪避取消（地面闪避，消耗 40 体力）。',
  },

  heavy: {
    id: 'heavy',
    name: '重击',
    type: 'heavy',
    duration: 0.85,
    loop: false,
    keyframes: [
      { t: 0, pose: 'ready' },
      { t: 0.2, pose: 'hWindup' },
      { t: 0.34, pose: 'hStrike' },
      { t: 0.5, pose: 'hFollow' },
      { t: 0.85, pose: 'ready' },
    ],
    hitboxes: [
      { start: 0.28, end: 0.46, damage: 26, knockback: 180, rect: { x: 18, y: -170, w: 136, h: 130 } },
    ],
    cancel: { start: 0.58, end: 0.85, into: ['dodge', 'jump'] },
    rootMotion: [
      { t: 0, x: 0, y: 0 },
      { t: 0.2, x: 8, y: 6 },
      { t: 0.34, x: 18, y: 8 },
      { t: 0.5, x: 18, y: 4 },
      { t: 0.85, x: 18, y: 0 },
    ],
    hitstop: 0.06,
    vfx: ['slash-heavy'],
    sfx: 'heavy',
    gestures: ['thrust'],
    note: '无霸体，前摇 0.20s 可被打断。',
  },

  chargedHeavy: {
    id: 'chargedHeavy',
    name: '蓄力重击',
    type: 'heavy',
    charge: {
      pose: 'cHold',
      min: 0.3,
      max: 1.6,
      fullAt: 1.0,
      label: '蓄力',
      rootMotion: [{ t: 0, y: 0 }, { t: 0.99, y: 10 }],
    },
    release: {
      duration: 0.62,
      keyframes: [
        { t: 0, pose: 'cHold' },
        { t: 0.12, pose: 'cRelease' },
        { t: 0.32, pose: 'cFollow' },
        { t: 0.62, pose: 'ready' },
      ],
      hitboxes: [
        {
          start: 0.1,
          end: 0.34,
          damage: 34,
          knockback: 220,
          rect: { x: 18, y: -150, w: 170, h: 90 },
          fullMultiplier: 1.8,
          fullKnockup: true,
        },
      ],
      cancel: { start: 0.36, end: 0.62, into: ['dodge', 'jump'] },
      rootMotion: [
        { t: 0, x: 0, y: 10 },
        { t: 0.12, x: 26, y: 6 },
        { t: 0.62, x: 26, y: 0 },
      ],
      hitstop: 0.07,
      vfx: ['slash-charged'],
      sfx: 'charged-release',
      gestures: ['x'],
    },
    previewCharge: 1.0,
    loop: false,
    note: '按住蓄力（下蹲），松开即向前突刺；0.3~1.6s 内释放，≥1.0s 为蓄满（伤害 ×1.8 + 击飞）；预览按蓄力 1.0s 演示。',
  },

  drink: {
    id: 'drink',
    name: '喝药（回血）',
    type: 'item',
    duration: 1.05,
    loop: false,
    keyframes: [
      { t: 0, pose: 'ready' },
      { t: 0.16, pose: 'itemReach' },
      { t: 0.4, pose: 'drinkRaise' },
      { t: 0.58, pose: 'drinkSip' },
      { t: 0.78, pose: 'drinkTilt' },
      { t: 0.92, pose: 'itemReach' },
      { t: 1.05, pose: 'ready' },
    ],
    /** 消耗品表现（预览按此绘制道具与生效事件；游戏循环读取 heal.amount/at 做回血结算） */
    use: {
      item: 'potion',
      hand: 'handF',
      show: [0.14, 0.94],
      tilt: [
        { t: 0.14, a: 8 },
        { t: 0.4, a: -4 },
        { t: 0.58, a: -34 },
        { t: 0.78, a: -52 },
        { t: 0.92, a: 6 },
        { t: 1.05, a: 0 },
      ],
      heal: { at: 0.64, amount: 30 },
    },
    cancel: { start: 0.92, end: 1.05, into: ['attack1', 'dodge', 'jump'] },
    note: '喝药回血：取药瓶 → 举到嘴边仰头饮下 → 收回；0.64s 回复 30 生命；0.92s 起可取消。',
  },

  molotov: {
    id: 'molotov',
    name: '丢燃烧瓶（持续火区）',
    type: 'item',
    duration: 0.95,
    loop: false,
    keyframes: [
      { t: 0, pose: 'ready' },
      { t: 0.16, pose: 'itemReach' },
      { t: 0.36, pose: 'moltWind' },
      { t: 0.46, pose: 'moltThrow' },
      { t: 0.58, pose: 'moltFollow' },
      { t: 0.78, pose: 'ready' },
      { t: 0.95, pose: 'ready' },
    ],
    /** 消耗品表现：throw 掷出（距离/抛物线高度/飞行时间，单位与判定框一致）+ fire 落点持续火区 */
    use: {
      item: 'molotov',
      hand: 'handF',
      show: [0.14, 0.46],
      tilt: [
        { t: 0.14, a: 8 },
        { t: 0.36, a: -14 },
        { t: 0.46, a: 36 },
        { t: 0.95, a: 0 },
      ],
      throw: { at: 0.46, distance: 120, arc: 80, flight: 0.42 },
      fire: { radius: 55, duration: 4.0, interval: 0.5, damage: 5 },
    },
    cancel: { start: 0.78, end: 0.95, into: ['attack1', 'dodge', 'jump'] },
    note: '丢燃烧瓶：取瓶 → 后引蓄势 → 甩臂掷出（0.46s）→ 收势；0.88s 落地，落点持续燃烧 4s（每 0.5s 5 伤害）。',
  },
};

/** 预览页的动作顺序 */
export const HERO_MOVE_ORDER = [
  'idle',
  'run',
  'dodge',
  'attack1',
  'attack2',
  'attack3',
  'execute',
  'jump',
  'airLight1',
  'airLight2',
  'jumpSlash',
  'heavy',
  'chargedHeavy',
  'hurt',
  'drink',
  'molotov',
  'defeat',
];
