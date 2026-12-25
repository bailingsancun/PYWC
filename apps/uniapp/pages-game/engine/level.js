/**
 * 实现功能：横版动作游戏关卡《黄河渡口 · 追逐战》的地形与节奏数据
 * 地图机制（三种地形）：
 *   - 坑洞：地面上断开的凹坑（GAPS），落下去受 20 伤害并被弹回最近的安全地面；跳跃越过；
 *   - 障碍：拒马（OBSTACLES），实体方块，只能跳跃越过（也可跳上去站立）；
 *   - 楼台：高台（PLATFORMS，顶面高 PLATFORM_TOP=215 单位），下方可穿行、跳跃后落在上表面行走。
 * 世界坐标：x 向右（单位同 config.js），y 向上、地面 y=0。
 * 关卡节奏：教程（0–800）→ 追逐 1（800–1500）→ 小兵战 1（1500–2280）→ 追逐 2（2280–3000）
 *          → 小兵战 2（3000–3780）→ 追逐 3（3780–4300）→ Boss 战（4300–5080）→ 尽头（主角至 5150）。
 * v1.1 地图调整：坑洞加宽（140–160，原 60–65）；拒马抬高到约 1 个身位（196–208，原 62–66，需蹬墙跳或精准跳上）；
 *              楼台顶面抬高到 224（原 215）；跳跃最高点降到约 232（原 243）。
 */

export const GROUND_MIN = -640;
export const GROUND_MAX = 6000;

/** 坑洞（世界 x 区间，无地面） */
export const PITS = [
  { x1: 460, x2: 600, name: '教程坑洞' },
  { x1: 1110, x2: 1250, name: '追逐坑洞一' },
  { x1: 1480, x2: 1560, name: '第一阵陷阱坑' },
  { x1: 2385, x2: 2545, name: '追逐坑洞二' },
  { x1: 3030, x2: 3098, name: '第二阵陷阱坑' },
  { x1: 3806, x2: 3946, name: '决战前坑洞' },
  { x1: 4220, x2: 4300, name: '决战陷阱坑' },
];

/** 由 GROUND_MIN..GROUND_MAX 减去坑洞，得到可行走地面段 */
export function buildGroundSegments() {
  const segments = [];
  let cursor = GROUND_MIN;
  for (const pit of PITS) {
    if (pit.x1 > cursor) segments.push({ x1: cursor, x2: pit.x1, top: 0, kind: 'ground' });
    cursor = Math.max(cursor, pit.x2);
  }
  if (cursor < GROUND_MAX) segments.push({ x1: cursor, x2: GROUND_MAX, top: 0, kind: 'ground' });
  return segments;
}

/** 拒马障碍（实体方块：挡路，可跳上顶部） */
export const OBSTACLES = [
  { x1: 190, x2: 245, top: 196, name: '教程拒马' },
  { x1: 850, x2: 906, top: 204, name: '追逐拒马一' },
  // —— 战斗场景陷阱：矮拒马（顶面 120，小兵/Boss 会翻越，主角可跳上/跳过/蹬墙） ——
  { x1: 1800, x2: 1860, top: 120, name: '第一阵矮拒马', art: 'barricadeLow' },
  { x1: 2660, x2: 2716, top: 208, name: '追逐拒马二' },
  { x1: 3440, x2: 3500, top: 120, name: '第二阵矮拒马', art: 'barricadeLow' },
  { x1: 5080, x2: 5140, top: 120, name: '决战矮拒马', art: 'barricadeLow' },
];

/** 楼台平台：单向平台（只在下落时从上方站住），顶面统一高 224 单位 */
export const PLATFORM_TOP = 224;
export const PLATFORM_WIDTH = 190;
export const PLATFORM_CENTERS = [695, 1380, 1695, 2088, 2860, 3195, 3595, 4055, 4500, 4860];
export const PLATFORMS = PLATFORM_CENTERS.map((center) => ({
  center,
  x1: center - PLATFORM_WIDTH / 2,
  x2: center + PLATFORM_WIDTH / 2,
  top: PLATFORM_TOP,
  kind: 'platform',
}));

/** 小兵波次里的出生点（L=场地左边缘内侧，R=右边缘内侧） */
export const ARENAS = [
  {
    id: 'arena1',
    title: '小兵来袭',
    subtitle: '第一阵',
    x1: 1500,
    x2: 2280,
    center: 1890,
    boss: false,
    waves: [
      [ { side: 'L' }, { side: 'R' } ],
      [ { side: 'L' }, { side: 'R' }, { side: 'R' } ],
    ],
    clearText: '第一阵已破',
    clearSub: '继续向右 · 追上徐鸿儒',
  },
  {
    id: 'arena2',
    title: '小兵阻击',
    subtitle: '第二阵',
    x1: 3000,
    x2: 3780,
    center: 3390,
    boss: false,
    waves: [
      [ { side: 'L' }, { side: 'R' }, { side: 'R' } ],
      [ { side: 'L' }, { side: 'L' }, { side: 'R' } ],
    ],
    clearText: '第二阵已破',
    clearSub: '前方妖气弥漫 · 决战将至',
  },
  {
    id: 'boss',
    title: '决战',
    subtitle: '徐鸿儒',
    x1: 4300,
    x2: 5080,
    center: 4690,
    boss: true,
    bossSpawnX: 5000,
    waves: [],
    clearText: '徐鸿儒 伏诛',
    clearSub: '身入影幕 · 一刃断影',
  },
];

/** 主角可活动范围（世界 x） */
export const HERO_START_X = 0;
export const HERO_MIN_X = -40;
export const HERO_MAX_X = 5150;

/** 画面可见半宽（世界单位）：1600 / 1.4 / 2 ≈ 571.4 */
const VIEW_HALF_W = 1600 / 1.4 / 2;

/** 进入战斗后场地内主角可活动的左右边界（中心点）；宽场地（Boss 战）再收进画面内，主角不会走出屏幕 */
export const arenaHeroBounds = (arena) => ({
  min: Math.max(arena.x1 + 34, arena.center - (VIEW_HALF_W - 38)),
  max: Math.min(arena.x2 - 34, arena.center + (VIEW_HALF_W - 38)),
});
/** 小兵出生点：从场地左右两侧冲入（略微在场地界限之外） */
export const arenaSpawnX = (arena, side) => (side === 'L' ? arena.x1 - 72 : arena.x2 + 72);
/** 小兵 / Boss 可活动边界（含出生缓冲带，并保证在画面内） */
export const arenaEnemyBounds = (arena) => ({
  min: Math.max(arena.x1 - 112, arena.center - (VIEW_HALF_W - 62)),
  max: Math.min(arena.x2 + 112, arena.center + (VIEW_HALF_W - 62)),
});

/** 场地两旁的背景装饰（军旗 / 军帐 / 城楼） */
export const WORLD_DECOR = [
  // 起点与教程区
  { img: 'tent', x: 85, width: 118, alpha: 0.92 },
  { img: 'banner', x: 150, width: 40, alpha: 0.95 },
  // 两个小兵战场的旗帜与军帐（画在角色与地形之后、平台之前；置于场地边界外，不挡战斗区）
  { img: 'banner', x: 1446, width: 44, alpha: 0.96 },
  { img: 'tent', x: 1326, width: 118, alpha: 0.9 },
  { img: 'tent', x: 2454, width: 118, alpha: 0.9 },
  { img: 'banner', x: 2334, width: 44, alpha: 0.96 },
  { img: 'banner', x: 2946, width: 44, alpha: 0.96 },
  { img: 'tent', x: 2826, width: 118, alpha: 0.9 },
  { img: 'tent', x: 3954, width: 118, alpha: 0.9 },
  { img: 'banner', x: 3834, width: 44, alpha: 0.96 },
  // Boss 战场
  { img: 'banner', x: 4246, width: 46, alpha: 0.96 },
  { img: 'tent', x: 4128, width: 122, alpha: 0.88 },
  { img: 'banner', x: 5134, width: 46, alpha: 0.96 },
  { img: 'tent', x: 5240, width: 122, alpha: 0.88 },
  // 尽头城楼（Boss 伏诛后镜头跟随主角时可瞥见）
  { img: 'citywall', x: 5540, width: 520, alpha: 0.95 },
  { img: 'banner', x: 5310, width: 46, alpha: 0.96 },
  { img: 'banner', x: 5800, width: 46, alpha: 0.96 },
];

/** 教程提示牌（世界坐标 x、文字中心高度 y、主文字与副文字） */
export const HINTS = [
  { x: 48, y: 250, text: 'A / D 移动', sub: '← / → 亦可', maxX: 120 },
  { x: 165, y: 250, text: '空格 跳跃 · 蹬墙跳', sub: '空中贴住拒马再按空格 = 再跳一次', maxX: 260 },
  { x: 430, y: 250, text: '坑洞', sub: '宽 140 · 坠落 -20 生命并弹回', maxX: 530 },
  { x: 695, y: 390, text: '楼 台', sub: '下方可穿行 · 跃上后可站立', maxX: 800 },
  { x: 820, y: 250, text: 'J 攻击', sub: '地面三段 · 空中两段轻击（滞空 · 每次跳跃一轮）', maxX: 900 },
  { x: 1000, y: 250, text: '跳跃取消 / 蹬墙跳', sub: '地面出招可空格取消；撞拒马后再按空格蹬墙', maxX: 1100 },
  { x: 1130, y: 250, text: 'K 闪避 · 体力', sub: '消耗 40 体力（上限 120）· 空中每次跳跃一次', maxX: 1230 },
  { x: 1320, y: 250, text: 'L 蓄力冲刺 / 空中跳劈', sub: '蓄力越久冲得越远（最远 280）· 沿途伤敌；空中跳劈直落', maxX: 1370 },
  { x: 1380, y: 390, text: '楼 台', sub: '可借高台避锋 · 下方可穿行', maxX: 1485 },
  { x: 1465, y: 250, text: 'U 药 · I 燃烧瓶 · E 处决', sub: '火区与点燃也伤自己 · 血量低于 1/4 时按 E 秒杀', maxX: 1520 },
];

/** 场景远景视差层（x 为层坐标，按 p 与镜头视差换算；width 为世界单位） */
export const PARALLAX_LAYERS = [
  {
    p: 0.14,
    items: [
      { img: 'cloud', x: -260, y: 130, width: 420, alpha: 0.2 },
      { img: 'cloud', x: 80, y: 210, width: 320, alpha: 0.16 },
      { img: 'cloud', x: 360, y: 150, width: 460, alpha: 0.2 },
      { img: 'cloud', x: 760, y: 230, width: 340, alpha: 0.15 },
      { img: 'cloud', x: 1020, y: 120, width: 430, alpha: 0.18 },
      { img: 'cloud', x: 1360, y: 200, width: 380, alpha: 0.16 },
      { img: 'cloud', x: 1680, y: 140, width: 420, alpha: 0.18 },
    ],
  },
  {
    p: 0.28,
    items: [
      { img: 'citywall', x: -420, y: 0, width: 430, alpha: 0.16 },
      { img: 'citywall', x: 260, y: 0, width: 500, alpha: 0.2 },
      { img: 'citywall', x: 980, y: 0, width: 440, alpha: 0.16 },
      { img: 'citywall', x: 1260, y: 0, width: 520, alpha: 0.2 },
      { img: 'citywall', x: 1900, y: 0, width: 440, alpha: 0.16 },
      { img: 'citywall', x: 2260, y: 0, width: 520, alpha: 0.2 },
      { img: 'citywall', x: 2760, y: 0, width: 480, alpha: 0.16 },
    ],
  },
  {
    p: 0.42,
    items: [
      { img: 'hill', x: -500, y: 0, width: 420, alpha: 0.26 },
      { img: 'hill', x: -100, y: 0, width: 360, alpha: 0.32 },
      { img: 'hill', x: 380, y: 0, width: 400, alpha: 0.26 },
      { img: 'hill', x: 860, y: 0, width: 380, alpha: 0.3 },
      { img: 'hill', x: 1320, y: 0, width: 400, alpha: 0.26 },
      { img: 'hill', x: 1780, y: 0, width: 360, alpha: 0.3 },
      { img: 'hill', x: 2240, y: 0, width: 420, alpha: 0.26 },
      { img: 'hill', x: 2700, y: 0, width: 380, alpha: 0.3 },
      { img: 'hill', x: 3160, y: 0, width: 400, alpha: 0.26 },
      { img: 'hill', x: 3600, y: 0, width: 360, alpha: 0.3 },
    ],
  },
  {
    p: 0.66,
    items: [
      { img: 'pine', x: -460, y: 0, width: 190, alpha: 0.34 },
      { img: 'pine', x: 120, y: 0, width: 150, alpha: 0.3 },
      { img: 'pine', x: 600, y: 0, width: 210, alpha: 0.34 },
      { img: 'pine', x: 760, y: 0, width: 160, alpha: 0.28 },
      { img: 'pine', x: 1130, y: 0, width: 200, alpha: 0.32 },
      { img: 'pine', x: 1520, y: 0, width: 170, alpha: 0.3 },
      { img: 'pine', x: 1900, y: 0, width: 210, alpha: 0.34 },
      { img: 'pine', x: 2350, y: 0, width: 160, alpha: 0.28 },
      { img: 'pine', x: 2520, y: 0, width: 200, alpha: 0.32 },
      { img: 'pine', x: 2900, y: 0, width: 170, alpha: 0.3 },
      { img: 'pine', x: 3330, y: 0, width: 210, alpha: 0.34 },
      { img: 'pine', x: 3700, y: 0, width: 160, alpha: 0.28 },
      { img: 'pine', x: 3950, y: 0, width: 200, alpha: 0.32 },
      { img: 'pine', x: 4250, y: 0, width: 170, alpha: 0.3 },
    ],
  },
];

/** 关卡节奏文本（过场横幅） */
export const STORY = {
  chase1X: 800,
  chase1: { text: '追 逐 徐 鸿 儒', sub: '轻功疾行 · 越过坑洞与拒马' },
  chase2: { text: '继 续 追 击', sub: '徐鸿儒就在前方' },
  chase3: { text: '决 战 将 至', sub: '妖气弥漫 · 小心脚下' },
};
