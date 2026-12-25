/**
 * 实现功能：横版动作游戏《身入影幕 · 决战》的全局常量与数值表
 * 约定：
 *   - 游戏逻辑坐标以「游戏单位」计（角色标准身高 200 单位），y 轴向上为正、脚底为 0；
 *   - 渲染用 PPU（pixels per unit）换算到 1600×900 逻辑画布；地面线在屏幕 y=GROUND_SCREEN_Y；
 *   - 所有角色判定框（moveset rect）以脚底中心为原点、面朝方向为 +x、y 向上为负（与渲染数据一致）。
 */

export const VIEW_W = 1600;
export const VIEW_H = 900;
/** 1 游戏单位 = 多少逻辑画布像素 */
export const PPU = 1.4;
/** 地面线在逻辑画布上的 y（地面 y=0 处） */
export const GROUND_SCREEN_Y = 700;

/* ------------------------------ 物理 ------------------------------ */
export const GRAVITY = 2400; // 单位/秒²
export const JUMP_SPEED = 1056; // 起跳初速度（最高约 232 单位；较 v1 的 243 降低，楼台抬高后仍可跃上）
export const JUMP_BUFFER = 0.18; // 落地前的跳跃输入缓冲（秒）
export const AIR_SPEED = 240; // 空中水平操控速度
export const PIT_FALL_Y = -55; // 落到该高度以下判定坠坑
export const PIT_DAMAGE = 20;
/** 蹬墙跳（空中贴住障碍物侧面时再按空格 = 再跳一次）：垂直初速与起跳相同、离墙水平推速与强制离墙锁定时间 */
export const WALL_JUMP_SPEED = 1060;
export const WALL_JUMP_PUSH = 180;
export const WALL_JUMP_LOCK = 0.12;
/** 空中重击（跳劈）的直落下坠速度（v1.2 加快：620 → 1100） */
export const AIR_HEAVY_PLUNGE = 1100;
/** 体力：连续闪避限制（每次闪避消耗 40；上限 120；停手 0.4s 后每秒回复 34） */
export const STAMINA = {
  max: 120,
  dodgeCost: 40,
  regenPerSec: 34,
  regenDelay: 0.4,
};
/**
 * 蓄力冲刺（替代原蓄力重击的位移方式；动作资源不变）：
 * 按住 L ≥ minHold 松开进入冲刺；位移 = minDistance + (maxDistance-minDistance) × dashPower，
 * dashPower 按 (蓄力时长-minHold)/(fullAt-minHold) 归一化；最远 280 = 闪避 180 + 半个身位 100。
 */
export const CHARGE_DASH = {
  minHold: 0.16,
  fullAt: 1.0,
  minDistance: 130,
  maxDistance: 280,
  duration: 0.2,
  damage: 34,
  fullMultiplier: 1.8,
  knockback: 220,
  hitstop: 0.07,
};
/** 点燃（火区接触附加的持续伤害）：单层状态，长时间接触只刷新剩余时间不叠加 */
export const BURN = {
  duration: 3.0,
  tickInterval: 0.5,
  firstTick: 0.4,
  damage: 3,
};

/* ------------------------------ 主角 ------------------------------ */
export const HERO = {
  maxHp: 120,
  width: 42,
  height: 190,
  runSpeed: 260,
  halfWidth: 18,
  /** 使用道具上限（每次开局） */
  potionMax: 3,
  molotovMax: 2,
  potionHeal: 30,
  /** 受伤后无敌帧 */
  hurtIframe: 0.85,
};

/* ------------------------------ 小兵 ------------------------------ */
export const SOLDIER = {
  maxHp: 55,
  width: 40,
  height: 182,
  halfWidth: 18,
  speed: 138,
  attackRange: 98,
  attackCooldown: 1.05,
  knockbackScale: 1.6,
  executeRange: 100,
};

/* ------------------------------ Boss 徐鸿儒 ------------------------------ */
export const BOSS = {
  maxHp: 840,
  width: 64,
  height: 202,
  halfWidth: 28,
  walkSpeed: 132,
  walkSpeedPhase2: 156,
  phase2At: 0.6, // 血量 ≤60% 进入第二阶段
  executeRange: 150,
  knockbackScale: 0.45,
  /** 行为冷却倍率（二阶段 ×0.8） */
  cooldownPhase2: 0.8,
  /** 死亡到结算的时长 */
  victoryDelay: 2.0,
  /** 二阶段「妖法 · 召阴兵」：同场召唤小兵上限与落点偏移（相对场地中心） */
  summonMax: 3,
  summonOffset: 300,
};

/* ------------------------------ 处决规则 ------------------------------ */
/** 敌人血量低于最大生命的 1/4 即可处决秒杀 */
export const EXECUTE_RATIO = 0.25;

/* ------------------------------ 火焰区（燃烧瓶） ------------------------------ */
export const FIRE = {
  radius: 55,
  duration: 4.0,
  interval: 0.5,
  damage: 5,
  /** 火焰伤害的垂直范围（单位，脚底以上） */
  height: 110,
};

/* ------------------------------ 键位（键盘 IO） ------------------------------ */
export const KEY_BINDINGS = {
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  jump: ['Space', 'KeyW', 'ArrowUp'],
  attack: ['KeyJ'],
  dodge: ['KeyK'],
  heavy: ['KeyL'],
  potion: ['KeyU'],
  molotov: ['KeyI'],
  execute: ['KeyE'],
  pause: ['Escape', 'KeyP'],
};

/** 所有会被游戏消费、需要 preventDefault 的键 */
export const GAME_CODES = new Set(Object.values(KEY_BINDINGS).flat());

/** 给界面/数值表面板展示的键位说明 */
export const CONTROL_HINTS = [
  { keys: 'A / D', label: '移动' },
  { keys: '空格', label: '跳跃 / 贴障碍再按 = 蹬墙跳' },
  { keys: 'J', label: '攻击（地面三段 / 空中两段）' },
  { keys: 'K', label: '闪避（耗 40 体力 · 空中一次）' },
  { keys: 'L', label: '重击 / 蓄力冲刺 / 空中跳劈' },
  { keys: 'U', label: '喝药回血 +30' },
  { keys: 'I', label: '丢燃烧瓶' },
  { keys: 'E', label: '处决（敌人血量低于 1/4）' },
  { keys: 'Esc', label: '暂停' },
];

export const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
export const sign = (n) => (n > 0 ? 1 : n < 0 ? -1 : 0);
export const lerp = (a, b, t) => a + (b - a) * t;
