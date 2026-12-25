/**
 * 实现功能：横版动作游戏《身入影幕 · 决战》的游戏引擎（逻辑 + Canvas 渲染）
 * 结构：
 *   - 流程：教程（探索）→ 追逐 1 → 小兵战 1 → 追逐 2 → 小兵战 2 → 追逐 3 → Boss 战 → 胜利
 *   - 镜头：非战斗时主角固定在屏幕中心、世界随主角移动；进入战斗后地图固定，主角在场地内移动；
 *           战斗结束（含 Boss 伏诛）后立即恢复跟随镜头。
 *   - 地形：坑洞（坠落 -20 并弹回）、拒马（实体障碍，仅可跳过/跳上）、楼台（单向高台，下方可穿过、上方可站立）。
 *   - 战斗：主角连段/跳劈/重击/蓄力/闪避残影/喝药/燃烧瓶/处决；小兵两阵共 11 人（第一阵 5、第二阵 6，分波从左右两侧冲上）；
 *           Boss 徐鸿儒两阶段（60% 血进入二阶段），血量低于 1/4 可处决秒杀。
 *   - 表现：皮影 canvas 渲染、视差背景、粒子和飘字、HUD（左上主角状态、正上方 Boss 血条、小兵头顶血条）。
 * 对外：createGame(...) → engine；engine.startRun() / retry() / pause() / resume() / destroy() / 调试方法。
 */
import { createFighter } from './fighter.js';
import { HERO_POSES } from './heroPoses.js';
import { HERO_MOVESET } from './moveset.js';
import { SOLDIER_POSES } from './soldierPoses.js';
import { SOLDIER_MOVESET } from './soldierMoveset.js';
import { BOSS_POSES } from './bossPoses.js';
import { BOSS_MOVESET } from './bossMoveset.js';
import * as C from './config.js';
import * as L from './level.js';
import { loadGameAssets } from './assets.js';

const TAU = Math.PI * 2;
const { clamp, sign, lerp } = C;

/* ===== 小程序适配层（Canvas 2D / 无 DOM；键盘改为页面触屏按键调用 debugKeyDown/debugKeyUp） ===== */
const nowMs = () => Date.now();
const rafHost = { canvas: null };
const requestFrame = (cb) => {
  const c = rafHost.canvas;
  if (c && typeof c.requestAnimationFrame === 'function') return c.requestAnimationFrame(cb);
  return setTimeout(() => cb(nowMs()), 16);
};
const cancelFrame = (id) => {
  const c = rafHost.canvas;
  if (c && typeof c.cancelAnimationFrame === 'function') return c.cancelAnimationFrame(id);
  return clearTimeout(id);
};
const getDpr = () => 1.5;

function pathRoundRect(c, x, y, w, h, r) {
  let rr = Array.isArray(r) ? (r[0] || 0) : (Number(r) || 0);
  rr = Math.min(Math.abs(rr), Math.abs(w) / 2, Math.abs(h) / 2);
  c.moveTo(x + rr, y);
  c.arcTo(x + w, y, x + w, y + h, rr);
  c.arcTo(x + w, y + h, x, y + h, rr);
  c.arcTo(x, y + h, x, y, rr);
  c.arcTo(x, y, x + w, y, rr);
  c.closePath();
}
function pathEllipse(c, x, y, rx, ry, rotation = 0, start = 0, end = TAU, ccw = false) {
  c.save();
  c.translate(x, y);
  if (rotation) c.rotate(rotation);
  const ratio = rx ? ry / rx : 1;
  c.scale(1, ratio);
  c.arc(0, 0, Math.abs(rx), start, end, ccw);
  c.restore();
}
const __iw = (img) => (img && (img.naturalWidth || img.width || img.__w || 0)) || 0;
const __ih = (img) => (img && (img.naturalHeight || img.height || img.__h || 0)) || 0;
const makeOffscreen = (width, height) => {
  try {
    if (typeof wx !== 'undefined' && typeof wx.createOffscreenCanvas === 'function') {
      const node = wx.createOffscreenCanvas({ type: '2d', width, height });
      if (node && typeof node.getContext === 'function') return node;
    }
  } catch (error) { /* ignore */ }
  return null;
};
function ensureCanvasPolyfills(ctx) {
  if (!ctx) return;
  if (typeof ctx.roundRect !== 'function') {
    ctx.roundRect = function roundRect(x, y, w, h, r) {
      let rr = Array.isArray(r) ? (r[0] || 0) : (Number(r) || 0);
      rr = Math.min(Math.abs(rr), Math.abs(w) / 2, Math.abs(h) / 2);
      this.moveTo(x + rr, y);
      this.arcTo(x + w, y, x + w, y + h, rr);
      this.arcTo(x + w, y + h, x, y + h, rr);
      this.arcTo(x, y + h, x, y, rr);
      this.arcTo(x, y, x + w, y, rr);
      this.closePath();
      return this;
    };
  }
  if (typeof ctx.ellipse !== 'function') {
    ctx.ellipse = function ellipse(x, y, rx, ry, rotation = 0, start = 0, end = TAU, ccw = false) {
      this.save();
      this.translate(x, y);
      if (rotation) this.rotate(rotation);
      const ratio = rx ? ry / rx : 1;
      this.scale(1, ratio);
      this.arc(0, 0, Math.abs(rx), start, end, ccw);
      this.restore();
      return this;
    };
  }
}

const SPARK_PALETTE = ['#ffe2a8', '#ffb347', '#ff6a2a', '#ff3b1f', '#d92b12'];
const GOLD_PALETTE = ['#fff3cc', '#f7d67e', '#e8a63c', '#c07a22', '#8a5214'];
const SILVER_PALETTE = ['#f7faff', '#d3dce6', '#a8b4c0', '#7c8794'];
const GREEN_PALETTE = ['#e2ffe9', '#9af2b2', '#4fbf72', '#2f9c54'];
const DUST_PALETTE = ['#8a6840', '#6a4c2c', '#4a3320', '#2e2012'];
const RED_PALETTE = ['#ffd8c2', '#ff8a62', '#e8402a', '#a81c16'];

/** 矩形重叠 */
const overlap = (a, b) => a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1;

/** 把 moveset 的判定框（脚底原点、面朝 +x、y 向下为负）换算成世界 AABB */
function hitRectToWorld(x, y, effFacing, rect) {
  const x1 = effFacing >= 0 ? x + rect.x : x - (rect.x + rect.w);
  const top = y - rect.y;
  const bottom = y - (rect.y + rect.h);
  return { x1, x2: x1 + rect.w, y1: Math.min(top, bottom), y2: Math.max(top, bottom) };
}

/** 确定性伪随机（装饰用） */
const hash01 = (n) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/** 给图片对象分配稳定 id（用于绘制缓存键） */
const imageIds = new WeakMap();
let imageSeq = 0;
const imageId = (img) => {
  let id = imageIds.get(img);
  if (!id) {
    id = ++imageSeq;
    imageIds.set(img, id);
  }
  return id;
};

/** 倾斜曲线采样（道具手持倾角） */
function tiltAt(kfs, t) {
  if (!kfs || !kfs.length) return 0;
  if (t <= kfs[0].t) return kfs[0].a;
  for (let i = 0; i < kfs.length - 1; i += 1) {
    if (t >= kfs[i].t && t <= kfs[i + 1].t) {
      const k = (t - kfs[i].t) / Math.max(1e-6, kfs[i + 1].t - kfs[i].t);
      return kfs[i].a + (kfs[i + 1].a - kfs[i].a) * k;
    }
  }
  return kfs[kfs.length - 1].a;
}

const ITEM_VIEW = {
  potion: { w: 44, h: 76, hand: [20, 55] },
  molotov: { w: 46, h: 88, hand: [20, 55] },
};
export const ITEM_SCALE = 1.4;

export class GameEngine {
  constructor({ canvas, assets, onStatus, onPause, onAfterRender }) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    rafHost.canvas = canvas;
    ensureCanvasPolyfills(this.ctx);
    this.assets = assets;
    this.onStatus = onStatus || (() => {});
    this.onPause = onPause || (() => {});
    /** 每帧渲染完成后的回调（页面用来在游戏画布上直接绘制触屏按键） */
    this.onAfterRender = typeof onAfterRender === 'function' ? onAfterRender : null;
    this.status = 'loading';
    this.paused = false;
    this.time = 0;
    this.runTime = 0;
    this.cameraX = L.HERO_START_X;
    /** 镜头平滑平移：{ t, dur, from, to }（to=null 表示平滑跟随 hero.x） */
    this.cameraPan = null;
    this.dpr = getDpr();
    this.shake = 0;
    this.flash = 0;
    this.hitstop = 0;
    this.slowmo = 0;
    this.cinematicTimer = 0;

    this.soldiers = [];
    this.soldierPool = [];
    this.boss = null;
    this.hero = null;
    this.bossArenaIndex = 2;
    this.arenas = L.ARENAS.map((a) => ({ ...a, triggered: false, cleared: false }));
    this.battle = null;
    this.checkpoint = { x: L.HERO_START_X, arenaIndex: null };
    this.bossVictoryTimer = 0;
    this.story = { chase1: false };

    this.ghosts = [];
    this.fires = [];
    this.throwables = [];
    this.projectiles = [];
    this.particles = [];
    this.texts = [];
    this.banner = null;
    this.stats = this.freshStats();

    this.keys = new Set();
    this.pressed = new Set();
    this.uidSeq = 100;
    this.raf = 0;
    this.lastTs = 0;
    this.destroyed = false;
    /** 静态图片的预缩放缓存（按 dpr 精确到设备像素，避免每帧缩放 1MB 级大图） */
    this._imgCache = new Map();

    this.mount = null;

    this.surfaces = [
      ...L.buildGroundSegments(),
      ...L.PLATFORMS,
      ...L.OBSTACLES.map((o) => ({ x1: o.x1, x2: o.x2, top: o.top, kind: 'obstacle' })),
    ];

    this.onKeyDown = this.handleKeyDown.bind(this);
    this.onKeyUp = this.handleKeyUp.bind(this);
    this.onBlur = () => {
      this.keys.clear();
      this.pressed.clear();
    };
  }

  freshStats() {
    return { damageDealt: 0, damageTaken: 0, kills: 0, executions: 0, potionsUsed: 0, molotovsUsed: 0, falls: 0 };
  }

  /** 异步装配角色 rig（主角 / 小兵池 / Boss） */
  async init() {
    const { characters } = this.assets;
    this.hero = await createFighter({
      kind: 'hero',
      manifest: characters.hero.manifest,
      baseUrl: characters.hero.baseUrl,
      resolveSrc: characters.hero.resolveSrc,
      poses: HERO_POSES,
      moveset: HERO_MOVESET,
      mount: this.mount,
      canvas: this.canvas,
    });
    this.hero.kind = 'hero';
    this.hero.uid = 1;
    this.hero.halfWidth = C.HERO.halfWidth;
    this.hero.height = C.HERO.height;

    this.boss = await createFighter({
      kind: 'boss',
      manifest: characters.boss.manifest,
      baseUrl: characters.boss.baseUrl,
      poses: BOSS_POSES,
      moveset: BOSS_MOVESET,
      mount: this.mount,
      canvas: this.canvas,
    });
    this.boss.kind = 'boss';
    this.boss.uid = 2;
    this.boss.halfWidth = C.BOSS.halfWidth;
    this.boss.height = C.BOSS.height;

    for (let i = 0; i < 8; i += 1) {
      const s = await createFighter({
        kind: 'soldier',
        manifest: characters.soldier.manifest,
        baseUrl: characters.soldier.baseUrl,
        poses: SOLDIER_POSES,
        moveset: SOLDIER_MOVESET,
        mount: this.mount,
      canvas: this.canvas,
      });
      s.kind = 'soldier';
      s.uid = this.uidSeq++;
      s.halfWidth = C.SOLDIER.halfWidth;
      s.height = C.SOLDIER.height;
      s.active = false;
      this.soldierPool.push(s);
    }

    this.resetHero(L.HERO_START_X);
    this.resetBossBase();
    this.arenas = L.ARENAS.map((a) => ({ ...a, triggered: false, cleared: false }));
    this.status = 'title';
    this.cameraX = this.hero.x;
    this.resizeCanvas();
    this.startLoop();
  }

  /* ================================================================== */
  /* 生命周期 / 输入 / 循环                                              */
  /* ================================================================== */

  resizeCanvas() {
    const dpr = getDpr();
    this.dpr = dpr;
    this.canvas.width = Math.round(C.VIEW_W * dpr);
    this.canvas.height = Math.round(C.VIEW_H * dpr);
    this._imgCache.clear();
  }

  /**
   * 取静态图片的缓存画布：按设备像素预缩放一次，之后每帧 1:1 绘制（高 DPI 下亦清晰）。
   * 用法：ctx.drawImage(this.cachedImage(img, w, h), x, y, w, h)（x/y/w/h 为逻辑画布坐标）。
   */
  cachedImage(img, w, h) {
    const ww = Math.max(1, Math.round(w * this.dpr));
    const hh = Math.max(1, Math.round(h * this.dpr));
    const key = `${imageId(img)}:${ww}x${hh}`;
    let canvas = this._imgCache.get(key);
    if (canvas) return canvas;
    canvas = makeOffscreen(ww, hh);
    if (!canvas) return img;
    try {
      const g = canvas.getContext('2d');
      g.imageSmoothingEnabled = true;
      try { g.imageSmoothingQuality = 'high'; } catch (error) { /* ignore */ }
      g.drawImage(img, 0, 0, ww, hh);
    } catch (error) {
      return img;
    }
    this._imgCache.set(key, canvas);
    return canvas;
  }

  handleKeyDown(e) {
    const code = e.code || e.key;
    // 暂停中也拦截游戏键的默认行为（如空格滚动页面 / 激活焦点按钮）
    if (C.GAME_CODES.has(code) && this.status === 'playing') e.preventDefault?.();
    if (this.status !== 'playing' || this.paused) return;
    this.keys.add(code);
    if (!e.repeat) this.pressed.add(code);
  }

  handleKeyUp(e) {
    const code = e.code || e.key;
    if (C.GAME_CODES.has(code) && this.status === 'playing') e.preventDefault?.();
    this.keys.delete(code);
  }

  /** 给调试/自动化用的合成按键 */
  debugKeyDown(code) {
    this.handleKeyDown({ code, repeat: false, preventDefault() {} });
  }

  debugKeyUp(code) {
    this.handleKeyUp({ code });
  }

  startLoop() {
    cancelFrame(this.raf);
    this.lastTs = nowMs();
    const frame = () => {
      if (this.destroyed) return;
      this.raf = requestFrame(frame);
      const now = nowMs();
      const dt = Math.min(0.05, Math.max(0, (now - this.lastTs) / 1000));
      this.lastTs = now;
      this.tick(dt);
    };
    this.raf = requestFrame(frame);
  }

  tick(dt) {
    if (this.status === 'playing' && !this.paused) {
      if (this.hitstop > 0) {
        this.hitstop = Math.max(0, this.hitstop - dt);
        this.shake = Math.max(0, this.shake - 70 * dt);
      } else {
        let scale = 1;
        if (this.slowmo > 0) {
          this.slowmo = Math.max(0, this.slowmo - dt);
          scale = 0.38;
        }
        const step = Math.min(0.033, dt * scale);
        this.update(step);
      }
    }
    this.render();
  }

  destroy() {
    this.destroyed = true;
    cancelFrame(this.raf);
    const fighters = [this.hero, this.boss, ...this.soldierPool].filter(Boolean);
    fighters.forEach((f) => { try { f.destroy(); } catch (error) { /* ignore */ } });
    if (this.mount && typeof this.mount.remove === 'function') this.mount.remove();
  }

  setStatus(status, extra = {}) {
    if (this.status === status) return;
    this.status = status;
    this.onStatus?.(status, extra);
  }

  pause() {
    if (this.status !== 'playing' || this.paused) return;
    this.paused = true;
    this.keys.clear();
    this.pressed.clear();
    this.onPause?.(true);
  }

  resume() {
    if (this.status !== 'playing' || !this.paused) return;
    this.paused = false;
    this.keys.clear();
    this.pressed.clear();
    this.lastTs = nowMs();
    this.onPause?.(false);
  }

  /* ================================================================== */
  /* 开局 / 重试                                                         */
  /* ================================================================== */

  resetBossBase() {
    const b = this.boss;
    b.active = false;
    b.dead = false;
    b.isExecuteTarget = false;
    b.hp = C.BOSS.maxHp;
    b.maxHp = C.BOSS.maxHp;
    b.phase = 1;
    b.phase2Started = false;
    b.x = L.ARENAS[2].bossSpawnX;
    b.y = 0;
    b.facing = -1;
    b.knx = 0;
    b.attackCD = 1;
    b.cooldowns = {};
    b.hitDone = new Set();
    b.attackUID = 0;
    b._pfx = { uid: 0, fired: new Set(), stream: new Map() };
    b.y = 0;
    b.deathTimer = 0;
    b.burnTime = 0;
    b.burnTick = 0;
    b.vault = null;
    b.animator.load('idle');
  }

  resetHero(x = L.HERO_START_X) {
    const hero = this.hero;
    hero.x = x;
    hero.y = 0;
    hero.vy = 0;
    hero.kvx = 0;
    hero.airVx = 0;
    hero.facing = 1;
    hero.onGround = true;
    hero.support = null;
    hero.jumpPhase = null;
    hero.chargeActive = false;
    hero.chargeTime = 0;
    hero.chargeReleasePower = 0;
    hero.chargeDashPower = 0;
    hero.chargeDash = null;
    hero.burnTime = 0;
    hero.burnTick = 0;
    hero.hp = C.HERO.maxHp;
    hero.maxHp = C.HERO.maxHp;
    hero.potions = C.HERO.potionMax;
    hero.molotovs = C.HERO.molotovMax;
    hero.invulnTimer = 0;
    hero.dead = false;
    hero.deathTimer = 0;
    hero.executeTarget = null;
    hero.executeHitDone = false;
    hero.potionHealDone = false;
    hero.throwDone = false;
    hero.hitDone = new Set();
    hero.attackUID = 0;
    hero.ghostAcc = 0;
    hero.footAcc = 0;
    hero.blinkTimer = 0;
    hero.jumpBuffer = 0;
    // 体力与空中资源（每次落地/起跳重置）
    hero.stamina = C.STAMINA.max;
    hero.staminaRegenDelay = 0;
    hero.staminaWarnTimer = 0;
    hero.airLightStage = 0;
    hero.airDodgeUsed = false;
    hero.airDodge = false;
    hero.wallJumpLeft = 1;
    hero.wallKickTimer = 0;
    hero.jumpSlashLanded = false;
    hero.lastSafe = { x, y: 0 };
    hero._pfx = { uid: 0, fired: new Set(), stream: new Map() };
    hero.animator.load('idle');
    hero.support = this.findHeroSupport(hero);
    if (!hero.support) {
      hero.y = 0;
      hero.support = this.findHeroSupport(hero);
    }
    if (hero.support) hero.lastSafe = { x, y: hero.y };
    hero.potions = Math.min(hero.potions, C.HERO.potionMax);
  }

  startRun() {
    this.hitstop = 0;
    this.slowmo = 0;
    this.shake = 0;
    this.flash = 0;
    this.cinematicTimer = 0;
    this.time = 0;
    this.runTime = 0;
    this.uidSeq = 100;
    this.stats = this.freshStats();
    this.soldiers.forEach((s) => {
      s.active = false;
      s.dead = false;
    });
    this.soldiers = [];
    this.soldierPool.forEach((s) => {
      s.active = false;
      s.dead = false;
      s.isExecuteTarget = false;
    });
    this.resetBossBase();
    this.resetHero(L.HERO_START_X);
    this.arenas = L.ARENAS.map((a) => ({ ...a, triggered: false, cleared: false }));
    this.battle = null;
    this.checkpoint = { x: L.HERO_START_X, arenaIndex: null };
    this.bossVictoryTimer = 0;
    this.bossArenaIndex = 2;
    this.story = { chase1: false };
    this.ghosts = [];
    this.fires = [];
    this.throwables = [];
    this.projectiles = [];
    this.particles = [];
    this.texts = [];
    this.banner = null;
    this.cameraX = this.hero.x;
    this.cameraPan = null;
    this.paused = false;
    this.keys.clear();
    this.pressed.clear();
    this.lastTs = nowMs();
    this.status = 'playing';
    this.onStatus?.('playing', { run: true });
    this.showBanner('身 入 影 幕', '踏影而行 · 追上徐鸿儒', 2.2, 'gold');
  }

  retry() {
    const cp = { ...this.checkpoint };
    this.hitstop = 0;
    this.slowmo = 0;
    this.shake = 0;
    this.flash = 0;
    this.cinematicTimer = 0;
    this.bossVictoryTimer = 0;
    this.banner = null;
    this.battle = null;
    this.soldiers.forEach((s) => {
      s.active = false;
      s.dead = false;
    });
    this.soldiers = [];
    this.soldierPool.forEach((s) => {
      s.active = false;
      s.dead = false;
      s.isExecuteTarget = false;
    });
    if (this.boss.active) this.resetBossBase();
    this.ghosts = [];
    this.fires = [];
    this.throwables = [];
    this.projectiles = [];
    this.particles = [];
    this.texts = [];
    let x = cp.x ?? L.HERO_START_X;
    if (cp.arenaIndex != null) {
      const arena = this.arenas[cp.arenaIndex];
      if (arena) {
        arena.cleared = false;
        arena.triggered = false;
        x = clamp(x, arena.x1 + 40, arena.x2 - 40);
      }
    }
    this.resetHero(x);
    this.resetBossBase();
    this.cameraX = this.hero.x;
    this.cameraPan = null;
    this.paused = false;
    this.keys.clear();
    this.pressed.clear();
    this.lastTs = nowMs();
    this.status = 'playing';
    this.onStatus?.('playing', { retry: true });
  }

  /* ================================================================== */
  /* 主更新                                                              */
  /* ================================================================== */

  update(dt) {
    this.time += dt;
    this.runTime += dt;
    if (this.banner) {
      this.banner.elapsed += dt;
      if (this.banner.elapsed >= this.banner.duration) this.banner = null;
    }
    if (this.cinematicTimer > 0) this.cinematicTimer = Math.max(0, this.cinematicTimer - dt);
    this.shake = Math.max(0, this.shake - 55 * dt);
    this.flash = Math.max(0, this.flash - 2.6 * dt);

    this.updateAfterimages(dt);
    this.updateThrowables(dt);
    this.updateFires(dt);
    this.updateBurns(dt);
    this.updateProjectiles(dt);
    this.updateParticles(dt);
    this.updateTexts(dt);

    if (this.hero.dead) {
      this.updateDeadHero(dt);
      this.updateCamera(dt);
      this.updateEndConditions(dt);
      this.pressed.clear();
      return;
    }

    this.updateHero(dt);
    this.updateBattle(dt);
    this.updateSoldiers(dt);
    this.updateBoss(dt);
    if (this.cinematicTimer <= 0) {
      this.resolveHeroAttacks();
      this.resolveEnemyAttacks();
    }
    this.updateCleanup();
    this.updateCamera(dt);
    this.updateEndConditions(dt);
    this.pressed.clear();
  }

  get arenaBattle() {
    return this.battle ? this.arenas[this.battle.arenaIndex] : null;
  }

  heroBounds() {
    const arena = this.arenaBattle;
    return arena ? L.arenaHeroBounds(arena) : { min: L.HERO_MIN_X, max: L.HERO_MAX_X };
  }

  enemyBoundsFor(arena) {
    return arena ? L.arenaEnemyBounds(arena) : { min: L.HERO_MIN_X, max: L.HERO_MAX_X };
  }

  /* ================================================================== */
  /* 主角                                                                */
  /* ================================================================== */

  sampleHeroInput() {
    const held = (name) => C.KEY_BINDINGS[name].some((c) => this.keys.has(c));
    const hit = (name) => C.KEY_BINDINGS[name].some((c) => this.pressed.has(c));
    return {
      left: held('left'),
      right: held('right'),
      jumpPressed: hit('jump'),
      attackPressed: hit('attack'),
      dodgePressed: hit('dodge'),
      heavyPressed: hit('heavy'),
      heavyHeld: held('heavy'),
      potionPressed: hit('potion'),
      molotovPressed: hit('molotov'),
      executePressed: hit('execute'),
    };
  }

  heroSetMove(id) {
    const hero = this.hero;
    hero.play(id);
    hero.attackUID += 1;
    hero.hitDone.clear();
    hero.executeHitDone = false;
    hero._pfx = { uid: hero.attackUID, fired: new Set(), stream: new Map() };
    if (id !== 'dodge') hero.airDodge = false;
    if (id !== 'chargedHeavy') hero.chargeDash = null;
  }

  /** 蓄力冲刺：按固定时长把蓄力距离线性走完；每帧用扫掠区间对沿途所有敌人各结算一次 */
  updateChargeDash(hero, dt) {
    const dash = hero.chargeDash;
    if (!dash) return;
    if (hero.dead || hero.action !== 'chargedHeavy') {
      hero.chargeDash = null;
      return;
    }
    const cd = C.CHARGE_DASH;
    dash.time += dt;
    const speed = dash.total / cd.duration;
    const step = Math.min(speed * dt, dash.remaining);
    if (step > 0) {
      const beforeX = hero.x;
      this.moveHeroX(hero, dash.dir * step);
      const moved = Math.abs(hero.x - beforeX);
      dash.remaining -= moved;
      this.dashSweep(hero, beforeX, hero.x, dash);
      if (moved < step * 0.25) dash.blocked += dt;
      else dash.blocked = 0;
    }
    if (dash.remaining <= 0.5 || dash.time >= cd.duration + 0.05 || dash.blocked > 0.05) {
      hero.chargeDash = null;
    }
  }

  dashSweep(hero, fromX, toX, dash) {
    const cd = C.CHARGE_DASH;
    const full = (hero.chargeReleasePower || 0) >= 0.999;
    const dir = dash.dir;
    const box = {
      x1: Math.min(fromX, toX) - 22 + (dir < 0 ? dir * 22 : 0),
      x2: Math.max(fromX, toX) + 22 + (dir > 0 ? dir * 22 : 0),
      y1: hero.y - 8,
      y2: hero.y + C.HERO.height + 8,
    };
    for (const target of this.enemiesAlive()) {
      if (!target || target.dead || target.isExecuteTarget) continue;
      const key = target.uid ?? target;
      if (dash.hit.has(key)) continue;
      if (!overlap(box, this.hurtbox(target))) continue;
      const hit = {
        damage: cd.damage * (full ? cd.fullMultiplier : 1),
        knockback: cd.knockback,
        dir,
        full,
        fullKnockup: full,
        fromExecute: false,
      };
      const applied = this.applyHeroMeleeHit(target, hit, { full, hitstop: cd.hitstop });
      if (applied !== false) dash.hit.add(key);
    }
  }

  /** @returns {boolean} 是否真正生效（Boss 无敌时返回 false，调用方据此决定是否出反馈/记命中） */
  applyHeroMeleeHit(target, hit, { full = false, hitstop = 0.03 } = {}) {
    let applied = true;
    if (target.kind === 'boss') applied = this.hurtBoss(target, hit);
    else this.hurtSoldier(target, hit);
    if (!applied) return false;
    const eff = hit.dir;
    const px = target.x - eff * 8;
    const py = target.y + Math.min(120, (target.height || 190) * 0.6);
    this.emitBurst(px, py, full ? 22 : 10, {
      palette: full ? GOLD_PALETTE : SPARK_PALETTE,
      speed: full ? [140, 440] : [90, 320],
      life: [0.18, 0.5],
      size: [1.8, 4.4],
      gravity: 300,
    });
    this.addText(target.x, target.y + (target.height || 190) + 28, String(Math.round(hit.damage || 0)), {
      color: full ? '#ffe07a' : '#ffe9c0',
      size: full ? 40 : 28,
      life: 0.8,
      vy: 70,
    });
    this.shake = Math.max(this.shake, full ? 11 : 4.5);
    this.hitstop = Math.max(this.hitstop, Math.min(0.085, (hitstop ?? 0.03) * (full ? 1.35 : 1)));
    return true;
  }

  refundIfInterrupted(hero) {
    const act = hero.action;
    if (act === 'drink' && !hero.potionHealDone) {
      hero.potions = Math.min(C.HERO.potionMax, hero.potions + 1);
      this.stats.potionsUsed = Math.max(0, this.stats.potionsUsed - 1);
    }
    if (act === 'molotov' && !hero.throwDone) {
      hero.molotovs = Math.min(C.HERO.molotovMax, hero.molotovs + 1);
      this.stats.molotovsUsed = Math.max(0, this.stats.molotovsUsed - 1);
    }
  }

  heroToIdle() {
    const hero = this.hero;
    hero.chargeActive = false;
    hero.chargeDash = null;
    hero.jumpPhase = null;
    hero.executeTarget = null;
    hero.jumpSlashLanded = false;
    hero.airDodge = false;
    hero.wallKickTimer = 0;
    hero._pfx = { uid: hero.attackUID, fired: new Set(), stream: new Map() };
    if (hero.onGround) {
      hero.play('idle');
    } else {
      hero.play('jump');
      hero.animator.seek(0.42);
      hero.jumpPhase = 'fall';
    }
  }

  startJump(dirIn) {
    const hero = this.hero;
    hero.chargeActive = false;
    hero.onGround = false;
    hero.support = null;
    hero.vy = C.JUMP_SPEED;
    hero.jumpPhase = 'rise';
    hero.airVx = dirIn ? dirIn * C.HERO.runSpeed : 0;
    hero.jumpBuffer = 0;
    if (dirIn) hero.facing = dirIn;
    // 每次起跳重置空中资源：两段轻击一轮、一次空中闪避、一次蹬墙跳
    hero.airLightStage = 0;
    hero.airDodgeUsed = false;
    hero.airDodge = false;
    hero.wallJumpLeft = 1;
    hero.wallKickTimer = 0;
    hero.jumpSlashLanded = false;
    hero.chargeDash = null;
    hero.play('jump');
    hero.jumpPhase = 'rise';
    this.emitBurst(hero.x, hero.y + 8, 5, {
      palette: DUST_PALETTE,
      speed: [30, 110],
      life: [0.15, 0.32],
      size: [1.6, 3.2],
      gravity: 220,
      angle: Math.PI / 2,
      spread: 2.6,
      blend: 'source-over',
    });
  }

  /** 闪避起手（地面 / 空中共用）：扣 40 体力并进入回复延迟 */
  startDodge(dirIn, airborne) {
    const hero = this.hero;
    if (dirIn) hero.facing = dirIn;
    this.heroSetMove('dodge');
    hero.ghostAcc = 0;
    hero.jumpPhase = null;
    hero.jumpSlashLanded = false;
    hero.wallKickTimer = 0;
    hero.airVx = 0;
    hero.airDodge = airborne;
    if (airborne) {
      hero.airDodgeUsed = true;
      hero.vy = 0;
    }
    hero.stamina = Math.max(0, hero.stamina - C.STAMINA.dodgeCost);
    hero.staminaRegenDelay = C.STAMINA.regenDelay;
    hero.staminaWarnTimer = 0;
  }

  warnLowStamina(hero) {
    if ((hero.staminaWarnTimer || 0) > 0) return;
    hero.staminaWarnTimer = 0.45;
    this.addText(hero.x, hero.y + 235, '体力不足', { color: '#ffd27a', size: 22, life: 0.6, vy: 44 });
  }

  /** 空中重击（跳劈）：直落 + 落地后摇；出招期间物理层把下坠速度锁到 1100 */
  startAirHeavy(dirIn) {
    const hero = this.hero;
    hero.facing = this.autoFaceHero(dirIn);
    this.heroSetMove('jumpSlash');
    hero.jumpPhase = null;
    hero.jumpSlashLanded = false;
    hero.airDodge = false;
    hero.wallKickTimer = 0;
    hero.chargeActive = false;
    hero.jumpBuffer = 0;
  }

  /** 空中贴墙检测：主角脚底低于拒马顶面、且脚盒侧边贴住拒马侧面 */
  touchingWall(hero) {
    if (hero.onGround) return null;
    const half = C.HERO.halfWidth;
    for (const ob of L.OBSTACLES) {
      if (hero.y >= ob.top - 2) continue;
      const cx = (ob.x1 + ob.x2) / 2;
      if (hero.x < cx) {
        if (hero.x + half >= ob.x1 - 3 && hero.x + half <= ob.x1 + 8) return { ob, dir: -1 };
      } else if (hero.x - half <= ob.x2 + 3 && hero.x - half >= ob.x2 - 8) {
        return { ob, dir: 1 };
      }
    }
    return null;
  }

  /** 蹬墙跳：再跳一次（垂直重新起跳 + 短暂离墙锁定，随后可操控翻过墙面） */
  wallJump(hero, wall) {
    hero.chargeActive = false;
    hero.onGround = false;
    hero.support = null;
    hero.vy = C.WALL_JUMP_SPEED;
    hero.jumpPhase = 'rise';
    hero.jumpBuffer = 0;
    hero.wallJumpLeft = 0;
    hero.wallKickTimer = C.WALL_JUMP_LOCK;
    hero.airVx = wall.dir * C.WALL_JUMP_PUSH;
    hero.facing = wall.dir;
    hero.airDodge = false;
    hero.jumpSlashLanded = false;
    hero.play('jump');
    hero.jumpPhase = 'rise';
    const wallX = wall.dir > 0 ? wall.ob.x2 : wall.ob.x1;
    this.emitBurst(wallX, hero.y + 70, 8, {
      palette: DUST_PALETTE,
      speed: [50, 160],
      life: [0.15, 0.34],
      size: [1.6, 3.4],
      gravity: 220,
      angle: wall.dir > 0 ? 0 : Math.PI,
      spread: 1.8,
      blend: 'source-over',
    });
    this.shake = Math.max(this.shake, 3);
  }

  autoFaceHero(dirIn) {
    const hero = this.hero;
    let best = null;
    let bestD = Infinity;
    for (const t of this.enemiesAlive()) {
      if (t.dead || t.isExecuteTarget) continue;
      const dx = t.x - hero.x;
      const d = Math.abs(dx);
      if (d < bestD && d < 280 && Math.abs(t.y - hero.y) < 170) {
        bestD = d;
        best = t;
      }
    }
    if (best) return best.x >= hero.x ? 1 : -1;
    if (dirIn) return dirIn;
    return hero.facing;
  }

  updateHero(dt) {
    const hero = this.hero;
    const anim = hero.animator;
    const input = this.sampleHeroInput();
    const dirIn = (input.right ? 1 : 0) - (input.left ? 1 : 0) || 0;
    hero.invulnTimer = Math.max(0, hero.invulnTimer - dt);
    hero.blinkTimer = Math.max(0, hero.blinkTimer - dt);
    if (input.jumpPressed) hero.jumpBuffer = C.JUMP_BUFFER;
    else hero.jumpBuffer = Math.max(0, (hero.jumpBuffer || 0) - dt);
    hero.kvx *= Math.exp(-7 * dt);
    if (Math.abs(hero.kvx) < 1) hero.kvx = 0;
    if (hero.wallKickTimer > 0) hero.wallKickTimer = Math.max(0, hero.wallKickTimer - dt);
    hero.staminaWarnTimer = Math.max(0, (hero.staminaWarnTimer || 0) - dt);
    if (hero.staminaRegenDelay > 0) hero.staminaRegenDelay = Math.max(0, hero.staminaRegenDelay - dt);
    else if (hero.stamina < C.STAMINA.max) hero.stamina = Math.min(C.STAMINA.max, hero.stamina + C.STAMINA.regenPerSec * dt);

    // —— 蓄力重击：按住 L ——
    if (hero.chargeActive) {
      hero.chargeTime += dt;
      if (input.jumpPressed && hero.onGround) {
        hero.chargeActive = false;
        this.startJump(dirIn);
      } else if (!input.heavyHeld) {
        const heldFor = hero.chargeTime;
        hero.chargeActive = false;
        if (heldFor < 0.16) {
          hero.facing = this.autoFaceHero(dirIn);
          this.heroSetMove('heavy');
        } else {
          // 蓄力重击 → 蓄力冲刺（动作资源不变，位移与沿途判定由引擎接管）
          const cd = C.CHARGE_DASH;
          hero.chargeReleasePower = clamp(heldFor / cd.fullAt, 0, 1);
          hero.chargeDashPower = clamp((heldFor - cd.minHold) / (cd.fullAt - cd.minHold), 0, 1);
          hero.facing = this.autoFaceHero(dirIn);
          const dist = cd.minDistance + (cd.maxDistance - cd.minDistance) * hero.chargeDashPower;
          hero.chargeDash = {
            dir: hero.facing,
            total: dist,
            remaining: dist,
            hit: new Set(),
            time: 0,
            blocked: 0,
          };
          anim.seek(cd.fullAt);
          this.emitBurst(hero.x + hero.facing * 26, hero.y + 40, 10, {
            palette: DUST_PALETTE,
            speed: [60, 220],
            life: [0.16, 0.36],
            size: [1.8, 3.8],
            gravity: 180,
            angle: hero.facing > 0 ? Math.PI : 0,
            spread: 1.8,
            blend: 'source-over',
          });
        }
      } else {
        anim.seek(Math.min(hero.chargeTime, 1.0 - 0.001));
        this.moveHeroX(hero, hero.kvx * dt);
        this.heroVertical(hero, dt);
        return;
      }
    }

    // —— 行动输入（每次至多触发一个动作切换）——
    {
      const act = anim.move?.id || 'idle';
      const st = anim.getState();
      const cancelInto = (to) => Boolean(st.cancel && (anim.move?.cancel?.into || []).includes(to));
      const grounded = hero.onGround;
      // 落地收招（0.42–0.5s 的 jLand 帧）视同可自由行动：触地当帧即可接攻击 / 闪避 / 蓄力 / 跳跃
      const landingSettle = act === 'jump' && hero.jumpPhase === 'land';
      const free = act === 'idle' || act === 'run' || landingSettle;
      // 闪避可被任何其他操作（移动除外）打断：攻击 / 重击 / 跳跃 / 道具 / 处决 / 再闪避均可
      const fromDodge = act === 'dodge';
      const wantJump = input.jumpPressed || (hero.jumpBuffer || 0) > 0;
      let wallJumped = false;

      // 蹬墙跳：跳跃过程中贴住拒马侧面时再按空格 = 再跳一次（每次腾空一次）
      if (wantJump && !grounded && hero.wallJumpLeft > 0 && !['hurt', 'execute', 'defeat', 'jumpSlash'].includes(act)) {
        const wall = this.touchingWall(hero);
        if (wall) {
          this.wallJump(hero, wall);
          wallJumped = true;
        }
      }

      if (!wallJumped) {
        if (wantJump && grounded && (free || fromDodge || cancelInto('jump'))) {
          this.startJump(dirIn);
        } else if (input.attackPressed) {
          if (!grounded) {
            // 空中轻击：一次腾空只有一轮（两段）；空中闪避也可被攻击打断
            const stage = hero.airLightStage || 0;
            const blocked = ['hurt', 'execute', 'defeat', 'jumpSlash'].includes(act);
            if (!blocked) {
              if (stage === 0) {
                hero.facing = this.autoFaceHero(dirIn);
                hero.airLightStage = 1;
                this.heroSetMove('airLight1');
                hero.jumpPhase = null;
              } else if (stage === 1) {
                const ready = act === 'airLight1' ? cancelInto('airLight2') : act !== 'airLight1';
                if (ready) {
                  hero.airLightStage = 2;
                  this.heroSetMove('airLight2');
                  hero.jumpPhase = null;
                }
              }
            }
          } else if (free || fromDodge) {
            hero.facing = this.autoFaceHero(dirIn);
            this.heroSetMove('attack1');
            hero.jumpPhase = null;
          } else if (st.cancel && act !== 'jumpSlash') {
            const into = anim.move?.cancel?.into || [];
            if (act === 'attack1' && into.includes('attack2')) this.heroSetMove('attack2');
            else if (act === 'attack2' && into.includes('attack3')) this.heroSetMove('attack3');
            else if (into.includes('attack1')) this.heroSetMove('attack1');
          }
        } else if ((input.heavyPressed || input.heavyHeld) && grounded && (free || fromDodge)) {
          // 按住 L 起手：落地收招结束/硬直结束后若仍按住也会直接开始蓄力
          hero.facing = this.autoFaceHero(dirIn);
          hero.chargeActive = true;
          hero.chargeTime = 0;
          hero.chargeReleasePower = 0;
          hero.chargeDashPower = 0;
          this.heroSetMove('chargedHeavy');
          anim.seek(0);
        } else if (input.heavyPressed && !grounded && !['hurt', 'execute', 'defeat', 'jumpSlash'].includes(act)) {
          // 空中重击 = 跳劈：直落 + 落地后摇（可用闪避取消）；空中闪避可被其打断
          this.startAirHeavy(dirIn);
        } else if (input.dodgePressed) {
          const into = anim.move?.cancel?.into || [];
          const canDodge = hero.stamina >= C.STAMINA.dodgeCost;
          if (grounded) {
            const allowed = free || fromDodge || (st.cancel && into.includes('dodge')) || (act === 'jumpSlash' && hero.jumpSlashLanded);
            if (allowed) {
              if (canDodge) this.startDodge(dirIn, false);
              else this.warnLowStamina(hero);
            }
          } else {
            const airFree = ['jump', 'airLight1', 'airLight2', 'dodge'].includes(act)
              || (st.cancel && into.includes('dodge') && act !== 'jumpSlash');
            const blocked = ['hurt', 'execute', 'defeat', 'jumpSlash'].includes(act);
            if (!hero.airDodgeUsed && airFree && !blocked) {
              if (canDodge) this.startDodge(dirIn, true);
              else this.warnLowStamina(hero);
            }
          }
        } else if (input.potionPressed && grounded && (free || fromDodge) && hero.potions > 0) {
          hero.potions -= 1;
          hero.potionHealDone = false;
          this.stats.potionsUsed += 1;
          this.heroSetMove('drink');
        } else if (input.molotovPressed && grounded && (free || fromDodge) && hero.molotovs > 0) {
          hero.molotovs -= 1;
          hero.throwDone = false;
          this.stats.molotovsUsed += 1;
          this.heroSetMove('molotov');
        } else if (
          input.executePressed && grounded && (free || fromDodge || (st.cancel && act !== 'jumpSlash'))
          && act !== 'execute' && act !== 'hurt'
        ) {
          const target = this.findExecuteTarget();
          if (target) this.startExecute(target);
        }
      }
    }

    // —— 移动 & 动画推进 ——
    const prevT = anim.time;
    let act = anim.move?.id || 'idle';
    let grounded = hero.onGround;
    const loco = act === 'idle' || act === 'run';

    if (loco && grounded) {
      if (dirIn) {
        hero.facing = dirIn;
        if (act !== 'run') {
          hero.play('run');
          act = 'run';
        }
      } else if (act !== 'idle') {
        hero.play('idle');
        act = 'idle';
      }
    }

    // 动画推进
    if (act === 'jump') {
      if (hero.jumpPhase === 'fall') {
        anim.seek(0.42);
      } else if (hero.jumpPhase === 'rise') {
        anim.advance(dt);
        if (anim.time >= 0.42) {
          anim.seek(0.42);
          hero.jumpPhase = 'fall';
        }
      } else if (hero.jumpPhase === 'land') {
        anim.advance(dt);
        if (anim.time >= 0.5) {
          hero.play('idle');
          hero.jumpPhase = null;
          act = 'idle';
        }
      } else {
        anim.advance(dt);
      }
    } else if (act === 'jumpSlash') {
      anim.advance(dt);
    } else {
      anim.advance(dt);
    }
    let t = anim.time;
    act = anim.move?.id || 'idle';

    // —— 招式标记事件（用 prevT→t 跨点触发）——
    if (act === 'drink' && !hero.potionHealDone && prevT < 0.64 && t >= 0.64) {
      hero.potionHealDone = true;
      const before = hero.hp;
      hero.hp = Math.min(hero.maxHp, hero.hp + C.HERO.potionHeal);
      const healed = hero.hp - before;
      this.addText(hero.x, hero.y + 225, `+${healed}`, { color: '#7dff9d', size: 34, life: 1.0, vy: 64 });
      this.emitBurst(hero.x, hero.y + 110, 16, {
        palette: GREEN_PALETTE,
        speed: [40, 150],
        life: [0.4, 0.8],
        size: [1.8, 3.6],
        gravity: -40,
        blend: 'source-over',
        spread: Math.PI * 2,
      });
      this.emitBurst(hero.x, hero.y + 60, 10, {
        palette: GREEN_PALETTE,
        speed: [30, 110],
        life: [0.4, 0.9],
        size: [1.6, 3.2],
        gravity: -30,
        angle: Math.PI / 2,
        spread: 1.6,
        blend: 'source-over',
      });
    }
    if (act === 'molotov' && !hero.throwDone && prevT < 0.46 && t >= 0.46) {
      hero.throwDone = true;
      this.throwMolotov();
    }
    if (act === 'execute' && !hero.executeHitDone && t >= 0.2) {
      hero.executeHitDone = true;
      this.executeStrike();
    }
    if (act === 'dodge') {
      const cfg = anim.move?.afterimage;
      if (cfg && t >= cfg.start && t <= cfg.end) {
        hero.ghostAcc = (hero.ghostAcc || 0) + dt;
        while (hero.ghostAcc >= cfg.interval) {
          hero.ghostAcc -= cfg.interval;
          const sprite = hero.captureGhostSprite(hero.facing);
          this.ghosts.push({ sprite, x: hero.x, y: hero.y, age: 0, fade: cfg.fade, opacity: cfg.opacity ?? 0.42 });
        }
      }
    }

    // —— 攻击粒子 ——
    this.actorParticles(hero, prevT, t, dt);

    // —— 位移：输入 / 空中操控 / rootMotion / 击退 ——
    const inAir = !hero.onGround;
    if (act === 'idle' || act === 'run') {
      if (dirIn) this.moveHeroX(hero, dirIn * C.HERO.runSpeed * dt);
      hero.footAcc = (hero.footAcc || 0) + dt;
      if (hero.onGround && hero.footAcc > 0.14 && Math.abs(dirIn) > 0) {
        hero.footAcc = 0;
        this.emitBurst(hero.x - hero.facing * 12, hero.y + 4, 2, {
          palette: DUST_PALETTE,
          speed: [20, 70],
          life: [0.16, 0.32],
          size: [1.4, 2.8],
          gravity: 120,
          angle: Math.PI * 0.5,
          spread: 1.6,
          blend: 'source-over',
        });
      }
    } else if ((act === 'jump' || act === 'jumpSlash' || act === 'airLight1' || act === 'airLight2') && inAir) {
      if (hero.wallKickTimer > 0) {
        // 蹬墙后短暂锁定离墙推速，不响应方向输入，保证能翻过墙面
      } else {
        if (dirIn) hero.facing = dirIn;
        if (act === 'jump') hero.airVx = dirIn ? dirIn * C.AIR_SPEED : (hero.airVx || 0) * Math.exp(-2.0 * dt);
        else if (act === 'jumpSlash') hero.airVx = dirIn ? dirIn * C.AIR_SPEED * 0.75 : (hero.airVx || 0) * Math.exp(-3.0 * dt);
        else hero.airVx = dirIn ? dirIn * C.AIR_SPEED : (hero.airVx || 0) * Math.exp(-1.6 * dt);
      }
      this.moveHeroX(hero, (hero.airVx || 0) * dt);
    }
    // chargedHeavy 的释放位移由蓄力冲刺接管（不改动作数据，仅忽略其自带 rootMotion x）
    if (act !== 'chargedHeavy') this.applyHeroRootMotion(hero, prevT, t);
    if (hero.kvx) this.moveHeroX(hero, hero.kvx * dt);
    this.updateChargeDash(hero, dt);

    // —— 垂直物理 ——
    this.heroVertical(hero, dt);

    // —— 结束判定 ——
    act = anim.move?.id || 'idle';
    t = anim.time;
    if (act === 'hurt' && t >= anim.duration - 1e-4) {
      this.heroToIdle();
    } else if (
      ['attack1', 'attack2', 'attack3', 'heavy', 'chargedHeavy', 'dodge', 'drink', 'molotov', 'execute', 'airLight1', 'airLight2'].includes(act) &&
      t >= anim.duration - 1e-4
    ) {
      this.heroToIdle();
    } else if (act === 'jumpSlash' && t >= anim.duration - 1e-4 && hero.onGround) {
      this.heroToIdle();
    }
  }

  applyHeroRootMotion(hero, prevT, t) {
    const anim = hero.animator;
    const move = anim.move;
    if (!move || move.loop) return;
    if (move.id === 'jump' || move.id === 'defeat') return;
    const a = anim.rootMotionAt(prevT);
    const b = anim.rootMotionAt(t);
    const dx = (b.x - a.x) * hero.effectiveFacing;
    if (dx) this.moveHeroX(hero, dx);
  }

  moveHeroX(hero, dx) {
    if (!dx) return;
    const bounds = this.heroBounds();
    let nx = clamp(hero.x + dx, bounds.min, bounds.max);
    const half = C.HERO.halfWidth;
    if (hero.y < 0) {
      /* 坑中不再受障碍限制 */
    }
    for (const ob of L.OBSTACLES) {
      if (hero.y >= ob.top - 0.5) continue;
      if (nx + half > ob.x1 && nx - half < ob.x2) {
        if (dx > 0) nx = Math.min(nx, ob.x1 - half);
        else if (dx < 0) nx = Math.max(nx, ob.x2 + half);
      }
    }
    hero.x = nx;
  }

  surfaceOverlaps(s, x, halfW) {
    return x + halfW > s.x1 && x - halfW < s.x2;
  }

  findHeroSupport(hero) {
    for (const s of this.surfaces) {
      if (Math.abs(s.top - hero.y) <= 1.2 && this.surfaceOverlaps(s, hero.x, C.HERO.halfWidth)) return s;
    }
    return null;
  }

  heroVertical(hero, dt) {
    if (hero.onGround) {
      const sup = this.findHeroSupport(hero);
      if (!sup) {
        hero.onGround = false;
        hero.support = null;
        hero.vy = 0;
        if (hero.action === 'idle' || hero.action === 'run') {
          hero.play('jump');
          hero.animator.seek(0.42);
          hero.jumpPhase = 'fall';
          hero.airVx = hero.airVx || 0;
        }
      } else {
        hero.y = sup.top;
        hero.support = sup;
      }
    }
    if (!hero.onGround) {
      const actNow = hero.action;
      if (actNow === 'dodge' && hero.airDodge) {
        // 空中闪避：横向滞空，不改变高度
        hero.vy = 0;
      } else {
        let gravityScale = 1;
        if (actNow === 'jumpSlash') {
          // 空中重击（跳劈）：直接以 1100 单位/秒下坠落地
          hero.vy = Math.min(hero.vy, -C.AIR_HEAVY_PLUNGE);
          gravityScale = 0;
        } else if (actNow === 'airLight1' || actNow === 'airLight2') {
          // 空中轻击滞空：先清掉上升速度（只悬停、不借此飞天），再大幅衰减重力并限制下落速度
          if (hero.vy > 0) hero.vy = 0;
          const hang = hero.animator.move?.airHang;
          if (hang) {
            gravityScale = hang.gravityScale ?? 0.12;
            const cap = hang.fallCap ?? -26;
            if (hero.vy < cap) hero.vy = cap;
          }
        }
        const accel = C.GRAVITY * gravityScale;
        // 速度 Verlet：先用本帧平均速度积分位移，再更新速度，跳跃最高点 = v0²/(2g) 与帧率无关
        const prevY = hero.y;
        const newY = hero.y + hero.vy * dt - 0.5 * accel * dt * dt;
        hero.vy -= accel * dt;
        if (actNow === 'airLight1' || actNow === 'airLight2') {
          const cap = hero.animator.move?.airHang?.fallCap ?? -26;
          if (hero.vy < cap) hero.vy = cap;
        }
        let land = null;
        if (hero.vy <= 0) {
          for (const s of this.surfaces) {
            if (!this.surfaceOverlaps(s, hero.x, C.HERO.halfWidth)) continue;
            if (prevY >= s.top - 1e-6 && newY <= s.top) {
              if (!land || s.top > land.top) land = s;
            }
          }
        }
        if (land) {
          hero.y = land.top;
          hero.vy = 0;
          hero.onGround = true;
          hero.support = land;
          this.onHeroLand();
        } else {
          hero.y = newY;
          if (hero.y < C.PIT_FALL_Y) {
            this.onHeroFall();
            return;
          }
        }
      }
    }
    if (hero.onGround && hero.support) {
      const s = hero.support;
      if (hero.x > s.x1 + 26 && hero.x < s.x2 - 26) hero.lastSafe = { x: hero.x, y: hero.y };
    }
  }

  onHeroLand() {
    const hero = this.hero;
    this.emitBurst(hero.x, hero.y + 4, 6, {
      palette: DUST_PALETTE,
      speed: [40, 140],
      life: [0.15, 0.34],
      size: [1.5, 3.2],
      gravity: 220,
      angle: Math.PI / 2,
      spread: 2.8,
      blend: 'source-over',
    });
    this.shake = Math.max(this.shake, 2.5);
    const act = hero.action;
    // 落地重置空中资源：下一跳可再次使用两段空中轻击、空中闪避、蹬墙跳
    hero.airLightStage = 0;
    hero.airDodgeUsed = false;
    hero.airDodge = false;
    hero.wallJumpLeft = 1;
    hero.wallKickTimer = 0;
    hero.jumpSlashLanded = false;
    if (act === 'jump') {
      if (hero.jumpPhase !== 'land') {
        hero.jumpPhase = 'land';
        hero.animator.seek(0.42);
      }
    } else if (act === 'jumpSlash') {
      // 空中重击落地：进入后摇（0.7s 前），可用闪避取消
      if (hero.animator.time >= hero.animator.duration - 1e-4) {
        hero.play('idle');
        hero.jumpPhase = null;
      } else {
        hero.jumpSlashLanded = true;
      }
    } else if (act === 'airLight1' || act === 'airLight2') {
      // 空中轻击落地即收招
      hero.play('idle');
      hero.jumpPhase = null;
    }
    hero.airVx = 0;
  }

  onHeroFall() {
    const hero = this.hero;
    const dmg = C.PIT_DAMAGE;
    hero.hp = Math.max(0, hero.hp - dmg);
    this.stats.damageTaken += dmg;
    this.stats.falls += 1;
    this.refundIfInterrupted(hero);
    const safe = hero.lastSafe || { x: L.HERO_START_X, y: 0 };
    hero.x = safe.x;
    hero.y = safe.y;
    hero.vy = 0;
    hero.kvx = 0;
    hero.airVx = 0;
    hero.chargeActive = false;
    hero.jumpPhase = null;
    hero.airDodge = false;
    hero.airDodgeUsed = false;
    hero.airLightStage = 0;
    hero.wallJumpLeft = 1;
    hero.wallKickTimer = 0;
    hero.jumpSlashLanded = false;
    hero.chargeDash = null;
    hero.invulnTimer = 1.0;
    hero.onGround = true;
    hero.support = this.findHeroSupport(hero);
    if (!hero.support) {
      hero.y = 0;
      hero.support = this.findHeroSupport(hero);
    }
    hero.play('idle');
    hero.attackUID += 1;
    hero.hitDone.clear();
    this.addText(hero.x, hero.y + 230, `坠坑 -${dmg}`, { color: '#ff6a55', size: 32, life: 1.1, vy: 55 });
    this.emitBurst(hero.x, hero.y + 40, 14, {
      palette: RED_PALETTE,
      speed: [80, 260],
      life: [0.2, 0.45],
      size: [2, 4],
      gravity: 300,
    });
    this.shake = Math.max(this.shake, 12);
    this.flash = Math.max(this.flash, 0.3);
    if (hero.hp <= 0) this.killHero();
  }

  killHero() {
    const hero = this.hero;
    if (hero.dead) return;
    hero.hp = 0;
    hero.dead = true;
    hero.deathTimer = 1.5;
    hero.chargeActive = false;
    hero.kvx = 0;
    hero.vy = 0;
    hero.invulnTimer = 0;
    hero.jumpPhase = null;
    hero.airDodge = false;
    hero.wallKickTimer = 0;
    hero.jumpSlashLanded = false;
    hero.chargeDash = null;
    hero.y = Math.max(0, hero.y);
    hero.onGround = true;
    hero.play('defeat');
    this.slowmo = 0.5;
    this.shake = Math.max(this.shake, 16);
    this.flash = Math.max(this.flash, 0.35);
    this.banner = null;
    this.keys.clear();
    this.pressed.clear();
  }

  updateDeadHero(dt) {
    const hero = this.hero;
    const anim = hero.animator;
    const prevT = anim.time;
    anim.advance(dt);
    const move = anim.move;
    if (move && !move.loop) {
      const a = anim.rootMotionAt(prevT);
      const b = anim.rootMotionAt(anim.time);
      hero.y += -(b.y - a.y);
    }
    hero.deathTimer = Math.max(0, hero.deathTimer - dt);
  }

  updateEndConditions(dt) {
    if (this.hero.dead && this.status === 'playing') {
      if (this.hero.deathTimer <= 0) {
        this.setStatus('defeat', { stats: this.statsSnapshot() });
        this.keys.clear();
        this.pressed.clear();
      }
    }
    if (this.bossVictoryTimer > 0) {
      this.bossVictoryTimer = Math.max(0, this.bossVictoryTimer - dt);
      if (this.bossVictoryTimer <= 0 && this.status === 'playing') {
        this.setStatus('victory', { stats: this.statsSnapshot() });
        this.keys.clear();
        this.pressed.clear();
      }
    }
  }

  /* ================================================================== */
  /* 处决                                                                */
  /* ================================================================== */

  /** 是否满足处决条件：存活、生命低于 1/4、且不处于无敌（Boss 黑雾 / 阶段转换期间不可处决） */
  isExecutable(t) {
    if (!t || t.dead || t.isExecuteTarget) return false;
    if (!(t.hp > 0 && t.hp < t.maxHp * C.EXECUTE_RATIO)) return false;
    if (t.kind === 'boss' && t.animator.getState().invuln) return false;
    return true;
  }

  findExecuteTarget() {
    const hero = this.hero;
    if (!hero.onGround || hero.dead) return null;
    let best = null;
    let bestD = Infinity;
    for (const t of this.enemiesAlive()) {
      if (!this.isExecutable(t) || t.vault) continue;
      const range = t.kind === 'boss' ? C.BOSS.executeRange : C.SOLDIER.executeRange;
      const d = Math.abs(t.x - hero.x);
      if (d > range) continue;
      if (Math.abs(t.y - hero.y) > 90) continue;
      if (d < bestD) {
        bestD = d;
        best = t;
      }
    }
    return best;
  }

  /** 触屏「处决」按钮用：当前是否出现可处决目标（与 E 键判定一致） */
  canExecuteNow() {
    if (this.status !== 'playing' || this.paused || this.destroyed) return false;
    const hero = this.hero;
    if (!hero || hero.dead) return false;
    const act = hero.action || '';
    if (act === 'execute' || act === 'hurt' || act === 'defeat') return false;
    return Boolean(this.findExecuteTarget());
  }

  startExecute(target) {
    const hero = this.hero;
    hero.facing = target.x >= hero.x ? 1 : -1;
    this.refundIfInterrupted(hero);
    this.heroSetMove('execute');
    hero.executeTarget = target;
    hero.executeHitDone = false;
    hero.chargeActive = false;
    hero.jumpPhase = null;
    target.isExecuteTarget = true;
    target.knx = 0;
    target.executedBy = hero;
    this.cinematicTimer = 0.85;
    this.shake = Math.max(this.shake, 4);
    this.emitBurst(target.x, target.y + 110, 8, {
      palette: GOLD_PALETTE,
      speed: [40, 160],
      life: [0.2, 0.45],
      size: [1.6, 3.4],
      gravity: 160,
      angle: Math.PI / 2,
      spread: 2.2,
    });
  }

  executeStrike() {
    const hero = this.hero;
    const target = hero.executeTarget;
    hero.executeTarget = null;
    if (!target || !target.active || target.dead) return;
    target.isExecuteTarget = false;
    this.slowmo = 0.55;
    this.shake = Math.max(this.shake, 14);
    this.flash = Math.max(this.flash, 0.32);
    this.hitstop = Math.max(this.hitstop, 0.035);
    if (target.kind === 'boss') this.killBoss(target, true);
    else this.killSoldier(target, true);
    this.emitBurst(target.x, target.y + 120, 26, {
      palette: GOLD_PALETTE,
      speed: [100, 380],
      life: [0.3, 0.7],
      size: [2, 4.6],
      gravity: 260,
    });
  }

  enemiesAlive() {
    const list = [];
    for (const s of this.soldiers) if (s.active) list.push(s);
    if (this.boss?.active) list.push(this.boss);
    return list;
  }

  hurtbox(e) {
    return { x1: e.x - (e.halfWidth || 20), x2: e.x + (e.halfWidth || 20), y1: e.y, y2: e.y + (e.height || 190) };
  }

  /* ================================================================== */
  /* 战斗结算                                                            */
  /* ================================================================== */

  resolveHeroAttacks() {
    const hero = this.hero;
    const anim = hero.animator;
    const move = anim.move;
    if (!move) return;
    // execute 走专用处决流程；chargedHeavy 的伤害由蓄力冲刺扫掠（updateChargeDash）结算
    if (move.id === 'execute' || move.id === 'chargedHeavy') return;
    const hits = move.hitboxes || [];
    if (!hits.length) return;
    const t = anim.time;
    const eff = hero.effectiveFacing;
    for (let i = 0; i < hits.length; i += 1) {
      const h = hits[i];
      if (t < h.start || t > h.end) continue;
      const box = hitRectToWorld(hero.x, hero.y, eff, h.rect);
      const targets = this.enemiesAlive();
      for (const target of targets) {
        if (target.dead || target.isExecuteTarget) continue;
        const key = `${hero.attackUID}:${i}:${target.uid}`;
        if (hero.hitDone.has(key)) continue;
        if (!overlap(box, this.hurtbox(target))) continue;
        hero.hitDone.add(key);
        const full = move.id === 'chargedHeavy' && h.fullMultiplier && (hero.chargeReleasePower || 0) >= 0.999;
        let damage = h.damage || 0;
        if (full) damage *= h.fullMultiplier;
        const hit = {
          damage,
          knockback: h.knockback || 0,
          dir: eff,
          full,
          fullKnockup: Boolean(h.fullKnockup && full),
          fromExecute: false,
        };
        // Boss 在阶段转换/黑雾无敌期间不吃伤害，也不再出飘字、火花与命中定帧
        const applied = this.applyHeroMeleeHit(target, hit, { full, hitstop: move.hitstop ?? 0.03 });
        if (!applied || target.dead) continue;
      }
    }
  }

  resolveEnemyAttacks() {
    const hero = this.hero;
    if (hero.dead) return;
    const hb = { x1: hero.x - C.HERO.halfWidth, x2: hero.x + C.HERO.halfWidth, y1: hero.y, y2: hero.y + C.HERO.height };
    for (const f of this.enemiesAlive()) {
      if (f.dead || f.isExecuteTarget) continue;
      const anim = f.animator;
      const move = anim.move;
      if (!move) continue;
      const hits = move.hitboxes || [];
      if (!hits.length) continue;
      const t = anim.time;
      const eff = f.effectiveFacing;
      for (let i = 0; i < hits.length; i += 1) {
        const h = hits[i];
        if (t < h.start || t > h.end) continue;
        const key = `${f.attackUID}:${i}:hero`;
        if (f.hitDone.has(key)) continue;
        if (this.heroInvulnerable()) continue;
        const box = hitRectToWorld(f.x, f.y, eff, h.rect);
        if (!overlap(box, hb)) continue;
        f.hitDone.add(key);
        this.hurtHero(f, h, eff);
        if (hero.dead) return;
      }
    }
  }

  heroInvulnerable() {
    if (this.hero.invulnTimer > 0) return true;
    return Boolean(this.hero.animator.getState().invuln);
  }

  hurtHero(source, h, eff) {
    const hero = this.hero;
    if (hero.dead) return;
    const st = hero.animator.getState();
    if (hero.invulnTimer > 0 || st.invuln) return;
    const armored = Boolean(st.armor);
    const dmg = h.damage || 0;
    if (h.knockback) hero.kvx += eff * h.knockback * 1.7;
    if (dmg <= 0) {
      this.shake = Math.max(this.shake, 4);
      return;
    }
    hero.hp = Math.max(0, hero.hp - dmg);
    this.stats.damageTaken += dmg;
    this.addText(hero.x, hero.y + 230, `-${dmg}`, { color: '#ff6a55', size: 32, life: 0.9, vy: 65 });
    this.emitBurst(hero.x, hero.y + 120, 12, {
      palette: RED_PALETTE,
      speed: [90, 300],
      life: [0.2, 0.48],
      size: [1.8, 4],
      gravity: 300,
    });
    this.shake = Math.max(this.shake, 5.5 + dmg * 0.22);
    this.hitstop = Math.max(this.hitstop, 0.04);
    if (hero.hp <= 0) {
      this.killHero();
      return;
    }
    // 霸体（如处决 1.2–1.3s 的收招）：照常吃伤害与击退，但不被打断
    if (armored) return;
    hero.invulnTimer = C.HERO.hurtIframe;
    hero.blinkTimer = C.HERO.hurtIframe;
    this.refundIfInterrupted(hero);
    hero.chargeActive = false;
    hero.airDodge = false;
    hero.wallKickTimer = 0;
    hero.jumpSlashLanded = false;
    hero.chargeDash = null;
    this.heroSetMove('hurt');
    hero.jumpPhase = null;
  }

  hurtSoldier(s, hit) {
    if (!s.active || s.dead || s.isExecuteTarget) return;
    const dmg = hit.damage || 0;
    if (dmg > 0) {
      s.hp = Math.max(0, s.hp - dmg);
      this.stats.damageDealt += dmg;
      if (s.hp <= 0) {
        this.killSoldier(s, false);
        return;
      }
    }
    if (hit.knockback) s.knx += hit.dir * hit.knockback * C.SOLDIER.knockbackScale;
    if (dmg > 0) {
      s.facing = hit.dir >= 0 ? -1 : 1;
      this.soldierSetMove(s, 'hit');
      s.attackCD = Math.max(s.attackCD, 0.85);
      // 满蓄重击：小兵被打得浮空（Boss 不受浮空影响）
      if (hit.fullKnockup && s.y <= 0.5) s.vy = 520;
    }
  }

  /** @returns {boolean} 是否真正命中生效（Boss 无敌时返回 false，调用方据此决定是否出命中反馈） */
  hurtBoss(b, hit) {
    if (!b.active || b.dead || b.isExecuteTarget) return false;
    const st = b.animator.getState();
    if (st.invuln) return false;
    const dmg = hit.damage || 0;
    if (dmg > 0) {
      b.hp = Math.max(0, b.hp - dmg);
      this.stats.damageDealt += dmg;
      if (b.hp <= 0) {
        this.killBoss(b, false);
        return true;
      }
    }
    if (hit.knockback) b.knx += hit.dir * hit.knockback * C.BOSS.knockbackScale;
    if (b.phase === 1 && !b.phase2Started && b.hp <= b.maxHp * C.BOSS.phase2At) {
      b.phase2Started = true;
      this.startBossMove(b, 'phase');
      return true;
    }
    const act = b.animator.action;
    if (dmg > 0 && !st.armor && !['phase', 'mist', 'hit', 'die', 'stagger'].includes(act)) {
      this.startBossMove(b, 'hit');
    }
    return true;
  }

  killSoldier(s, executed) {
    if (!s.active || s.dead) return;
    s.dead = true;
    s.hp = 0;
    s.isExecuteTarget = false;
    s.executed = Boolean(executed);
    s.animator.load('death');
    s.deadHold = 0;
    s.fadeAlpha = 1;
    s.hitDone.clear();
    s.attackCD = 99;
    s.knx *= 0.4;
    s.vault = null;
    s.y = 0;
    s.vy = 0;
    s.burnTime = 0;
    s.burnTick = 0;
    this.stats.kills += 1;
    if (executed) this.stats.executions += 1;
    this.emitBurst(s.x, s.y + 120, executed ? 18 : 14, {
      palette: executed ? GOLD_PALETTE : SPARK_PALETTE,
      speed: [100, 360],
      life: [0.25, 0.6],
      size: [1.8, 4.2],
      gravity: 280,
    });
    this.addText(s.x, s.y + (s.height || 182) + 34, executed ? '处 决' : '击 倒', {
      color: executed ? '#ffd97a' : '#ffe9c0',
      size: executed ? 36 : 26,
      life: 0.9,
      vy: 55,
    });
  }

  killBoss(b, executed) {
    if (!b.active || b.dead) return;
    b.dead = true;
    b.hp = 0;
    b.isExecuteTarget = false;
    b.animator.load('die');
    b.hitDone.clear();
    b.y = Math.max(0, b.y);
    b.knx = 0;
    b.vault = null;
    b.burnTime = 0;
    b.burnTick = 0;
    this.stats.kills += 1;
    if (executed) this.stats.executions += 1;
    this.bossVictoryTimer = C.BOSS.victoryDelay;
    this.projectiles = [];
    // 驱散二阶段召唤的阴兵，Boss 伏诛后不再继续作战
    this.dismissSummoned();
    const arena = this.arenas[this.bossArenaIndex];
    if (arena) {
      arena.cleared = true;
      arena.triggered = true;
    }
    this.battle = null;
    this.startCameraPanToHero(0.9);
    this.checkpoint = { x: Math.min(arena ? arena.x2 - 120 : this.hero.x, Math.max(this.hero.x, (arena ? arena.x1 : 0) + 100)), arenaIndex: null };
    this.slowmo = Math.max(this.slowmo, 0.5);
    this.shake = Math.max(this.shake, 16);
    this.flash = Math.max(this.flash, 0.4);
    this.emitBurst(b.x, b.y + 130, 30, {
      palette: GOLD_PALETTE,
      speed: [140, 480],
      life: [0.35, 0.9],
      size: [2.2, 5.4],
      gravity: 220,
    });
    this.showBanner('徐 鸿 儒 伏 诛', '身入影幕 · 一刃断影', 3.0, 'gold');
  }

  /** 士兵池：从挂起处挑一个闲置的 */
  spawnSoldier(arena, side) {
    const s = this.soldierPool.find((x) => !x.active);
    if (!s) return null;
    const x = L.arenaSpawnX(arena, side);
    s.active = true;
    s.dead = false;
    s.isExecuteTarget = false;
    s.executed = false;
    s.hp = C.SOLDIER.maxHp;
    s.maxHp = C.SOLDIER.maxHp;
    s.x = x;
    s.y = 0;
    s.vy = 0;
    s.summoned = false;
    s.burnTime = 0;
    s.burnTick = 0;
    s.vault = null;
    s.facing = this.hero.x >= x ? 1 : -1;
    s.knx = 0;
    s.attackCD = 0.55;
    s.bounds = L.arenaEnemyBounds(arena);
    s.hitDone = new Set();
    s.attackUID = 0;
    s.deadHold = 0;
    s.fadeAlpha = 1;
    s._pfx = { uid: 0, fired: new Set(), stream: new Map() };
    s.animator.load('idle');
    s.uid = this.uidSeq++;
    s.side = side;
    this.soldiers.push(s);
    this.emitBurst(s.x, s.y + 30, 8, {
      palette: DUST_PALETTE,
      speed: [40, 150],
      life: [0.2, 0.4],
      size: [1.8, 3.6],
      gravity: 120,
      angle: Math.PI / 2,
      spread: 2.6,
      blend: 'source-over',
    });
    return s;
  }

  /** 当前存活的二阶段召唤小兵数量 */
  summonedCount() {
    return this.soldiers.filter((s) => s.active && s.summoned && !s.dead).length;
  }

  /** 召唤小兵的落点：场地中心两侧偏移 summonOffset，并避开坑洞/拒马 */
  summonSpawnX(arena, side) {
    const bounds = this.enemyBoundsFor(arena);
    const half = C.SOLDIER.halfWidth;
    const base = clamp(arena.center + (side === 'L' ? -C.BOSS.summonOffset : C.BOSS.summonOffset), bounds.min, bounds.max);
    return this.nearestEnemyStandX(base, half, bounds, side === 'L' ? 1 : -1);
  }

  /** 二阶段召唤一名阴兵（复用士兵 rig/动作；带 summoned 标记） */
  spawnSummon(arena, side) {
    const s = this.spawnSoldier(arena, side);
    if (!s) return null;
    s.summoned = true;
    s.x = this.summonSpawnX(arena, side);
    s.y = 0;
    s.vy = 0;
    s.knx = 0;
    s.vault = null;
    s.attackCD = 0.75;
    s.facing = this.hero.x >= s.x ? 1 : -1;
    s.lastSafe = { x: s.x, y: 0 };
    this.emitBurst(s.x, 50, 20, {
      palette: ['#7a6a8a', '#4a3a5a', '#2a1f3a', '#0f0b14', '#c9a6ff'],
      speed: [50, 250],
      life: [0.3, 0.72],
      size: [2, 5.2],
      gravity: -40,
      blend: 'source-over',
    });
    this.addText(s.x, 205, '阴 兵', { color: '#c9a6ff', size: 24, life: 0.8, vy: 40 });
    // 落地时再补一圈尘土
    this.emitBurst(s.x, 8, 8, {
      palette: DUST_PALETTE,
      speed: [30, 130],
      life: [0.18, 0.36],
      size: [1.6, 3.4],
      gravity: 200,
      angle: Math.PI / 2,
      spread: 2.6,
      blend: 'source-over',
    });
    return s;
  }

  /** Boss 伏诛后驱散所有召唤的阴兵（不计入击破数） */
  dismissSummoned() {
    for (const s of this.soldiers) {
      if (!s.active || !s.summoned || s.dead) continue;
      this.emitBurst(s.x, s.y + 80, 16, {
        palette: ['#7a6a8a', '#4a3a5a', '#2a1f3a', '#0f0b14'],
        speed: [50, 240],
        life: [0.3, 0.7],
        size: [2, 5],
        gravity: -50,
        blend: 'source-over',
      });
      s.active = false;
      s.dead = true;
      s.isExecuteTarget = false;
      s.summoned = false;
      s.vault = null;
      s.y = 0;
      s.vy = 0;
      s.burnTime = 0;
    }
  }

  soldierSetMove(s, id) {
    s.play(id);
    s.attackUID += 1;
    s.hitDone.clear();
  }

  /** 敌人脚下是否有地面（楼台/障碍顶不算；地形坑洞视为无支撑） */
  enemyGroundAt(x, half) {
    for (const s of this.surfaces) {
      if (s.kind !== 'ground' || s.top > 0.5) continue;
      if (this.surfaceOverlaps(s, x, half)) return true;
    }
    return false;
  }

  enemyStandClear(x, half) {
    if (!this.enemyGroundAt(x, half)) return false;
    for (const ob of L.OBSTACLES) {
      if (x + half > ob.x1 && x - half < ob.x2) return false;
    }
    return true;
  }

  /** 在边界内找一个可站立（有地面且不在障碍物内）的最近位置 */
  nearestEnemyStandX(x, half, bounds, preferDir = 0) {
    const lo = bounds?.min ?? L.HERO_MIN_X;
    const hi = bounds?.max ?? L.HERO_MAX_X;
    const base = clamp(x, lo, hi);
    if (this.enemyStandClear(base, half)) return base;
    for (let d = 6; d <= 700; d += 6) {
      const cands = preferDir < 0 ? [base - d, base + d] : [base + d, base - d];
      for (const c of cands) {
        if (c < lo || c > hi) continue;
        if (this.enemyStandClear(c, half)) return c;
      }
    }
    return base;
  }

  moveEnemyX(f, dx) {
    if (!dx) return;
    const half = f.halfWidth || 18;
    const bounds = f.bounds || { min: L.HERO_MIN_X, max: L.HERO_MAX_X };
    let nx = clamp(f.x + dx, bounds.min, bounds.max);
    const air = f.y > 0.5;
    for (const ob of L.OBSTACLES) {
      if (f.y >= ob.top - 0.5) continue;
      if (nx + half > ob.x1 && nx - half < ob.x2) {
        if (dx > 0) nx = Math.min(nx, ob.x1 - half);
        else if (dx < 0) nx = Math.max(nx, ob.x2 + half);
      }
    }
    if (!air) {
      // 地面单位不能走出地面支撑：到坑沿即被拦下（等待翻越或原地保持）
      if (!this.enemyGroundAt(nx, half)) {
        const stepDir = nx > f.x ? 1 : -1;
        let limit = f.x;
        for (const s of this.surfaces) {
          if (s.kind !== 'ground' || s.top > 0.5) continue;
          if (!this.surfaceOverlaps(s, f.x, half)) continue;
          if (stepDir > 0) limit = Math.max(limit, s.x2 + half - 0.01);
          else limit = Math.min(limit, s.x1 - half + 0.01);
        }
        nx = stepDir > 0 ? Math.min(nx, limit) : Math.max(nx, limit);
      }
      if (!this.enemyGroundAt(nx, half)) nx = this.nearestEnemyStandX(nx, half, bounds);
    }
    f.x = nx;
  }

  /** 被坑洞/拒马挡住时，返回翻越后的落点与弧高；无阻挡返回 null */
  vaultTarget(f, dir) {
    const half = f.halfWidth || 18;
    const bounds = f.bounds || { min: L.HERO_MIN_X, max: L.HERO_MAX_X };
    for (const ob of L.OBSTACLES) {
      if (f.y >= ob.top - 0.5) continue;
      if (dir > 0 && Math.abs(f.x + half - ob.x1) <= 5) {
        const toX = clamp(ob.x2 + half + 26, bounds.min, bounds.max);
        if (toX > f.x + 12) return { type: 'obstacle', toX, height: ob.top + 34, obstacle: ob };
      }
      if (dir < 0 && Math.abs(f.x - half - ob.x2) <= 5) {
        const toX = clamp(ob.x1 - half - 26, bounds.min, bounds.max);
        if (toX < f.x - 12) return { type: 'obstacle', toX, height: ob.top + 34, obstacle: ob };
      }
    }
    const nx = f.x + dir * 10;
    if (this.enemyGroundAt(f.x, half) && !this.enemyGroundAt(nx, half)) {
      for (const p of L.PITS) {
        if (nx > p.x1 - half && nx < p.x2 + half) {
          const toX = clamp(dir > 0 ? p.x2 + half + 26 : p.x1 - half - 26, bounds.min, bounds.max);
          if ((dir > 0 && toX > f.x + 12) || (dir < 0 && toX < f.x - 12)) {
            return { type: 'pit', toX, height: 110 };
          }
        }
      }
    }
    return null;
  }

  /** 小兵 / Boss 的翻越（脚本化弧线，不改变其动作资源） */
  startEnemyVault(f, dir, info) {
    f.vault = {
      t: 0,
      dur: f.kind === 'boss' ? 0.62 : 0.52,
      fromX: f.x,
      toX: info.toX,
      height: info.height,
    };
    f.facing = dir;
  }

  updateEnemyVault(f, dt) {
    const v = f.vault;
    if (!v) return false;
    v.t += dt;
    const u = clamp(v.t / v.dur, 0, 1);
    f.x = v.fromX + (v.toX - v.fromX) * u;
    f.y = 4 * v.height * u * (1 - u);
    if (u >= 1) {
      f.vault = null;
      f.y = 0;
      f.vy = 0;
      const half = f.halfWidth || 18;
      if (!this.enemyStandClear(f.x, half)) f.x = this.nearestEnemyStandX(f.x, half, f.bounds, f.facing);
      return false;
    }
    return true;
  }

  applyEnemyRootMotion(f, prevT, t) {
    const anim = f.animator;
    const move = anim.move;
    if (!move || move.loop) return;
    const a = anim.rootMotionAt(prevT);
    const b = anim.rootMotionAt(t);
    const eff = f.effectiveFacing;
    const dx = (b.x - a.x) * eff;
    const dy = -(b.y - a.y);
    if (dx) this.moveEnemyX(f, dx);
    if (dy) f.y += dy;
  }

  updateSoldiers(dt) {
    for (const s of this.soldiers) {
      if (!s.active) continue;
      this.updateSoldier(s, dt);
    }
    // 轻量分离：避免小兵彼此叠在一起，也避免贴脸穿过主角
    const live = this.soldiers.filter((s) => s.active && !s.dead && !s.isExecuteTarget);
    for (let i = 0; i < live.length; i += 1) {
      for (let j = i + 1; j < live.length; j += 1) {
        const a = live[i];
        const b = live[j];
        const dx = b.x - a.x;
        const dist = Math.abs(dx);
        if (dist >= 46) continue;
        const dir = dx !== 0 ? Math.sign(dx) : (i % 2 ? 1 : -1);
        const push = (46 - dist) * 0.5 * Math.min(1, dt * 8);
        this.moveEnemyX(a, -dir * push);
        this.moveEnemyX(b, dir * push);
      }
    }
    const hero = this.hero;
    if (hero && !hero.dead && hero.onGround && !hero.chargeActive) {
      for (const s of live) {
        if (s.animator.move?.id === 'death') continue;
        const dx = s.x - hero.x;
        const dist = Math.abs(dx);
        if (dist >= 40) continue;
        const dir = dx !== 0 ? Math.sign(dx) : (s.side === 'L' ? -1 : 1);
        this.moveEnemyX(s, dir * (40 - dist) * Math.min(1, dt * 9));
      }
    }
  }

  updateSoldier(s, dt) {
    const anim = s.animator;
    if (s.dead) {
      const prevT = anim.time;
      anim.advance(dt);
      this.applyEnemyRootMotion(s, prevT, anim.time);
      if (anim.time >= anim.duration - 1e-4) {
        s.deadHold += dt;
        s.fadeAlpha = 1 - clamp((s.deadHold - 0.25) / 0.5, 0, 1);
        if (s.deadHold > 0.8) {
          s.active = false;
          s.fadeAlpha = 0;
        }
      }
      return;
    }
    if (s.isExecuteTarget) return;
    if (this.cinematicTimer > 0 || this.hero.dead) return;
    // 翻越坑洞 / 矮拒马：脚本化弧线（期间不攻击、不受地形阻挡）
    if (s.vault) {
      const still = this.updateEnemyVault(s, dt);
      anim.advance(dt);
      if (!still) {
        s.play('idle');
        s.attackCD = Math.max(s.attackCD, 0.25);
      }
      return;
    }
    // 浮空（满蓄重击）：小兵被击飞后受重力落回地面
    if (s.y > 0 || s.vy) {
      s.vy -= C.GRAVITY * dt;
      s.y += s.vy * dt;
      if (s.y <= 0) {
        s.y = 0;
        s.vy = 0;
        const half = s.halfWidth || 18;
        if (!this.enemyGroundAt(s.x, half)) s.x = this.nearestEnemyStandX(s.x, half, s.bounds);
      }
    }
    const prevT = anim.time;
    const act = anim.move?.id || 'idle';
    const busy = act === 'attack' || act === 'hit';
    s.attackCD = Math.max(0, s.attackCD - dt);
    s.knx *= Math.exp(-7 * dt);
    if (Math.abs(s.knx) < 1) s.knx = 0;

    if (busy) {
      anim.advance(dt);
      this.applyEnemyRootMotion(s, prevT, anim.time);
      this.moveEnemyX(s, s.knx * dt);
      if (anim.time >= anim.duration - 1e-4) {
        s.play('idle');
        s.attackCD = Math.max(s.attackCD, C.SOLDIER.attackCooldown * 0.8);
      }
      return;
    }
    const hero = this.hero;
    const dx = hero.x - s.x;
    const adist = Math.abs(dx);
    s.facing = dx >= 0 ? 1 : -1;
    if (adist > C.SOLDIER.attackRange) {
      if (act !== 'move') s.play('move');
      anim.advance(dt);
      const dir = Math.sign(dx) || 1;
      const want = dir * C.SOLDIER.speed * dt + s.knx * dt;
      const beforeX = s.x;
      this.moveEnemyX(s, want);
      if (s.y <= 0.5 && Math.abs(want) > 0.2 && Math.abs(s.x - beforeX) < Math.abs(want) * 0.35) {
        const info = this.vaultTarget(s, dir);
        if (info) this.startEnemyVault(s, dir, info);
      }
    } else {
      if (act !== 'idle') s.play('idle');
      anim.advance(dt);
      this.moveEnemyX(s, s.knx * dt);
      // 主角在高处（楼台/跳跃）时不空挥，等其落地再出枪
      if (s.attackCD <= 0 && hero.y < 80 && s.y <= 0.5) {
        s.facing = dx >= 0 ? 1 : -1;
        this.soldierSetMove(s, 'attack');
      }
    }
  }

  updateCleanup() {
    let changed = false;
    for (const s of this.soldiers) if (!s.active) changed = true;
    if (changed) this.soldiers = this.soldiers.filter((s) => s.active);
  }

  /* ================================================================== */
  /* Boss AI                                                             */
  /* ================================================================== */

  startBossMove(b, id) {
    b.facing = this.hero.x >= b.x ? 1 : -1;
    b.play(id);
    b.attackUID += 1;
    b.hitDone.clear();
    b.attackUID = b.attackUID || 1;
    b.moveFlags = { arrows: new Set(), mistDone: false, summonDone: false };
    b._pfx = { uid: b.attackUID, fired: new Set(), stream: new Map() };
    if (id === 'phase') {
      b.y = 0;
      this.shake = Math.max(this.shake, 12);
      this.flash = Math.max(this.flash, 0.4);
    }
  }

  chooseBossMove(b, dist) {
    const candidates = [];
    for (const [id, move] of Object.entries(BOSS_MOVESET)) {
      if (id === 'phase' || id === 'hit' || id === 'stagger' || id === 'die') continue;
      const ai = move.ai;
      if (!ai) continue;
      if ((move.phase ?? 1) > b.phase) continue;
      if (dist < ai.range[0] - 20 || dist > ai.range[1] + 20) continue;
      if ((b.cooldowns[id] || 0) > 0) continue;
      // 二阶段召唤：同场阴兵达到上限时不再选召
      if (id === 'summon' && this.summonedCount() >= C.BOSS.summonMax) continue;
      candidates.push({ id, weight: ai.weight ?? 1 });
    }
    if (!candidates.length) return null;
    let total = 0;
    for (const c of candidates) total += c.weight;
    let roll = Math.random() * total;
    for (const c of candidates) {
      roll -= c.weight;
      if (roll <= 0) return c;
    }
    return candidates[candidates.length - 1];
  }

  finishBossMove(b, act) {
    const raw = BOSS_MOVESET[act];
    const ai = raw?.ai;
    if (act === 'phase') {
      b.phase = 2;
      b.phase2Started = true;
      b.attackCD = 0.55;
      b.y = 0;
      b.play('idle');
      this.showBanner('妖 法 · 怒 潮', '徐鸿儒进入第二阶段', 2.4, 'red');
      this.emitBurst(b.x, b.y + 140, 40, {
        palette: RED_PALETTE,
        speed: [120, 520],
        life: [0.35, 0.85],
        size: [2.2, 5.2],
        gravity: 160,
      });
      this.shake = Math.max(this.shake, 16);
      return;
    }
    if (act === 'hit') {
      b.attackCD = Math.max(b.attackCD, 0.3);
      b.y = 0;
      b.play('idle');
      return;
    }
    if (ai?.cooldown) b.cooldowns[act] = ai.cooldown * (b.phase === 2 ? C.BOSS.cooldownPhase2 : 1);
    // 连招派生
    if (ai?.chain?.length && !this.hero.dead) {
      for (const chainId of ai.chain) {
        const chainMove = BOSS_MOVESET[chainId];
        const chainAi = chainMove?.ai;
        if (!chainAi) continue;
        if ((chainMove.phase ?? 1) > b.phase) continue;
        const dist = Math.abs(this.hero.x - b.x);
        if (dist < chainAi.range[0] - 20 || dist > chainAi.range[1] + 20) continue;
        if ((b.cooldowns[chainId] || 0) > 0) continue;
        if (Math.random() < 0.62) {
          this.startBossMove(b, chainId);
          return;
        }
        break;
      }
    }
    b.attackCD = Math.max(b.attackCD, 0.32);
    b.y = 0;
    b.facing = this.hero.x >= b.x ? 1 : -1;
    b.play('idle');
  }

  updateBoss(dt) {
    const b = this.boss;
    if (!b?.active) return;
    const anim = b.animator;
    if (b.dead) {
      const prevT = anim.time;
      anim.advance(dt);
      this.applyEnemyRootMotion(b, prevT, anim.time);
      return;
    }
    if (b.isExecuteTarget) return;
    if (this.cinematicTimer > 0 && !this.hero.dead) return;
    const prevT = anim.time;
    const act = anim.move?.id || 'idle';
    // 翻越战斗场景陷阱（坑洞 / 矮拒马）
    if (b.vault) {
      const still = this.updateEnemyVault(b, dt);
      anim.advance(dt);
      if (!still) {
        b.play('idle');
        b.attackCD = Math.max(b.attackCD, 0.3);
      }
      return;
    }
    const combatMoves = [
      'slash1', 'slash2', 'thrust', 'leap', 'arrows', 'dashSlash', 'whirl', 'heavy', 'arrowRain', 'summon', 'mist', 'phase', 'hit',
    ];
    const arena = this.arenas[this.bossArenaIndex];
    if (combatMoves.includes(act)) {
      // 飞行道具 / 现身等特殊事件（用 prevT→t 跨点）
      this.bossMoveEvents(b, act, prevT, dt);
      anim.advance(dt);
      this.applyEnemyRootMotion(b, prevT, anim.time);
      this.actorParticles(b, prevT, anim.time, dt);
      const bounds = b.bounds || this.enemyBoundsFor(arena);
      b.x = clamp(b.x, bounds.min, bounds.max);
      if (anim.time >= anim.duration - 1e-4) {
        this.finishBossMove(b, act);
      }
      return;
    }
    // idle / walk
    b.attackCD = Math.max(0, b.attackCD - dt);
    for (const key of Object.keys(b.cooldowns)) b.cooldowns[key] = Math.max(0, b.cooldowns[key] - dt);
    b.knx *= Math.exp(-7 * dt);
    if (Math.abs(b.knx) < 1) b.knx = 0;

    if (b.phase === 1 && !b.phase2Started && b.hp <= b.maxHp * C.BOSS.phase2At) {
      b.phase2Started = true;
      this.startBossMove(b, 'phase');
      return;
    }
    const hero = this.hero;
    const dx = hero.x - b.x;
    const adist = Math.abs(dx);
    b.facing = dx >= 0 ? 1 : -1;
    const speed = b.phase === 2 ? C.BOSS.walkSpeedPhase2 : C.BOSS.walkSpeed;
    if (adist > 150) {
      if (act !== 'walk') b.play('walk');
      anim.advance(dt);
      const dir = Math.sign(dx) || 1;
      const want = dir * speed * dt + b.knx * dt;
      const beforeX = b.x;
      this.moveEnemyX(b, want);
      if (b.y <= 0.5 && Math.abs(want) > 0.2 && Math.abs(b.x - beforeX) < Math.abs(want) * 0.35) {
        const info = this.vaultTarget(b, dir);
        if (info) this.startEnemyVault(b, dir, info);
      }
    } else {
      if (act !== 'idle') b.play('idle');
      anim.advance(dt);
      this.moveEnemyX(b, b.knx * dt);
    }
    if (b.y !== 0) b.y *= Math.exp(-12 * dt);
    if (b.attackCD <= 0 && !hero.dead) {
      const pick = this.chooseBossMove(b, adist);
      if (pick) this.startBossMove(b, pick.id);
      else b.attackCD = 0.25;
    }
  }

  bossMoveEvents(b, act, prevT, dt) {
    const raw = BOSS_MOVESET[act];
    if (!raw) return;
    // 预测推进后的时间；用 moveFlags 防重，避免同一事件重复触发
    const nowT = Math.min(b.animator.duration, b.animator.time + dt);
    if (act === 'mist') {
      if (!b.moveFlags.mistDone && nowT >= 0.3) {
        b.moveFlags.mistDone = true;
        const arena = this.arenas[this.bossArenaIndex];
        const bounds = b.bounds || this.enemyBoundsFor(arena);
        let target = this.hero.x - this.hero.facing * 160;
        if (target < bounds.min || target > bounds.max) target = this.hero.x + this.hero.facing * 160;
        target = this.nearestEnemyStandX(target, b.halfWidth || 28, bounds, this.hero.x >= b.x ? 1 : -1);
        this.emitBurst(b.x, b.y + 120, 26, {
          palette: ['#7a6a60', '#4a3c36', '#2a201c', '#0f0b0a'],
          speed: [80, 300],
          life: [0.35, 0.8],
          size: [2.4, 6],
          gravity: -60,
          blend: 'source-over',
        });
        b.x = target;
        b.y = 0;
        b.facing = this.hero.x >= b.x ? 1 : -1;
        this.emitBurst(b.x, b.y + 120, 20, {
          palette: ['#7a6a60', '#4a3c36', '#2a201c', '#0f0b0a'],
          speed: [60, 240],
          life: [0.3, 0.7],
          size: [2.2, 5.2],
          gravity: -40,
          blend: 'source-over',
        });
      }
    }
    // 二阶段「召阴兵」：0.80s 在场地两侧召出小兵（同场上限 summonMax）
    if (raw.summon) {
      if (!b.moveFlags.summonDone && nowT >= raw.summon.at) {
        b.moveFlags.summonDone = true;
        const arena = this.arenas[this.bossArenaIndex];
        const want = raw.summon.count ?? 2;
        let slots = Math.max(0, C.BOSS.summonMax - this.summonedCount());
        let spawned = 0;
        for (let i = 0; i < want && slots > 0; i += 1) {
          const side = i % 2 === 0 ? 'L' : 'R';
          const s = this.spawnSummon(arena, side);
          if (s) {
            spawned += 1;
            slots -= 1;
          }
        }
        if (spawned > 0) {
          this.shake = Math.max(this.shake, 8);
          this.flash = Math.max(this.flash, 0.12);
          this.addText(b.x, b.y + 240, '阴 兵 出 阵', { color: '#c9a6ff', size: 30, life: 1.0, vy: 40 });
        }
      }
    }
    if (raw.projectiles) {
      const dir = b.facing;
      for (let i = 0; i < raw.projectiles.length; i += 1) {
        const p = raw.projectiles[i];
        if (b.moveFlags.arrows.has(i)) continue;
        if (nowT >= p.t) {
          b.moveFlags.arrows.add(i);
          const sx = b.x + dir * 55;
          const sy = b.y + -(p.y ?? -150);
          const speed = Math.abs(p.vx ?? p.speed ?? 420);
          this.projectiles.push({
            kind: 'arrow',
            x: sx,
            y: sy,
            vx: dir * speed,
            w: p.size?.w ?? 110,
            h: p.size?.h ?? 32,
            damage: p.damage ?? 8,
            knockback: p.knockback ?? 60,
            life: p.life ?? 1.8,
            dir,
          });
          this.emitBurst(sx, sy, 6, {
            palette: SPARK_PALETTE,
            speed: [40, 160],
            life: [0.15, 0.32],
            size: [1.4, 3],
            gravity: 100,
            angle: dir > 0 ? 0 : Math.PI,
          });
          this.shake = Math.max(this.shake, 3);
        }
      }
    }
  }

  /* ================================================================== */
  /* 投射物 / 飞行道具 / 火区                                             */
  /* ================================================================== */

  updateProjectiles(dt) {
    if (!this.projectiles.length) return;
    const hero = this.hero;
    const hb = { x1: hero.x - C.HERO.halfWidth, x2: hero.x + C.HERO.halfWidth, y1: hero.y, y2: hero.y + C.HERO.height };
    const next = [];
    for (const p of this.projectiles) {
      p.life -= dt;
      p.x += p.vx * dt;
      if (p.life <= 0) continue;
      const box = {
        x1: p.x - p.w / 2,
        x2: p.x + p.w / 2,
        y1: p.y - p.h / 2,
        y2: p.y + p.h / 2,
      };
      // 视野外移除
      if (Math.abs(p.x - this.cameraX) > C.VIEW_W / C.PPU) continue;
      if (!hero.dead && !this.heroInvulnerable() && overlap(box, hb)) {
        // 把箭的命中换算成一次普通受击
        this.hurtHero(null, { damage: p.damage, knockback: p.knockback }, p.dir);
        this.emitBurst(p.x, p.y, 10, {
          palette: SPARK_PALETTE,
          speed: [80, 300],
          life: [0.18, 0.45],
          size: [1.8, 4],
          gravity: 260,
        });
        continue;
      }
      next.push(p);
    }
    this.projectiles = next;
  }

  updateThrowables(dt) {
    if (!this.throwables.length) return;
    for (const th of this.throwables) {
      th.elapsed += dt;
    }
    const remaining = [];
    for (const th of this.throwables) {
      if (th.elapsed >= th.flight + th.linger) {
        if (!th.landed) this.landThrowable(th);
        continue;
      }
      if (!th.landed && th.elapsed >= th.flight) {
        th.landed = true;
        this.landThrowable(th);
      }
      remaining.push(th);
    }
    this.throwables = remaining;
  }

  throwMolotov() {
    const hero = this.hero;
    const use = hero.animator.move?.use;
    const throwCfg = use?.throw || { distance: 120, arc: 80, flight: 0.42 };
    const fireCfg = use?.fire || C.FIRE;
    const hand = hero.nodePointWorld('handF', 20, 55);
    const startX = hero.x + hero.facing * 24;
    const startY = hero.y + 150;
    let targetX = hero.x + hero.facing * (throwCfg.distance || 120);
    targetX = this.clampToGround(targetX, hero.facing);
    this.throwables.push({
      startX,
      startY,
      targetX,
      targetY: 0,
      elapsed: 0,
      flight: throwCfg.flight || 0.42,
      linger: 0.05,
      arc: throwCfg.arc ?? 80,
      landed: false,
      dir: hero.facing,
      fire: {
        radius: fireCfg.radius ?? 55,
        duration: fireCfg.duration ?? 4,
        interval: fireCfg.interval ?? 0.5,
        damage: fireCfg.damage ?? 5,
      },
      // 起点手部仅用于视觉参考（保持简单不用）
      handX: hand?.x ?? startX,
      handY: hand?.y ?? startY,
    });
  }

  landThrowable(th) {
    const fire = th.fire;
    const existing = this.fires.find((z) => Math.abs(z.x - th.targetX) < 28);
    if (existing) {
      existing.until = Math.max(existing.until, this.time + fire.duration);
      existing.nextTick = Math.min(existing.nextTick, this.time + 0.2);
    } else {
      this.fires.push({
        x: th.targetX,
        y: 0,
        radius: fire.radius,
        duration: fire.duration,
        interval: fire.interval,
        damage: fire.damage,
        height: C.FIRE.height,
        until: this.time + fire.duration,
        nextTick: this.time + 0.15,
        seed: Math.random() * 1000,
      });
    }
    this.emitBurst(th.targetX, 12, 26, {
      palette: SPARK_PALETTE,
      speed: [80, 320],
      life: [0.25, 0.65],
      size: [2, 4.6],
      gravity: 180,
    });
    this.emitBurst(th.targetX, 30, 14, {
      palette: ['#5a5048', '#3a332e', '#221d1a'],
      speed: [30, 120],
      life: [0.4, 0.8],
      size: [3, 7],
      gravity: -50,
      angle: Math.PI / 2,
      spread: 2.2,
      blend: 'source-over',
    });
    this.shake = Math.max(this.shake, 6);
  }

  clampToGround(x, dir) {
    let nx = clamp(x, L.HERO_MIN_X, L.HERO_MAX_X);
    for (let k = 0; k < 3; k += 1) {
      let hit = null;
      for (const p of L.PITS) {
        if (nx > p.x1 - 12 && nx < p.x2 + 12) {
          hit = p;
          break;
        }
      }
      if (!hit) break;
      nx = dir >= 0 ? hit.x1 - 26 : hit.x2 + 26;
      nx = clamp(nx, L.HERO_MIN_X, L.HERO_MAX_X);
    }
    return nx;
  }

  updateFires(dt) {
    if (!this.fires.length) return;
    this.fires = this.fires.filter((z) => this.time <= z.until);
    const hero = this.hero;
    for (const z of this.fires) {
      // 余烬
      if (Math.random() < dt * 16) {
        const ex = z.x + (Math.random() - 0.5) * z.radius * 1.5;
        this.emitBurst(ex, 20 + Math.random() * 40, 1, {
          palette: SPARK_PALETTE,
          speed: [20, 70],
          life: [0.35, 0.8],
          size: [1.2, 2.8],
          gravity: -30,
          angle: Math.PI / 2,
          spread: 0.9,
        });
      }
      // 接触火焰：进入点燃状态；长时间接触只刷新剩余时间（不叠加）
      for (const target of this.enemiesAlive()) {
        if (target.dead || target.isExecuteTarget) continue;
        const hw = target.halfWidth || 20;
        if (target.x + hw < z.x - z.radius || target.x - hw > z.x + z.radius) continue;
        if (target.y > z.height) continue;
        if (target.kind === 'boss' && target.animator.getState().invuln) continue;
        this.ignite(target);
      }
      const heroInFire = Boolean(
        hero && !hero.dead
        && !(hero.x + C.HERO.halfWidth < z.x - z.radius || hero.x - C.HERO.halfWidth > z.x + z.radius)
        && hero.y <= z.height,
      );
      if (heroInFire) this.ignite(hero);
      while (this.time >= z.nextTick) {
        z.nextTick += z.interval;
        if (this.time > z.until) break;
        for (const target of this.enemiesAlive()) {
          if (target.dead || target.isExecuteTarget) continue;
          const hw = target.halfWidth || 20;
          if (target.x + hw < z.x - z.radius || target.x - hw > z.x + z.radius) continue;
          if (target.y > z.height) continue;
          const invuln = target.kind === 'boss' && target.animator.getState().invuln;
          if (invuln) continue;
          this.fireDamage(target, z.damage);
        }
        // 火焰本身同样会伤害玩家（环境伤害，无视闪避/受击无敌帧）
        if (hero && !hero.dead && heroInFire) this.envDamageHero(z.damage, 'fire');
      }
    }
  }

  /** 点燃：单层状态；再次接触只刷新剩余时间，不叠加、不重置跳伤节奏 */
  ignite(target) {
    if (!target || target.dead) return;
    if (target.kind === 'boss' && target.animator?.getState().invuln) return;
    if (!(target.burnTime > 0)) {
      target.burnTime = C.BURN.duration;
      target.burnTick = C.BURN.firstTick;
    } else {
      target.burnTime = Math.max(target.burnTime, C.BURN.duration);
    }
  }

  updateBurns(dt) {
    this.tickBurn(this.hero, dt, 'hero');
    for (const s of this.soldiers) if (s.active) this.tickBurn(s, dt, 'enemy');
    if (this.boss?.active) this.tickBurn(this.boss, dt, 'enemy');
  }

  tickBurn(target, dt, team) {
    if (!target) return;
    if (target.dead || !(target.burnTime > 0)) {
      if (target) target.burnTime = 0;
      return;
    }
    target.burnTime = Math.max(0, target.burnTime - dt);
    target.burnTick = (target.burnTick ?? 0) - dt;
    // 余烬视觉
    if (Math.random() < dt * 8) {
      this.emitBurst(target.x + (Math.random() - 0.5) * 26, target.y + 80 + Math.random() * 80, 1, {
        palette: SPARK_PALETTE,
        speed: [20, 90],
        life: [0.25, 0.5],
        size: [1.2, 2.8],
        gravity: -50,
        angle: Math.PI / 2,
        spread: 0.8,
      });
    }
    if (target.burnTick > 0) return;
    target.burnTick += C.BURN.tickInterval;
    if (target.burnTime <= 0) return;
    if (team === 'hero') {
      this.envDamageHero(C.BURN.damage, 'burn');
    } else {
      if (target.isExecuteTarget) return;
      if (target.kind === 'boss' && target.animator?.getState().invuln) return;
      this.fireDamage(target, C.BURN.damage, { color: '#ff9a4a', size: 20 });
    }
  }

  /** 火焰/灼烧对玩家造成环境伤害：无视闪避/受击无敌帧，不打断动作、不造成受击硬直 */
  envDamageHero(amount, source = 'fire') {
    const hero = this.hero;
    if (!hero || hero.dead || !(amount > 0)) return;
    hero.hp = Math.max(0, hero.hp - amount);
    this.stats.damageTaken += amount;
    this.addText(hero.x, hero.y + 225, `-${amount}`, {
      color: source === 'burn' ? '#ff9a4a' : '#ffb050',
      size: source === 'burn' ? 24 : 28,
      life: 0.72,
      vy: 62,
    });
    this.emitBurst(hero.x, hero.y + 96, source === 'burn' ? 4 : 8, {
      palette: SPARK_PALETTE,
      speed: [30, 170],
      life: [0.18, 0.42],
      size: [1.4, 3.2],
      gravity: 130,
      angle: Math.PI / 2,
      spread: 2.2,
    });
    if (source === 'fire') this.shake = Math.max(this.shake, 4);
    else this.shake = Math.max(this.shake, 2);
    if (hero.hp <= 0) this.killHero();
  }

  fireDamage(target, damage, { color = '#ffb050', size = 22 } = {}) {
    if (target.dead || target.isExecuteTarget) return;
    target.hp = Math.max(0, target.hp - damage);
    this.stats.damageDealt += damage;
    this.addText(target.x + (Math.random() - 0.5) * 30, target.y + (target.height || 190) * 0.7, String(damage), {
      color,
      size,
      life: 0.6,
      vy: 55,
    });
    this.emitBurst(target.x, target.y + 60, 4, {
      palette: SPARK_PALETTE,
      speed: [40, 160],
      life: [0.2, 0.4],
      size: [1.4, 3],
      gravity: 120,
    });
    if (target.hp <= 0) {
      if (target.kind === 'boss') this.killBoss(target, false);
      else this.killSoldier(target, false);
    }
  }

  /* ================================================================== */
  /* 战斗流程                                                            */
  /* ================================================================== */

  startBattle(index) {
    const arena = this.arenas[index];
    arena.triggered = true;
    this.battle = { arenaIndex: index, waveIndex: -1, phase: 'gap', gap: 1.0, queue: [] };
    this.flash = Math.max(this.flash, 0.16);
    const bounds = L.arenaHeroBounds(arena);
    // 主角到达场地中心才开战：不再强制传送到左侧站位，镜头从当前位置平滑锁到场地中心
    this.hero.x = clamp(this.hero.x, bounds.min, bounds.max);
    this.hero.kvx = 0;
    this.checkpoint = { x: clamp(this.hero.x, bounds.min, bounds.max), arenaIndex: index };
    this.startCameraPan(arena.center, 0.45);
    if (arena.boss) {
      this.bossArenaIndex = index;
      this.spawnBoss(arena);
      this.showBanner('决 战 · 徐 鸿 儒', '妖道乱世 · 一刃断影', 2.6, 'red');
      this.battle.phase = 'boss';
    } else {
      this.showBanner(arena.title, `${arena.subtitle} · 左右两侧小兵依次冲上`, 2.0, 'red');
    }
  }

  spawnBoss(arena) {
    const b = this.boss;
    b.active = true;
    b.dead = false;
    b.isExecuteTarget = false;
    b.hp = C.BOSS.maxHp;
    b.maxHp = C.BOSS.maxHp;
    b.phase = 1;
    b.phase2Started = false;
    b.x = arena.bossSpawnX;
    b.y = 0;
    b.facing = -1;
    b.knx = 0;
    b.attackCD = 1.1;
    b.cooldowns = {};
    b.hitDone = new Set();
    b.attackUID = 0;
    b._pfx = { uid: 0, fired: new Set(), stream: new Map() };
    b.bounds = this.enemyBoundsFor(arena);
    b.deathTimer = 0;
    b.barGhost = C.BOSS.maxHp;
    b.burnTime = 0;
    b.burnTick = 0;
    b.vault = null;
    b.uid = this.uidSeq++;
    b.animator.load('idle');
    this.emitBurst(b.x, 60, 18, {
      palette: ['#5a5048', '#3a332e', '#221d1a', '#0f0b0a'],
      speed: [60, 260],
      life: [0.35, 0.8],
      size: [2.4, 6],
      gravity: -30,
      blend: 'source-over',
    });
  }

  startWave(arena, index) {
    const b = this.battle;
    if (!b) return;
    b.phase = 'wave';
    b.waveIndex = index;
    b.queue = arena.waves[index].map((sp, i) => ({ t: 0.75 + i * 0.65, side: sp.side }));
  }

  updateBattle(dt) {
    if (this.battle) {
      const b = this.battle;
      const arena = this.arenas[b.arenaIndex];
      if (arena.boss) {
        if (this.boss?.active && !this.boss.dead) {
          // 血条残影缓降
          this.boss.barGhost = this.boss.barGhost == null ? this.boss.hp : this.boss.barGhost;
        }
        return;
      }
      if (b.phase === 'gap') {
        b.gap -= dt;
        if (b.gap <= 0) {
          const next = b.waveIndex + 1;
          if (next >= arena.waves.length) {
            this.finishArena(b.arenaIndex);
          } else {
            this.startWave(arena, next);
          }
        }
      } else if (b.phase === 'wave') {
        for (let i = b.queue.length - 1; i >= 0; i -= 1) {
          b.queue[i].t -= dt;
          if (b.queue[i].t <= 0) {
            // 小兵池暂时占满（上一波还在消散）时等 0.2s 再出场，避免漏刷
            if (this.spawnSoldier(arena, b.queue[i].side)) b.queue.splice(i, 1);
            else b.queue[i].t = 0.2;
          }
        }
        const alive = this.soldiers.some((s) => s.active && !s.dead);
        if (!b.queue.length && !alive) {
          b.phase = 'gap';
          b.gap = 0.8;
        }
      }
      return;
    }
    if (this.hero.dead || this.status !== 'playing') return;
    // 触发下一场战斗：主角走到战斗场地正中心才开始（避免入场镜头瞬移）
    const nextIndex = this.arenas.findIndex((a) => !a.cleared);
    if (nextIndex >= 0 && this.hero.x >= this.arenas[nextIndex].center) {
      this.startBattle(nextIndex);
      return;
    }
    // 追逐横幅
    if (!this.story.chase1 && this.hero.x >= L.STORY.chase1X) {
      this.story.chase1 = true;
      this.showBanner(L.STORY.chase1.text, L.STORY.chase1.sub, 2.3, 'gold');
    }
    // 第二、三段追逐提示（避开刚清场的横幅）
    if (!this.story.chase2 && this.arenas[0].cleared && !this.arenas[1].cleared && this.hero.x >= 2470) {
      this.story.chase2 = true;
      this.showBanner(L.STORY.chase2.text, L.STORY.chase2.sub, 2.2, 'gold');
    }
    if (!this.story.chase3 && this.arenas[1].cleared && !this.arenas[2].cleared && this.hero.x >= 3905) {
      this.story.chase3 = true;
      this.showBanner(L.STORY.chase3.text, L.STORY.chase3.sub, 2.2, 'gold');
    }
  }

  finishArena(index) {
    const arena = this.arenas[index];
    if (!arena || arena.cleared) return;
    arena.cleared = true;
    arena.triggered = true;
    this.battle = null;
    // 战斗结束：镜头从场地中心平滑平移回主角，再恢复跟随
    this.startCameraPanToHero(0.9);
    this.hero.potions = Math.min(C.HERO.potionMax, this.hero.potions + 1);
    this.checkpoint = { x: Math.max(arena.x1 + 60, arena.x2 - 90), arenaIndex: null };
    this.showBanner(arena.clearText, arena.clearSub, 2.6, 'gold');
    this.emitBurst(this.hero.x, this.hero.y + 140, 22, {
      palette: GOLD_PALETTE,
      speed: [60, 260],
      life: [0.35, 0.8],
      size: [2, 4.4],
      gravity: 40,
      angle: Math.PI / 2,
      spread: 3.6,
    });
    this.addText(this.hero.x, this.hero.y + 240, '药 +1', { color: '#9af2b2', size: 26, life: 1.0, vy: 50 });
  }

  /* ================================================================== */
  /* 镜头 / 相机                                                         */
  /* ================================================================== */

  /** 镜头平滑平移：to 为固定目标；to=null 时平滑追随主角当前位置（战斗结束回位） */
  startCameraPan(to, dur = 0.9) {
    this.cameraPan = { t: 0, dur, from: this.cameraX, to };
  }

  startCameraPanToHero(dur = 0.9) {
    this.cameraPan = { t: 0, dur, from: this.cameraX, to: null };
  }

  updateCamera(dt = 0) {
    if (this.status === 'title') {
      this.cameraX = this.hero?.x ?? L.HERO_START_X;
      this.cameraPan = null;
      return;
    }
    if (this.cameraPan) {
      const pan = this.cameraPan;
      pan.t += dt;
      const k = clamp(pan.t / pan.dur, 0, 1);
      const e = k * k * (3 - 2 * k);
      const to = pan.to != null ? pan.to : (this.hero?.x ?? pan.from);
      this.cameraX = pan.from + (to - pan.from) * e;
      if (k >= 1) {
        this.cameraX = to;
        this.cameraPan = null;
      }
    } else if (this.battle) {
      const arena = this.arenas[this.battle.arenaIndex];
      this.cameraX = arena.center;
    } else if (this.hero) {
      this.cameraX = this.hero.x;
    }
    if (this.hero) {
      const arena = this.arenaBattle;
      if (arena) {
        const bounds = L.arenaHeroBounds(arena);
        this.hero.x = clamp(this.hero.x, bounds.min, bounds.max);
      }
    }
  }

  /* ================================================================== */
  /* 粒子 / 飘字 / 残影 / 横幅                                            */
  /* ================================================================== */

  emitBurst(x, y, count, opts = {}) {
    const {
      palette = SPARK_PALETTE,
      speed = [120, 320],
      life = [0.2, 0.45],
      size = [1.6, 3.6],
      gravity = 600,
      blend = 'lighter',
      angle = null,
      spread = Math.PI * 2,
      drag = 1.4,
    } = opts;
    const n = Math.max(0, Math.min(80, Math.round(count)));
    for (let i = 0; i < n; i += 1) {
      const a = angle == null ? Math.random() * TAU : angle + (Math.random() - 0.5) * spread;
      const sp = speed[0] + Math.random() * (speed[1] - speed[0]);
      const lf = life[0] + Math.random() * (life[1] - life[0]);
      const sz = size[0] + Math.random() * (size[1] - size[0]);
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: lf,
        maxLife: lf,
        size: sz,
        color: palette[Math.floor(Math.random() * palette.length)],
        gravity,
        blend,
        drag,
      });
    }
    if (this.particles.length > 900) this.particles.splice(0, this.particles.length - 900);
  }

  updateParticles(dt) {
    if (!this.particles.length) return;
    const next = [];
    for (const p of this.particles) {
      p.life -= dt;
      if (p.life <= 0) continue;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy -= p.gravity * dt;
      if (p.drag) {
        const k = Math.exp(-p.drag * dt);
        p.vx *= k;
        p.vy *= k;
      }
      next.push(p);
    }
    this.particles = next;
  }

  updateTexts(dt) {
    if (!this.texts.length) return;
    const next = [];
    for (const t of this.texts) {
      t.age += dt;
      if (t.age >= t.life) continue;
      t.y += t.vy * dt;
      next.push(t);
    }
    this.texts = next;
  }

  addText(x, y, text, { color = '#ffe9c0', size = 28, life = 0.8, vy = 60 } = {}) {
    this.texts.push({ x, y, text, color, size, life, vy, age: 0 });
    if (this.texts.length > 40) this.texts.shift();
  }

  updateAfterimages(dt) {
    if (!this.ghosts.length) return;
    const next = [];
    for (const g of this.ghosts) {
      g.age += dt;
      if (g.age >= g.fade) continue;
      next.push(g);
    }
    this.ghosts = next;
  }

  showBanner(text, sub = '', duration = 2.4, tone = 'gold') {
    this.banner = { text, sub, duration, tone, elapsed: 0 };
  }

  /** 招式粒子（炮制 moveset.particles 的 burst/stream 事件，锚点为武器尖端） */
  actorParticles(f, prevT, t, dt) {
    const move = f.animator.move;
    const p = move?.particles;
    if (!p || !p.events?.length) return;
    const anchor = this.weaponAnchor(f);
    if (!anchor) return;
    if (!f._pfx || f._pfx.uid !== f.attackUID) {
      f._pfx = { uid: f.attackUID, fired: new Set(), stream: new Map() };
    }
    const fx = f._pfx;
    const palette = p.palette || (p.color ? [p.color, '#ffffff'] : SPARK_PALETTE);
    for (let i = 0; i < p.events.length; i += 1) {
      const ev = p.events[i];
      if (ev.kind === 'burst') {
        if (!fx.fired.has(i) && prevT < ev.t && t >= ev.t) {
          fx.fired.add(i);
          this.emitBurst(anchor.x, anchor.y, ev.count, {
            palette,
            speed: [(ev.speed || 300) * 0.4, (ev.speed || 300) * 1.05],
            life: ev.life || [0.2, 0.5],
            size: [(ev.size?.[0] ?? 1.4) * 1.6, (ev.size?.[1] ?? 3.4) * 1.6],
            gravity: 260,
          });
        }
      } else if (ev.kind === 'stream') {
        if (t >= ev.t && t <= ev.until) {
          let acc = fx.stream.get(i) || 0;
          acc += (ev.rate || 90) * dt;
          const n = Math.floor(acc);
          fx.stream.set(i, acc - n);
          if (n > 0) {
            this.emitBurst(anchor.x, anchor.y, Math.min(n, 6), {
              palette,
              speed: [(ev.speed || 200) * 0.3, (ev.speed || 200) * 0.9],
              life: ev.life || [0.3, 0.6],
              size: [(ev.size?.[0] ?? 1.2) * 1.5, (ev.size?.[1] ?? 2.8) * 1.5],
              gravity: 180,
              spread: 1.8,
            });
          }
        }
      }
    }
  }

  weaponAnchor(f) {
    const id = f.kind === 'boss' ? 'guandao' : f.kind === 'hero' ? 'sword' : null;
    if (!id) return { x: f.x, y: f.y + 120 };
    return f.nodePointWorld(id) || { x: f.x, y: f.y + 120 };
  }

  /* ================================================================== */
  /* 调试 / 快照                                                         */
  /* ================================================================== */

  statsSnapshot() {
    return {
      ...this.stats,
      time: Number(this.runTime.toFixed(1)),
      hp: this.hero?.hp ?? 0,
      maxHp: this.hero?.maxHp ?? C.HERO.maxHp,
    };
  }

  section() {
    if (this.arenas[2]?.cleared) return 'victory';
    if (this.battle) return this.arenas[this.battle.arenaIndex].id;
    if (this.hero.x >= 4300) return 'boss';
    if (this.arenas[1]?.cleared) return 'chase3';
    if (this.arenas[0]?.cleared) return 'chase2';
    if (this.hero.x >= 3000) return 'arena2';
    if (this.hero.x >= 1500) return 'arena1';
    if (this.hero.x >= L.STORY.chase1X) return 'chase1';
    return 'tutorial';
  }

  getSnapshot() {
    const h = this.hero;
    const b = this.boss;
    return {
      status: this.status,
      paused: this.paused,
      section: this.section(),
      cameraX: Number(this.cameraX.toFixed(1)),
      cameraPanActive: Boolean(this.cameraPan),
      heroSkin: {
        id: this.assets.characters.hero.id || 'general',
        title: this.assets.characters.hero.title || '皮影将官',
      },
      traps: { pits: L.PITS.length, obstacles: L.OBSTACLES.length },
      time: Number(this.time.toFixed(2)),
      hero: h
        ? {
            x: Number(h.x.toFixed(1)),
            y: Number(h.y.toFixed(1)),
            facing: h.facing,
            hp: h.hp,
            maxHp: h.maxHp,
            potions: h.potions,
            molotovs: h.molotovs,
            onGround: h.onGround,
            action: h.action,
            actionTime: Number(h.animator.time.toFixed(2)),
            chargeActive: h.chargeActive,
            invuln: this.heroInvulnerable(),
            dead: h.dead,
            stamina: Number((h.stamina ?? C.STAMINA.max).toFixed(1)),
            staminaMax: C.STAMINA.max,
            airLightStage: h.airLightStage || 0,
            airDodgeUsed: Boolean(h.airDodgeUsed),
            airDodge: Boolean(h.airDodge),
            wallJumpLeft: h.wallJumpLeft || 0,
            jumpSlashLanded: Boolean(h.jumpSlashLanded),
            burnTime: Number((h.burnTime || 0).toFixed(2)),
            chargeDashPower: Number((h.chargeDashPower || 0).toFixed(3)),
            chargeDashActive: Boolean(h.chargeDash),
            lastSafe: h.lastSafe,
          }
        : null,
      boss: b?.active
        ? {
            x: Number(b.x.toFixed(1)),
            y: Number(b.y.toFixed(1)),
            hp: b.hp,
            maxHp: b.maxHp,
            phase: b.phase,
            action: b.active ? b.animator.move?.id : '',
            dead: b.dead,
            facing: b.facing,
            executable: this.isExecutable(b),
            burnTime: Number((b.burnTime || 0).toFixed(2)),
            vault: Boolean(b.vault),
            uid: b.uid,
          }
        : null,
      soldiers: this.soldiers
        .filter((s) => s.active)
        .map((s) => ({
          x: Number(s.x.toFixed(1)),
          y: Number(s.y.toFixed(1)),
          hp: s.hp,
          maxHp: s.maxHp,
          dead: s.dead,
          action: s.animator.move?.id,
          executable: this.isExecutable(s),
          side: s.side || (s.x < 0 ? 'L' : 'R'),
          burnTime: Number((s.burnTime || 0).toFixed(2)),
          vault: Boolean(s.vault),
          summoned: Boolean(s.summoned),
          uid: s.uid,
        })),
      battle: this.battle
        ? {
            arena: this.arenas[this.battle.arenaIndex].id,
            phase: this.battle.phase,
            wave: this.battle.waveIndex + 1,
            waves: this.arenas[this.battle.arenaIndex].waves.length,
            queue: this.battle.queue.length,
            remaining: this.soldiers.filter((s) => s.active && !s.dead).length,
            gap: Number((this.battle.gap || 0).toFixed(2)),
          }
        : null,
      arenas: this.arenas.map((a) => ({ id: a.id, cleared: a.cleared })),
      fires: this.fires.map((z) => ({ x: z.x, until: Number(z.until.toFixed(2)), radius: z.radius })),
      projectiles: this.projectiles.length,
      ghosts: this.ghosts.length,
      ghostsWorld: this.ghosts.map((g) => ({ x: Number(g.x.toFixed(1)), y: Number(g.y.toFixed(1)), age: Number(g.age.toFixed(2)) })),
      particles: this.particles.length,
      checkpoint: this.checkpoint,
      banner: this.banner ? { text: this.banner.text, sub: this.banner.sub } : null,
      stats: this.statsSnapshot(),
      bossVictoryTimer: Number(this.bossVictoryTimer.toFixed(2)),
    };
  }

  /* ---------------------------- 调试辅助 ---------------------------- */

  debugTeleport(x) {
    const hero = this.hero;
    let nx = clamp(x, L.HERO_MIN_X, L.HERO_MAX_X);
    // 连续规避坑洞与地面障碍（竞技场也加入了陷阱，单轮规避可能被另一个陷阱接住）
    for (let k = 0; k < 8; k += 1) {
      let changed = false;
      for (const p of L.PITS) {
        if (nx > p.x1 - 14 && nx < p.x2 + 14) {
          nx = x < (p.x1 + p.x2) / 2 ? p.x1 - 30 : p.x2 + 30;
          changed = true;
        }
      }
      for (const ob of L.OBSTACLES) {
        if (nx + C.HERO.halfWidth > ob.x1 && nx - C.HERO.halfWidth < ob.x2) {
          nx = x < (ob.x1 + ob.x2) / 2 ? ob.x1 - 30 : ob.x2 + 30;
          changed = true;
        }
      }
      nx = clamp(nx, L.HERO_MIN_X, L.HERO_MAX_X);
      if (!changed) break;
    }
    hero.x = nx;
    hero.y = 0;
    hero.vy = 0;
    hero.kvx = 0;
    hero.onGround = true;
    hero.support = this.findHeroSupport(hero);
    hero.airLightStage = 0;
    hero.airDodgeUsed = false;
    hero.airDodge = false;
    hero.wallJumpLeft = 1;
    hero.wallKickTimer = 0;
    hero.jumpSlashLanded = false;
    hero.chargeDash = null;
    hero.lastSafe = { x: nx, y: 0 };
    if (hero.support) hero.lastSafe = { x: nx, y: hero.y };
    if (this.hero.action !== 'idle' && this.hero.action !== 'run') {
      this.hero.play('idle');
      this.hero.jumpPhase = null;
      this.hero.chargeActive = false;
    }
    this.cameraPan = null;
    this.cameraX = this.battle ? this.arenas[this.battle.arenaIndex].center : hero.x;
  }

  debugSetHp(hp) {
    this.hero.hp = clamp(hp, 0, this.hero.maxHp);
  }

  debugSetStamina(value) {
    this.hero.stamina = clamp(Number(value) || 0, 0, C.STAMINA.max);
    this.hero.staminaRegenDelay = 0;
    this.hero.staminaWarnTimer = 0;
  }

  /** 调试用：直接在指定位置生成一团火（有效时长 duration 秒），用于验收燃烧/点燃规则 */
  debugSpawnFire(x, duration = 1.5) {
    const nx = this.clampToGround(x, 0);
    this.fires.push({
      x: nx,
      y: 0,
      radius: C.FIRE.radius,
      duration,
      interval: C.FIRE.interval,
      damage: C.FIRE.damage,
      height: C.FIRE.height,
      until: this.time + duration,
      nextTick: this.time + 0.15,
      seed: Math.random() * 1000,
    });
    return nx;
  }

  debugSetEnemyHp(index, hp) {
    const list = this.soldiers.filter((s) => s.active && !s.dead);
    if (list[index]) list[index].hp = clamp(hp, 1, list[index].maxHp);
  }

  debugSetBossHp(hp) {
    if (this.boss.active) this.boss.hp = clamp(hp, 1, this.boss.maxHp);
  }

  debugKillSoldiers() {
    for (const s of this.soldiers) {
      if (s.active && !s.dead && !s.isExecuteTarget) {
        s.hp = 1;
        this.killSoldier(s, false);
      }
    }
  }

  debugSkipToArena(index) {
    for (let i = 0; i < index; i += 1) {
      const a = this.arenas[i];
      a.cleared = true;
      a.triggered = true;
    }
    this.battle = null;
    const arena = this.arenas[index];
    // 开战条件改为中心触发：调试跳段也直接把主角放到中心，下一步即开战
    this.debugTeleport(arena.center);
    this.checkpoint = { x: arena.center, arenaIndex: null };
  }

  debugSkipToBoss() {
    this.debugSkipToArena(2);
  }

  /* ================================================================== */
  /* 渲染                                                                */
  /* ================================================================== */

  sx(worldX) {
    return (worldX - this.cameraX) * C.PPU + C.VIEW_W / 2;
  }

  sy(worldY) {
    return C.GROUND_SCREEN_Y - worldY * C.PPU;
  }

  viewLeft() {
    return this.cameraX - C.VIEW_W / (2 * C.PPU);
  }

  viewRight() {
    return this.cameraX + C.VIEW_W / (2 * C.PPU);
  }

  render() {
    const ctx = this.ctx;
    const dpr = this.dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, C.VIEW_W, C.VIEW_H);
    ctx.save();
    let shx = 0;
    let shy = 0;
    if (this.shake > 0.05) {
      shx = (Math.random() * 2 - 1) * this.shake;
      shy = (Math.random() * 2 - 1) * this.shake * 0.7;
    }
    ctx.translate(shx, shy);
    this.renderBackdrop(ctx);
    this.renderDecor(ctx);
    this.renderTerrain(ctx);
    this.renderPlatforms(ctx);
    this.renderObstacles(ctx);
    this.renderFires(ctx);
    this.renderHints(ctx);
    this.renderGhosts(ctx);
    this.renderActors(ctx);
    this.renderProjectiles(ctx);
    this.renderThrowables(ctx);
    this.renderParticles(ctx);
    this.renderEnemyBars(ctx);
    this.renderTexts(ctx);
    this.renderHeldItem(ctx);
    this.renderBossMist(ctx);
    ctx.restore();

    this.renderFlashAndVignette(ctx);
    // 标题、战败与胜利结算时由页面遮罩接管画面，不再叠加游戏内 HUD / 横幅
    if (this.status === 'playing') {
      this.renderHud(ctx);
      this.renderBannerAndNotice(ctx);
    }
    if (this.onAfterRender) {
      try {
        this.onAfterRender(ctx);
      } catch (error) { /* 页面叠加层失败不影响游戏渲染 */ }
    }
  }

  renderBackdrop(ctx) {
    // 纸灯箱底色
    const g = ctx.createLinearGradient(0, 0, 0, C.VIEW_H);
    g.addColorStop(0, '#f7ead0');
    g.addColorStop(0.5, '#efd9b4');
    g.addColorStop(0.82, '#dcbd8d');
    g.addColorStop(1, '#c9a878');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, C.VIEW_W, C.VIEW_H);

    // 远处太阳 / 灯火
    const sunX = 1210;
    const sunY = 170;
    const glow = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 320);
    glow.addColorStop(0, 'rgba(255, 244, 214, 0.85)');
    glow.addColorStop(0.35, 'rgba(255, 224, 168, 0.35)');
    glow.addColorStop(1, 'rgba(255, 224, 168, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, C.VIEW_W, C.VIEW_H);
    ctx.fillStyle = 'rgba(214, 150, 70, 0.42)';
    ctx.beginPath();
    ctx.arc(sunX, sunY, 62, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(150, 84, 32, 0.35)';
    ctx.lineWidth = 3;
    ctx.stroke();

    // 视差层
    const scenery = this.assets.scenery;
    for (const layer of L.PARALLAX_LAYERS) {
      for (const item of layer.items) {
        const img = scenery[item.img];
        if (!img) continue;
        const drawW = item.width * C.PPU;
        const drawH = drawW * (__ih(img) / __iw(img));
        const x = C.VIEW_W / 2 + (item.x - this.cameraX * layer.p) * C.PPU - drawW / 2;
        if (x > C.VIEW_W + 60 || x + drawW < -60) continue;
        let y;
        if (item.img === 'cloud') y = item.y ?? 120;
        else y = C.GROUND_SCREEN_Y + 14 - drawH + (item.y || 0);
        ctx.save();
        ctx.globalAlpha = (item.alpha ?? 0.3) * 0.74;
        ctx.drawImage(this.cachedImage(img, drawW, drawH), x, y, drawW, drawH);
        ctx.restore();
      }
    }
    // 暖色薄纱（把远景压淡一层，让前景人物与地形更突出）
    const veil = ctx.createLinearGradient(0, 0, 0, C.GROUND_SCREEN_Y);
    veil.addColorStop(0, 'rgba(250, 236, 208, 0.4)');
    veil.addColorStop(0.65, 'rgba(246, 228, 194, 0.22)');
    veil.addColorStop(1, 'rgba(242, 220, 182, 0.3)');
    ctx.fillStyle = veil;
    ctx.fillRect(0, 0, C.VIEW_W, C.GROUND_SCREEN_Y);
  }

  renderDecor(ctx) {
    const scenery = this.assets.scenery;
    for (const item of L.WORLD_DECOR) {
      const img = scenery[item.img];
      if (!img) continue;
      const drawW = item.width * C.PPU;
      const drawH = drawW * (__ih(img) / __iw(img));
      const x = this.sx(item.x) - drawW / 2;
      if (x > C.VIEW_W + 80 || x + drawW < -80) continue;
      const y = C.GROUND_SCREEN_Y - drawH + 4;
      ctx.save();
      ctx.globalAlpha = item.alpha ?? 0.9;
      ctx.drawImage(this.cachedImage(img, drawW, drawH), x, y, drawW, drawH);
      ctx.restore();
    }
  }

  renderTerrain(ctx) {
    const groundImg = this.assets.groundTile;
    const groundY = C.GROUND_SCREEN_Y;
    const bottom = C.VIEW_H;
    const tileWorld = 400;
    const tilePx = tileWorld * C.PPU;
    const tile = this.cachedImage(groundImg, tilePx, 200);
    const groundSegments = L.buildGroundSegments();
    const left = this.viewLeft() - 30;
    const right = this.viewRight() + 30;

    for (const seg of groundSegments) {
      if (seg.x2 < left || seg.x1 > right) continue;
      const sx1 = this.sx(seg.x1);
      const sx2 = this.sx(seg.x2);
      // 土层底色（防止纹理间隙）
      ctx.fillStyle = '#23120a';
      ctx.fillRect(sx1, groundY, sx2 - sx1, bottom - groundY + 2);
      ctx.save();
      ctx.beginPath();
      ctx.rect(sx1, groundY, sx2 - sx1, bottom - groundY + 2);
      ctx.clip();
      const first = Math.floor(seg.x1 / tileWorld) * tileWorld;
      for (let tx = first; tx < seg.x2; tx += tileWorld) {
        const px = this.sx(tx);
        if (px > C.VIEW_W + tilePx || px + tilePx < -tilePx) continue;
        ctx.drawImage(tile, px - 0.5, groundY, tilePx + 1, 200);
      }
      // 草叶 / 地表小细节
      const startX = Math.max(seg.x1, Math.floor(left / 23) * 23);
      for (let wx = startX; wx < Math.min(seg.x2, right); wx += 23) {
        const h = hash01(wx);
        if (h < 0.5) continue;
        const px = this.sx(wx);
        const py = groundY - 1;
        ctx.strokeStyle = h > 0.8 ? 'rgba(58, 44, 18, 0.9)' : 'rgba(80, 58, 26, 0.75)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.quadraticCurveTo(px + (h - 0.65) * 9, py - 5, px + (h - 0.5) * 12, py - 7 - h * 4);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(px + 3, py);
        ctx.quadraticCurveTo(px + 3 + (h - 0.7) * 6, py - 3, px + 2 + (h - 0.6) * 10, py - 5);
        ctx.stroke();
      }
      ctx.restore();
      // 地表高光与暗线
      ctx.fillStyle = 'rgba(255, 222, 160, 0.55)';
      ctx.fillRect(sx1, groundY, sx2 - sx1, 2);
      ctx.fillStyle = 'rgba(36, 16, 6, 0.55)';
      ctx.fillRect(sx1, groundY + 2, sx2 - sx1, 2.5);
    }

    // 坑洞
    for (const pit of L.PITS) {
      if (pit.x2 < left || pit.x1 > right) continue;
      const sx1 = this.sx(pit.x1);
      const sx2 = this.sx(pit.x2);
      const w = sx2 - sx1;
      // 洞口深色
      const pg = ctx.createLinearGradient(0, groundY, 0, bottom);
      pg.addColorStop(0, '#160b06');
      pg.addColorStop(0.55, '#0d0603');
      pg.addColorStop(1, '#050201');
      ctx.fillStyle = pg;
      ctx.fillRect(sx1, groundY, w, bottom - groundY);
      // 洞口两侧土层断面
      for (const [ex, ww] of [[sx1, 9], [sx2 - 9, 9]]) {
        const wg = ctx.createLinearGradient(ex, 0, ex + ww, 0);
        wg.addColorStop(0, '#6c4526');
        wg.addColorStop(0.5, '#472616');
        wg.addColorStop(1, '#1c0c05');
        ctx.fillStyle = wg;
        ctx.fillRect(ex, groundY, ww, bottom - groundY);
        ctx.fillStyle = 'rgba(30, 12, 4, 0.6)';
        ctx.fillRect(ex + (ex === sx1 ? ww - 2 : 0), groundY, 2, bottom - groundY);
      }
      // 洞口上沿小石块
      ctx.fillStyle = '#3c2212';
      for (let k = 0; k < 4; k += 1) {
        const bx = sx1 + (k + 0.5) * (w / 4) + (hash01(pit.x1 + k) - 0.5) * 8;
        ctx.beginPath();
        pathEllipse(ctx, bx, groundY + 2, 7, 3.2, 0, 0, TAU);
        ctx.fill();
      }
      // 洞底尖刺
      const baseY = bottom;
      const spikeTop = groundY + 118;
      for (let k = 0; k < 7; k += 1) {
        const cx = sx1 + ((k + 0.5) / 7) * w;
        const sh = 34 + hash01(pit.x1 + k * 7) * 46;
        const tipY = baseY - sh - 8;
        const sg = ctx.createLinearGradient(cx - 12, 0, cx + 12, 0);
        sg.addColorStop(0, '#3a2413');
        sg.addColorStop(0.45, '#c79a55');
        sg.addColorStop(0.75, '#8a5a2a');
        sg.addColorStop(1, '#2a160a');
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.moveTo(cx - 14, baseY);
        ctx.lineTo(cx, tipY);
        ctx.lineTo(cx + 14, baseY);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(20, 8, 3, 0.85)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      // 洞中血光
      const rg = ctx.createRadialGradient((sx1 + sx2) / 2, bottom, 4, (sx1 + sx2) / 2, bottom, w * 0.8);
      rg.addColorStop(0, 'rgba(190, 40, 18, 0.4)');
      rg.addColorStop(1, 'rgba(190, 40, 18, 0)');
      ctx.fillStyle = rg;
      ctx.fillRect(sx1, spikeTop - 30, w, bottom - spikeTop + 30);
      // 洞口描边
      ctx.strokeStyle = 'rgba(30, 12, 4, 0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx1, groundY);
      ctx.lineTo(sx1, bottom);
      ctx.moveTo(sx2, groundY);
      ctx.lineTo(sx2, bottom);
      ctx.stroke();
    }
  }

  renderPlatforms(ctx) {
    const img = this.assets.scenery.pavilion;
    if (!img) return;
    const left = this.viewLeft() - 120;
    const right = this.viewRight() + 120;
    for (const p of L.PLATFORMS) {
      if (p.x2 < left || p.x1 > right) continue;
      const cxp = this.sx(p.center);
      // 楼台贴图的甲板面在图高 32/340 处、甲板到柱脚占 308/340；按台面高度反推贴图尺寸，
      // 这样 PLATFORM_TOP 抬高时柱子仍然精准落在台面上
      const deckFrac = 32 / 340;
      const imgH = (p.top * C.PPU) / (1 - deckFrac);
      const imgW = imgH * (360 / 408);
      const top = this.sy(p.top) - imgH * deckFrac;
      // 地面投影
      ctx.save();
      const sh = ctx.createRadialGradient(cxp, C.GROUND_SCREEN_Y + 6, 4, cxp, C.GROUND_SCREEN_Y + 6, imgW * 0.55);
      sh.addColorStop(0, 'rgba(24, 12, 4, 0.35)');
      sh.addColorStop(1, 'rgba(24, 12, 4, 0)');
      ctx.fillStyle = sh;
      ctx.beginPath();
      pathEllipse(ctx, cxp, C.GROUND_SCREEN_Y + 6, imgW * 0.52, 11, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
      ctx.drawImage(this.cachedImage(img, imgW, imgH), cxp - imgW / 2, top, imgW, imgH);
    }
  }

  renderObstacles(ctx) {
    for (const ob of L.OBSTACLES) {
      const img = this.assets.scenery[ob.art || 'barricade'];
      if (!img) continue;
      const sx1 = this.sx(ob.x1);
      const sx2 = this.sx(ob.x2);
      if (sx2 < -40 || sx1 > C.VIEW_W + 40) continue;
      const h = ob.top * C.PPU;
      const w = sx2 - sx1 + 4;
      ctx.drawImage(this.cachedImage(img, w, h), sx1 - 2, this.sy(0) - h, w, h);
    }
  }

  renderFires(ctx) {
    if (!this.fires.length) return;
    const img = this.assets.scenery.fire;
    for (const z of this.fires) {
      const sx = this.sx(z.x);
      if (sx < -200 || sx > C.VIEW_W + 200) continue;
      const baseY = this.sy(0);
      // 地面焦痕
      ctx.save();
      const scorch = ctx.createRadialGradient(sx, baseY - 2, 4, sx, baseY - 2, 96);
      scorch.addColorStop(0, 'rgba(24, 10, 4, 0.55)');
      scorch.addColorStop(0.6, 'rgba(40, 18, 6, 0.35)');
      scorch.addColorStop(1, 'rgba(40, 18, 6, 0)');
      ctx.fillStyle = scorch;
      ctx.beginPath();
      pathEllipse(ctx, sx, baseY - 2, 100, 17, 0, 0, TAU);
      ctx.fill();
      // 火光
      const glow = ctx.createRadialGradient(sx, baseY - 30, 6, sx, baseY - 30, 130);
      glow.addColorStop(0, 'rgba(255, 130, 40, 0.26)');
      glow.addColorStop(1, 'rgba(255, 130, 40, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(sx - 140, baseY - 190, 280, 210);
      ctx.restore();
      // 三张火焰素材（与预览一致），带摇曳动效
      const phases = [-0.5, 0, 0.6];
      const offs = [-56, 0, 54];
      const heights = [132, 186, 142];
      const widths = [0.84, 1.08, 0.9];
      for (let i = 0; i < 3; i += 1) {
        if (!img) break;
        const wob = Math.sin(this.time * (5.2 + i * 0.7) + phases[i] + z.seed);
        const h = heights[i] * (1 + wob * 0.05);
        const w = h * (__iw(img) / __ih(img)) * widths[i] * (1 + wob * 0.03);
        const skew = Math.sin(this.time * 4.3 + phases[i] * 1.7 + z.seed) * 0.035;
        ctx.save();
        ctx.translate(sx + offs[i], baseY + 2);
        ctx.transform(1, 0, skew, 1, 0, 0);
        ctx.globalAlpha = 0.94;
        ctx.drawImage(img, -w / 2, -h, w, h);
        ctx.restore();
      }
    }
  }

  renderGhosts(ctx) {
    for (const g of this.ghosts) {
      const k = Math.max(0, 1 - g.age / g.fade);
      // 残影：出生最亮（约 0.55），随时间线性淡出
      const alpha = Math.min(0.85, g.opacity * 1.35 * Math.pow(k, 0.85));
      if (alpha <= 0.01) continue;
      if (!g.sprite || !g.sprite.canvas) continue;
      const x = this.sx(g.x) - g.sprite.anchorX;
      const y = this.sy(g.y) - g.sprite.anchorY;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.drawImage(g.sprite.canvas, x, y);
      ctx.restore();
    }
  }

  renderActors(ctx) {
    const heroes = [];
    for (const s of this.soldiers) if (s.active) heroes.push(s);
    if (this.boss?.active) heroes.push(this.boss);
    if (this.hero) heroes.push(this.hero);
    heroes.sort((a, b) => {
      const yDiff = (a.y || 0) - (b.y || 0);
      if (Math.abs(yDiff) > 1) return yDiff;
      const rank = (f) => (f.kind === 'hero' ? 3 : f.kind === 'soldier' ? 2 : 1);
      return rank(a) - rank(b);
    });
    for (const f of heroes) {
      let alpha = 1;
      if (f.kind === 'soldier') alpha = f.dead ? f.fadeAlpha ?? 1 : 1;
      if (f.kind === 'hero') {
        if (f.blinkTimer > 0) alpha = Math.floor(this.time * 26) % 2 === 0 ? 1 : 0.5;
        if (f.dead) alpha = 1;
      }
      if (f.kind === 'boss' && f.active) {
        if (f.animator.move?.id === 'mist') {
          const t = f.animator.time;
          alpha = t > 0.1 && t < 0.62 ? 0.35 : 1;
        }
      }
      if (f.y > 600) continue;
      f.draw(ctx, this.sx(f.x), this.sy(f.y), alpha);
    }
  }

  renderProjectiles(ctx) {
    if (!this.projectiles.length) return;
    const img = this.assets.scenery.arrow;
    if (!img) return;
    const wPx = 110 * C.PPU;
    const hPx = wPx * (__ih(img) / __iw(img));
    for (const p of this.projectiles) {
      const cx = this.sx(p.x);
      const cy = this.sy(p.y);
      if (cx < -120 || cx > C.VIEW_W + 120) continue;
      // 拖尾
      ctx.save();
      const dir = p.dir || Math.sign(p.vx) || -1;
      const trail = ctx.createLinearGradient(cx - dir * wPx * 0.7, 0, cx, 0);
      trail.addColorStop(0, 'rgba(220, 60, 30, 0)');
      trail.addColorStop(1, 'rgba(220, 60, 30, 0.4)');
      ctx.strokeStyle = trail;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx - dir * wPx * 0.25, cy);
      ctx.lineTo(cx - dir * wPx * 0.85, cy);
      ctx.stroke();
      ctx.translate(cx, cy);
      ctx.scale(dir > 0 ? -1 : 1, 1);
      ctx.drawImage(img, -wPx / 2, -hPx / 2, wPx, hPx);
      ctx.restore();
    }
  }

  renderThrowables(ctx) {
    if (!this.throwables.length) return;
    const img = this.assets.items.molotov;
    if (!img) return;
    const w = 46 * C.PPU * 0.86 * ITEM_SCALE * 0.42;
    const h = w * (__ih(img) / __iw(img));
    for (const th of this.throwables) {
      const k = clamp(th.elapsed / th.flight, 0, 1);
      const x = lerp(th.startX, th.targetX, k);
      const y = lerp(th.startY, th.targetY, k) + th.arc * 4 * k * (1 - k);
      const cx = this.sx(x);
      const cy = this.sy(y);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(k * Math.PI * 2.2);
      ctx.drawImage(img, -w / 2, -h / 2, w, h);
      ctx.restore();
    }
  }

  renderParticles(ctx) {
    if (!this.particles.length) return;
    for (const p of this.particles) {
      const alpha = clamp(p.life / p.maxLife, 0, 1);
      const x = this.sx(p.x);
      const y = this.sy(p.y);
      if (x < -20 || x > C.VIEW_W + 20) continue;
      ctx.save();
      ctx.globalCompositeOperation = p.blend || 'source-over';
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(0.6, p.size), 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  }

  renderHints(ctx) {
    if (this.status === 'loading' || this.status === 'title') return;
    // 主角腾空 / 站上楼台时收起提示牌，避免提示文字被人物或跳跃动作遮挡
    if (this.hero.y > 60) return;
    const heroX = this.hero.x;
    // 同一时间只显示「前方最近的一块」提示牌，避免教程区提示堆叠
    let current = null;
    for (const hint of L.HINTS) {
      if (hint.x <= heroX - 45) continue;
      if (hint.maxX != null && heroX > hint.maxX) continue;
      // 楼台提示在主角跃起/站在台上时收起，避免压在人物身上
      if (hint.y > 300 && this.hero.y > 30) continue;
      current = hint;
      break;
    }
    if (!current) return;
    for (const hint of [current]) {
      const cx = this.sx(hint.x);
      const cy = this.sy(hint.y);
      if (cx < -200 || cx > C.VIEW_W + 200) continue;
      ctx.save();
      ctx.font = 'bold 21px "KaiTi", "STKaiti", "SimSun", serif';
      const w1 = ctx.measureText(hint.text).width;
      ctx.font = '15px "KaiTi", "STKaiti", "SimSun", serif';
      const w2 = ctx.measureText(hint.sub || '').width;
      const w = Math.max(w1, w2) + 34;
      const h = hint.sub ? 58 : 38;
      const x = cx - w / 2;
      const y = cy - h / 2;
      ctx.fillStyle = 'rgba(26, 12, 6, 0.72)';
      ctx.strokeStyle = 'rgba(226, 186, 104, 0.85)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      pathRoundRect(ctx, x, y, w, h, 8);
      ctx.fill();
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#f4dfae';
      ctx.font = 'bold 21px "KaiTi", "STKaiti", "SimSun", serif';
      ctx.fillText(hint.text, cx, y + (hint.sub ? 20 : h / 2));
      if (hint.sub) {
        ctx.fillStyle = 'rgba(238, 214, 170, 0.86)';
        ctx.font = '15px "KaiTi", "STKaiti", "SimSun", serif';
        ctx.fillText(hint.sub, cx, y + 42);
      }
      ctx.restore();
    }
  }

  renderHeldItem(ctx) {
    const hero = this.hero;
    if (!hero || hero.dead) return;
    const move = hero.animator.move;
    const use = move?.use;
    if (!use) return;
    const t = hero.animator.time;
    const show = use.show || [0, 1];
    if (t < show[0] || t > show[1]) return;
    const def = ITEM_VIEW[use.item];
    const img = this.assets.items[use.item];
    if (!def || !img) return;
    const p = hero.nodePointWorld(use.hand || 'handF', def.hand[0], def.hand[1]);
    if (!p) return;
    const tilt = tiltAt(use.tilt, t);
    const k = hero.scale * ITEM_SCALE;
    const w = def.w * k;
    const h = def.h * k;
    ctx.save();
    ctx.translate(this.sx(p.x), this.sy(p.y));
    ctx.scale(-hero.facing, 1);
    ctx.rotate((tilt * Math.PI) / 180);
    ctx.drawImage(img, -w / 2, -h / 2, w, h);
    ctx.restore();
  }

  renderBossMist(ctx) {
    const b = this.boss;
    if (!b?.active || b.dead) return;
    const act = b.animator.move?.id;
    const mistImg = this.assets.scenery.black_mist;
    if (act === 'mist' && mistImg) {
      const t = b.animator.time;
      const a = t < 0.08 ? t / 0.08 : t < 0.55 ? 1 : Math.max(0, 1 - (t - 0.55) / 0.35);
      const w = 420;
      const h = w * (__ih(mistImg) / __iw(mistImg));
      ctx.save();
      ctx.globalAlpha = 0.5 * a;
      ctx.drawImage(mistImg, this.sx(b.x) - w / 2, this.sy(b.y + 120) - h / 2, w, h);
      ctx.restore();
    }
    if (act === 'phase') {
      const t = b.animator.time;
      const a = Math.min(1, t / 0.3) * (1 - clamp((t - 1.9) / 0.5, 0, 1));
      const pulse = 0.6 + 0.4 * Math.sin(this.time * 8);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const rg = ctx.createRadialGradient(this.sx(b.x), this.sy(b.y + 110), 10, this.sx(b.x), this.sy(b.y + 110), 230);
      rg.addColorStop(0, `rgba(255, 70, 30, ${0.25 * a * pulse})`);
      rg.addColorStop(1, 'rgba(255, 70, 30, 0)');
      ctx.fillStyle = rg;
      ctx.fillRect(this.sx(b.x) - 260, this.sy(b.y + 110) - 260, 520, 520);
      ctx.restore();
    }
  }

  renderEnemyBars(ctx) {
    for (const s of this.soldiers) {
      if (!s.active || s.dead) continue;
      const x = this.sx(s.x);
      const y = this.sy(s.y + (s.height || 182) + 24);
      if (x < -60 || x > C.VIEW_W + 60) continue;
      this.drawEnemyBar(ctx, x, y, s.hp, s.maxHp, 56, this.isExecutable(s));
    }
    const b = this.boss;
    if (b?.active && !b.dead) {
      const x = this.sx(b.x);
      const y = this.sy(b.y + (b.height || 202) + 28);
      this.drawEnemyBar(ctx, x, y, b.hp, b.maxHp, 110, this.isExecutable(b), true);
    }
    // 主角蓄力条
    const hero = this.hero;
    if (hero && !hero.dead && hero.chargeActive) {
      const x = clamp(this.sx(hero.x) + 84, 70, C.VIEW_W - 70);
      // 主角站上楼台时把蓄力条压在顶部 HUD 之下，避免被 Boss 血条面板遮住
      const y = Math.max(140, this.sy(hero.y + 222));
      const w = 84;
      const k = clamp(hero.chargeTime / 1.0, 0, 1);
      ctx.save();
      ctx.fillStyle = 'rgba(20, 10, 5, 0.78)';
      ctx.strokeStyle = 'rgba(240, 205, 120, 0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      pathRoundRect(ctx, x - w / 2, y - 5, w, 10, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = k >= 1 ? '#ffe07a' : '#e8a63c';
      ctx.beginPath();
      pathRoundRect(ctx, x - w / 2 + 2, y - 3, (w - 4) * k, 6, 3);
      ctx.fill();
      if (k >= 1) {
        ctx.fillStyle = '#ffe07a';
        ctx.font = 'bold 16px "KaiTi", "STKaiti", serif';
        ctx.textAlign = 'center';
        ctx.fillText('满', x, y - 14);
      }
      ctx.restore();
    }
  }

  drawEnemyBar(ctx, cx, y, hp, maxHp, width, executable, isBoss = false) {
    const h = isBoss ? 10 : 7;
    const x = cx - width / 2;
    ctx.save();
    ctx.fillStyle = 'rgba(18, 9, 4, 0.82)';
    ctx.strokeStyle = 'rgba(228, 188, 108, 0.75)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    pathRoundRect(ctx, x, y, width, h, h / 2);
    ctx.fill();
    ctx.stroke();
    const k = clamp(hp / maxHp, 0, 1);
    if (k > 0) {
      const g = ctx.createLinearGradient(x, 0, x + width, 0);
      g.addColorStop(0, '#e04a30');
      g.addColorStop(1, '#8c1418');
      ctx.fillStyle = g;
      ctx.beginPath();
      pathRoundRect(ctx, x + 1.5, y + 1.5, (width - 3) * k, h - 3, (h - 3) / 2);
      ctx.fill();
    }
    if (executable) {
      const pulse = 0.7 + 0.3 * Math.sin(this.time * 8);
      ctx.fillStyle = `rgba(255, 216, 110, ${pulse})`;
      ctx.font = 'bold 15px "KaiTi", "STKaiti", serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgba(30, 12, 4, 0.9)';
      ctx.lineWidth = 3;
      ctx.strokeText('E 处决', cx, y - 8);
      ctx.fillText('E 处决', cx, y - 8);
    }
    ctx.restore();
  }

  renderTexts(ctx) {
    if (!this.texts.length) return;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const t of this.texts) {
      const k = 1 - t.age / t.life;
      const alpha = Math.min(1, k * 2.2);
      const pop = 1 + Math.max(0, 0.25 - t.age) * 1.4;
      ctx.globalAlpha = alpha;
      ctx.font = `bold ${Math.round(t.size * pop)}px "KaiTi", "STKaiti", "SimSun", serif`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(26, 10, 4, 0.85)';
      ctx.strokeText(t.text, this.sx(t.x), this.sy(t.y));
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, this.sx(t.x), this.sy(t.y));
    }
    ctx.restore();
  }

  renderFlashAndVignette(ctx) {
    const vg = ctx.createRadialGradient(C.VIEW_W / 2, C.VIEW_H * 0.48, C.VIEW_H * 0.32, C.VIEW_W / 2, C.VIEW_H * 0.5, C.VIEW_H * 0.95);
    vg.addColorStop(0, 'rgba(20, 8, 4, 0)');
    vg.addColorStop(0.7, 'rgba(20, 8, 4, 0.1)');
    vg.addColorStop(1, 'rgba(16, 6, 2, 0.55)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, C.VIEW_W, C.VIEW_H);
    // 低血量红边
    const hero = this.hero;
    if (hero && !hero.dead && this.status === 'playing' && hero.hp <= hero.maxHp * 0.3) {
      const pulse = 0.55 + 0.45 * Math.sin(this.time * 6);
      const rg = ctx.createRadialGradient(C.VIEW_W / 2, C.VIEW_H / 2, C.VIEW_H * 0.3, C.VIEW_W / 2, C.VIEW_H / 2, C.VIEW_H * 0.85);
      rg.addColorStop(0, 'rgba(150, 20, 10, 0)');
      rg.addColorStop(1, `rgba(150, 20, 10, ${0.34 * pulse})`);
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, C.VIEW_W, C.VIEW_H);
    }
    if (this.flash > 0.01) {
      ctx.fillStyle = `rgba(255, 236, 190, ${Math.min(0.65, this.flash)})`;
      ctx.fillRect(0, 0, C.VIEW_W, C.VIEW_H);
    }
  }

  renderHud(ctx) {
    const hero = this.hero;
    if (!hero) return;
    ctx.save();
    ctx.textBaseline = 'middle';

    /* ---------- 左上角：主角状态 ---------- */
    const px = 24;
    const py = 18;
    const pw = 378;
    const ph = 126;
    // 面板
    const panelFill = ctx.createLinearGradient(0, py, 0, py + ph);
    panelFill.addColorStop(0, 'rgba(26, 12, 6, 0.82)');
    panelFill.addColorStop(1, 'rgba(44, 20, 10, 0.7)');
    ctx.fillStyle = panelFill;
    ctx.strokeStyle = 'rgba(226, 184, 100, 0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    pathRoundRect(ctx, px, py, pw, ph, 10);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(226, 184, 100, 0.32)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    pathRoundRect(ctx, px + 5, py + 5, pw - 10, ph - 10, 7);
    ctx.stroke();

    // 名号印
    const sealX = px + 46;
    const sealY = py + 58;
    const sg = ctx.createRadialGradient(sealX - 7, sealY - 8, 3, sealX, sealY, 34);
    sg.addColorStop(0, '#b93a2c');
    sg.addColorStop(0.6, '#7e1718');
    sg.addColorStop(1, '#3a0b0a');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(sealX, sealY, 31, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#e8bc6a';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(60, 20, 8, 0.6)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(sealX, sealY, 26, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = '#f7e3b5';
    ctx.font = 'bold 36px "KaiTi", "STKaiti", "SimSun", serif';
    ctx.textAlign = 'center';
    ctx.fillText('将', sealX, sealY + 2);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#f2d283';
    ctx.font = 'bold 22px "KaiTi", "STKaiti", "SimSun", serif';
    ctx.fillText('将 领', px + 92, py + 30);
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(244, 226, 190, 0.9)';
    ctx.font = 'bold 16px "KaiTi", "STKaiti", "SimSun", serif';
    ctx.fillText(`${hero.hp} / ${hero.maxHp}`, px + pw - 16, py + 30);

    // 生命条
    const hpX = px + 92;
    const hpY = py + 44;
    const hpW = pw - 108;
    const hpH = 18;
    ctx.fillStyle = 'rgba(12, 6, 3, 0.85)';
    ctx.strokeStyle = 'rgba(228, 190, 112, 0.85)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    pathRoundRect(ctx, hpX, hpY, hpW, hpH, 6);
    ctx.fill();
    ctx.stroke();
    const hk = clamp(hero.hp / hero.maxHp, 0, 1);
    if (hk > 0) {
      const hg = ctx.createLinearGradient(hpX, 0, hpX + hpW, 0);
      hg.addColorStop(0, '#e2503a');
      hg.addColorStop(0.6, '#b0221f');
      hg.addColorStop(1, '#6e0e12');
      ctx.fillStyle = hg;
      ctx.beginPath();
      pathRoundRect(ctx, hpX + 2, hpY + 2, (hpW - 4) * hk, hpH - 4, 4);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 220, 180, 0.22)';
      ctx.beginPath();
      pathRoundRect(ctx, hpX + 2, hpY + 2, (hpW - 4) * hk, (hpH - 4) * 0.4, 3);
      ctx.fill();
    }
    // 生命条刻度
    ctx.strokeStyle = 'rgba(20, 8, 4, 0.35)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i += 1) {
      const gx = hpX + (hpW * i) / 4;
      ctx.beginPath();
      ctx.moveTo(gx, hpY + 2);
      ctx.lineTo(gx, hpY + hpH - 2);
      ctx.stroke();
    }

    // 体力条（连续闪避限制：上限 120、一次 40；每 1/3 刻度对应一次闪避）
    const stMax = C.STAMINA.max;
    const stVal = clamp(hero.stamina ?? stMax, 0, stMax);
    const stk = stVal / stMax;
    const stCanDodge = stVal >= C.STAMINA.dodgeCost;
    const stY = py + 70;
    ctx.textAlign = 'left';
    ctx.fillStyle = stCanDodge ? 'rgba(214, 235, 196, 0.92)' : 'rgba(255, 166, 110, 0.95)';
    ctx.font = 'bold 13px "KaiTi", "STKaiti", "SimSun", serif';
    ctx.fillText('体力', hpX, stY + 5);
    const stX = hpX + 32;
    const stW = hpW - 32 - 50;
    const stH = 8;
    ctx.fillStyle = 'rgba(12, 6, 3, 0.85)';
    ctx.strokeStyle = stCanDodge ? 'rgba(190, 226, 170, 0.75)' : 'rgba(240, 150, 100, 0.85)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    pathRoundRect(ctx, stX, stY, stW, stH, 4);
    ctx.fill();
    ctx.stroke();
    if (stk > 0) {
      const sg2 = ctx.createLinearGradient(stX, 0, stX + stW, 0);
      if (stCanDodge) {
        sg2.addColorStop(0, '#b7ef9a');
        sg2.addColorStop(0.55, '#63cf9a');
        sg2.addColorStop(1, '#2f8f79');
      } else {
        sg2.addColorStop(0, '#e8a06a');
        sg2.addColorStop(1, '#a34a26');
      }
      ctx.fillStyle = sg2;
      ctx.beginPath();
      pathRoundRect(ctx, stX + 1.5, stY + 1.5, (stW - 3) * stk, stH - 3, 3);
      ctx.fill();
    }
    // 三段刻度（每次闪避 40）
    ctx.strokeStyle = 'rgba(14, 8, 4, 0.55)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 3; i += 1) {
      const gx = stX + (stW * i) / 3;
      ctx.beginPath();
      ctx.moveTo(gx, stY + 1);
      ctx.lineTo(gx, stY + stH - 1);
      ctx.stroke();
    }
    ctx.textAlign = 'right';
    ctx.fillStyle = stCanDodge ? 'rgba(226, 240, 208, 0.9)' : 'rgba(255, 176, 120, 0.95)';
    ctx.font = 'bold 12px "KaiTi", "STKaiti", "SimSun", serif';
    ctx.fillText(`${Math.floor(stVal)} / ${stMax}`, px + pw - 16, stY + 6);

    // 消耗品
    const iconY = py + 101;
    const potion = this.assets.items.potion;
    const molotov = this.assets.items.molotov;
    ctx.textAlign = 'left';
    if (potion) {
      ctx.globalAlpha = hero.potions > 0 ? 1 : 0.35;
      const ih = 28;
      const iw = ih * (__iw(potion) / __ih(potion));
      ctx.drawImage(potion, px + 94, iconY - ih / 2, iw, ih);
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = hero.potions > 0 ? '#f4e2ba' : 'rgba(200, 180, 150, 0.5)';
    ctx.font = 'bold 17px "KaiTi", "STKaiti", "SimSun", serif';
    ctx.fillText(`药 ×${hero.potions}`, px + 94 + 26, iconY + 2);
    if (molotov) {
      ctx.globalAlpha = hero.molotovs > 0 ? 1 : 0.35;
      const ih = 34;
      const iw = ih * (__iw(molotov) / __ih(molotov));
      ctx.drawImage(molotov, px + 196, iconY - ih / 2, iw, ih);
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = hero.molotovs > 0 ? '#f4e2ba' : 'rgba(200, 180, 150, 0.5)';
    ctx.fillText(`火 ×${hero.molotovs}`, px + 196 + 28, iconY + 2);
    // 灼烧状态（火区/点燃持续伤害提示）
    if (hero.burnTime > 0) {
      ctx.textAlign = 'right';
      ctx.fillStyle = '#ffab5a';
      ctx.font = 'bold 14px "KaiTi", "STKaiti", "SimSun", serif';
      ctx.fillText(`灼烧 ${hero.burnTime.toFixed(1)}s`, px + pw - 16, iconY + 3);
      ctx.textAlign = 'left';
    }

    /* ---------- 正上方：Boss 血条 ---------- */
    const b = this.boss;
    if (b?.active) {
      b.barGhost = b.barGhost == null ? b.hp : b.barGhost;
      b.barGhost += (b.hp - b.barGhost) * 0.12;
      if (b.barGhost < b.hp) b.barGhost = b.hp;
      const bw = 720;
      const bx = (C.VIEW_W - bw) / 2;
      const by = 26;
      // 血条底板（避免名牌 / 阶段 / 数值直接压在亮背景上看不清）
      ctx.save();
      const bossPanel = ctx.createLinearGradient(0, 8, 0, 100);
      bossPanel.addColorStop(0, 'rgba(24, 11, 5, 0.78)');
      bossPanel.addColorStop(1, 'rgba(42, 19, 9, 0.62)');
      ctx.fillStyle = bossPanel;
      ctx.strokeStyle = 'rgba(226, 184, 100, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      pathRoundRect(ctx, bx - 26, 8, bw + 52, 94, 12);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      // 名牌
      ctx.textAlign = 'center';
      ctx.fillStyle = '#f6d98a';
      ctx.font = 'bold 30px "KaiTi", "STKaiti", "SimSun", serif';
      ctx.strokeStyle = 'rgba(26, 10, 4, 0.85)';
      ctx.lineWidth = 5;
      ctx.strokeText('徐 鸿 儒', C.VIEW_W / 2, by + 2);
      ctx.fillText('徐 鸿 儒', C.VIEW_W / 2, by + 2);
      ctx.font = 'bold 18px "KaiTi", "STKaiti", "SimSun", serif';
      ctx.textAlign = 'right';
      ctx.fillStyle = b.phase === 2 ? '#ff9a78' : '#e9d3a2';
      ctx.fillText(b.phase === 2 ? '第二重 · 妖法怒潮' : '第一重 · 刀法', bx + bw, by + 2);
      ctx.textAlign = 'left';
      ctx.fillText(b.dead ? '伏诛' : '', bx, by + 2);

      const barY = by + 20;
      const barH = 24;
      // 底
      ctx.fillStyle = 'rgba(12, 6, 3, 0.86)';
      ctx.strokeStyle = 'rgba(232, 190, 110, 0.9)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      pathRoundRect(ctx, bx, barY, bw, barH, 7);
      ctx.fill();
      ctx.stroke();
      const k = clamp(b.hp / b.maxHp, 0, 1);
      const ghostK = clamp((b.barGhost ?? b.hp) / b.maxHp, 0, 1);
      // 残影血条
      if (ghostK > k) {
        ctx.fillStyle = 'rgba(255, 200, 150, 0.55)';
        ctx.beginPath();
        pathRoundRect(ctx, bx + 3, barY + 3, (bw - 6) * ghostK, barH - 6, 4);
        ctx.fill();
      }
      if (k > 0) {
        const bg = ctx.createLinearGradient(0, barY, 0, barY + barH);
        bg.addColorStop(0, '#f05a3a');
        bg.addColorStop(0.5, '#c02622');
        bg.addColorStop(1, '#6d0e12');
        ctx.fillStyle = bg;
        ctx.beginPath();
        pathRoundRect(ctx, bx + 3, barY + 3, (bw - 6) * k, barH - 6, 4);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 230, 190, 0.24)';
        ctx.beginPath();
        pathRoundRect(ctx, bx + 3, barY + 3, (bw - 6) * k, (barH - 6) * 0.4, 3);
        ctx.fill();
      }
      // 阶段线 60%
      const mk = (ratio, color, label) => {
        const mx = bx + 3 + (bw - 6) * ratio;
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(mx, barY + 1);
        ctx.lineTo(mx, barY + barH - 1);
        ctx.stroke();
        if (label) {
          ctx.fillStyle = color;
          ctx.font = 'bold 13px "KaiTi", "STKaiti", "SimSun", serif';
          ctx.textAlign = 'center';
          ctx.fillText(label, mx, barY + barH + 15);
        }
      };
      mk(0.6, 'rgba(247, 214, 126, 0.9)', '怒潮线');
      mk(0.25, 'rgba(255, 130, 90, 0.95)', '处决线');
      // 数值
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(246, 228, 196, 0.9)';
      ctx.font = 'bold 15px "KaiTi", "STKaiti", "SimSun", serif';
      ctx.fillText(`${Math.max(0, Math.ceil(b.hp))} / ${b.maxHp}`, bx + bw, barY + barH + 16);
      if (this.isExecutable(b)) {
        const pulse = 0.7 + 0.3 * Math.sin(this.time * 8);
        ctx.textAlign = 'left';
        ctx.fillStyle = `rgba(255, 216, 110, ${pulse})`;
        ctx.font = 'bold 20px "KaiTi", "STKaiti", "SimSun", serif';
        ctx.strokeStyle = 'rgba(26, 10, 4, 0.9)';
        ctx.lineWidth = 4;
        ctx.strokeText('E 处决', bx, barY + barH + 18);
        ctx.fillText('E 处决', bx, barY + barH + 18);
      }
    }

    // 小兵战波次提示（顶部中央小牌）
    if (this.battle && !this.arenas[this.battle.arenaIndex].boss && this.battle.waveIndex >= 0) {
      const arena = this.arenas[this.battle.arenaIndex];
      const wave = this.battle.waveIndex + 1;
      const alive = this.soldiers.filter((s) => s.active && !s.dead).length;
      const text = `${arena.subtitle} · 第 ${wave} / ${arena.waves.length} 波 · 余 ${alive + this.battle.queue.length}`;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.font = 'bold 21px "KaiTi", "STKaiti", "SimSun", serif';
      const tw = ctx.measureText(text).width + 40;
      ctx.fillStyle = 'rgba(22, 10, 5, 0.75)';
      ctx.strokeStyle = 'rgba(228, 186, 104, 0.8)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      pathRoundRect(ctx, C.VIEW_W / 2 - tw / 2, 22, tw, 38, 19);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f2d283';
      ctx.fillText(text, C.VIEW_W / 2, 42);
      ctx.restore();
    }

    // 屏幕底部键位提示
    ctx.save();
    const hintText = 'A / D 移动　空格 跳跃·蹬墙跳　J 攻击（空中两段）　K 闪避（可被打断）　L 蓄力冲刺·空中跳劈　U 药　I 火　E 处决　Esc 暂停';
    ctx.font = '15px "KaiTi", "STKaiti", "SimSun", serif';
    const hw = ctx.measureText(hintText).width + 40;
    ctx.fillStyle = 'rgba(16, 8, 4, 0.55)';
    ctx.beginPath();
    pathRoundRect(ctx, C.VIEW_W / 2 - hw / 2, C.VIEW_H - 34, hw, 26, 13);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(244, 228, 196, 0.9)';
    ctx.fillText(hintText, C.VIEW_W / 2, C.VIEW_H - 20);
    ctx.restore();

    /* ---------- 战斗流程已清标记等可在后续扩展 ---------- */
    ctx.restore();
  }

  renderBannerAndNotice(ctx) {
    const banner = this.banner;
    if (banner) {
      const e = banner.elapsed;
      let alpha = 1;
      if (e < 0.28) alpha = e / 0.28;
      else if (e > banner.duration - 0.45) alpha = Math.max(0, (banner.duration - e) / 0.45);
      const gold = banner.tone !== 'red';
      const y = 218;
      ctx.save();
      ctx.globalAlpha = clamp(alpha, 0, 1);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      // 大标题
      ctx.font = 'bold 62px "KaiTi", "STKaiti", "SimSun", serif';
      ctx.lineWidth = 9;
      ctx.strokeStyle = 'rgba(24, 9, 3, 0.88)';
      ctx.strokeText(banner.text, C.VIEW_W / 2, y);
      const grad = ctx.createLinearGradient(0, y - 40, 0, y + 40);
      if (gold) {
        grad.addColorStop(0, '#fff1c4');
        grad.addColorStop(0.5, '#f3cf7e');
        grad.addColorStop(1, '#c48d34');
      } else {
        grad.addColorStop(0, '#ffd0b0');
        grad.addColorStop(0.5, '#ff7a58');
        grad.addColorStop(1, '#b0281f');
      }
      ctx.fillStyle = grad;
      ctx.fillText(banner.text, C.VIEW_W / 2, y);
      // 装饰线
      ctx.strokeStyle = gold ? 'rgba(246, 214, 140, 0.8)' : 'rgba(255, 140, 100, 0.8)';
      ctx.lineWidth = 2;
      const lw = 220;
      ctx.beginPath();
      ctx.moveTo(C.VIEW_W / 2 - lw / 2, y + 42);
      ctx.lineTo(C.VIEW_W / 2 + lw / 2, y + 42);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(C.VIEW_W / 2, y + 42, 4.5, 0, TAU);
      ctx.fillStyle = gold ? '#f3cf7e' : '#ff8a62';
      ctx.fill();
      if (banner.sub) {
        ctx.font = 'bold 23px "KaiTi", "STKaiti", "SimSun", serif';
        ctx.lineWidth = 5;
        ctx.strokeStyle = 'rgba(24, 9, 3, 0.85)';
        ctx.strokeText(banner.sub, C.VIEW_W / 2, y + 74);
        ctx.fillStyle = '#f4e3bc';
        ctx.fillText(banner.sub, C.VIEW_W / 2, y + 74);
      }
      ctx.restore();
    }
  }
}

export async function createGame({ canvas, onStatus, onPause, onAfterRender = null, hero = null }) {
  const assets = await loadGameAssets(canvas, hero);
  const engine = new GameEngine({ canvas, assets, onStatus, onPause, onAfterRender });
  try {
    await engine.init();
  } catch (error) {
    // 主角皮肤素材损坏等导致装配失败时，先清理已挂载的 rig，避免残留隐藏 DOM
    try {
      engine.destroy();
    } catch (_) {
      /* ignore */
    }
    throw error;
  }
  return engine;
}
