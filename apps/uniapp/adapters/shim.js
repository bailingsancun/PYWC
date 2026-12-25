/**
 * 实现功能：平台差异垫片（在小程序端补齐 Web 全局 API）
 * 职责：让 V2 页面里未改造的浏览器调用尽量照常工作：
 *   - requestAnimationFrame / cancelAnimationFrame（小程序无全局 rAF）
 *   - localStorage（映射到 uni 同步存储）
 *   - performance.now（基础库有则用原生，无则 Date.now 兜底）
 * 用法：在 App.vue 顶部 `import '@/adapters/shim.js'`（必须在任何组件 setup 之前）
 */

const g = typeof globalThis !== 'undefined' ? globalThis : {};

/* ---------- rAF ---------- */
if (typeof g.requestAnimationFrame !== 'function') {
  let rafSeq = 0;
  const timers = new Map();
  g.requestAnimationFrame = (callback) => {
    const id = ++rafSeq;
    const timer = setTimeout(() => {
      timers.delete(id);
      // 小程序逻辑层没有高精度时间戳，用 Date.now() 即可（动画只依赖相对差值）
      callback(Date.now());
    }, 16);
    timers.set(id, timer);
    return id;
  };
  g.cancelAnimationFrame = (id) => {
    const timer = timers.get(id);
    if (timer) {
      clearTimeout(timer);
      timers.delete(id);
    }
  };
}

/* ---------- performance.now ---------- */
if (typeof g.performance !== 'object' || typeof g.performance?.now !== 'function') {
  const start = Date.now();
  g.performance = { now: () => Date.now() - start };
}

/* ---------- localStorage ---------- */
const STORAGE_PREFIX = 'dsh-ls:';
/* ---------- window / document / navigator ----------
 * 小程序逻辑层没有这些浏览器全局对象，而 V2 代码里仍有少量直接调用。
 * 这里给出「足够用且不会炸」的最小实现：
 *   - window.innerWidth/innerHeight 用 getter 实时读窗口信息
 *   - window.addEventListener 映射到 uni.onWindowResize（页面 resize 监听）
 *   - document.querySelector 返回 null（调用方都带可选链或已兜底）
 */
const readWindow = () => {
  try {
    const info = typeof uni.getWindowInfo === 'function' ? uni.getWindowInfo() : uni.getSystemInfoSync();
    return { width: Number(info.windowWidth || 375), height: Number(info.windowHeight || 667) };
  } catch (error) {
    return { width: 375, height: 667 };
  }
};

if (typeof g.window === 'undefined' || g.window === null) {
  g.window = {
    get innerWidth() {
      return readWindow().width;
    },
    get innerHeight() {
      return readWindow().height;
    },
    location: { href: '', origin: '', protocol: 'https:' },
    history: { state: null, back() {}, pushState() {}, replaceState() {} },
    addEventListener(type, handler) {
      if (type === 'resize' && typeof uni.onWindowResize === 'function') {
        uni.onWindowResize(handler);
      }
    },
    removeEventListener(type, handler) {
      if (type === 'resize' && typeof uni.offWindowResize === 'function') {
        uni.offWindowResize(handler);
      }
    },
    matchMedia(query = '') {
      const landscape = readWindow().width > readWindow().height;
      const matches = /landscape/.test(query) ? landscape : !landscape;
      return { matches, media: query, addEventListener() {}, removeEventListener() {} };
    },
    setTimeout: (...args) => setTimeout(...args),
    clearTimeout: (id) => clearTimeout(id),
    setInterval: (...args) => setInterval(...args),
    clearInterval: (id) => clearInterval(id),
  };
}

if (typeof g.document === 'undefined' || g.document === null) {
  g.document = {
    hidden: false,
    title: '',
    querySelector: () => null,
    querySelectorAll: () => [],
    getElementById: () => null,
    // 小程序没有 DOM 工厂：调用方必须自己判断 null（AiGuide 的上传裁剪已降级）
    createElement: () => null,
    addEventListener() {},
    removeEventListener() {},
    body: { appendChild() {}, removeChild() {} },
  };
}

if (typeof g.navigator === 'undefined' || g.navigator === null) {
  g.navigator = {
    vibrate: () => true,
    userAgent: 'miniprogram',
  };
}

if (typeof g.localStorage !== 'object' || g.localStorage === null) {
  g.localStorage = {
    getItem(key) {
      const raw = uni.getStorageSync(`${STORAGE_PREFIX}${key}`);
      return raw === '' || raw === undefined ? null : String(raw);
    },
    setItem(key, value) {
      try {
        uni.setStorageSync(`${STORAGE_PREFIX}${key}`, String(value));
      } catch (error) {
        // 存储写满时静默失败，与浏览器隐私模式行为一致
      }
    },
    removeItem(key) {
      try {
        uni.removeStorageSync(`${STORAGE_PREFIX}${key}`);
      } catch (error) {
        // 忽略
      }
    },
  };
}
