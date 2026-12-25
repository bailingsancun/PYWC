/**
 * 实现功能：系统信息（替代 window.innerWidth / innerHeight / matchMedia）
 * 职责：所有尺寸一次读取、缓存，页面需要时取；提供横竖屏判断。
 */
let cached = null;

/** 读取窗口信息（uni.getWindowInfo 需 HBuilderX 3.4+/基础库 2.20+，兜底 getSystemInfoSync） */
export const getWindowInfo = () => {
  if (cached) return cached;
  try {
    const info = typeof uni.getWindowInfo === 'function' ? uni.getWindowInfo() : uni.getSystemInfoSync();
    cached = {
      width: Number(info.windowWidth || info.screenWidth || 375),
      height: Number(info.windowHeight || info.screenHeight || 667),
      pixelRatio: Number(info.pixelRatio || 2),
      safeArea: info.safeArea || null,
    };
  } catch (error) {
    cached = { width: 375, height: 667, pixelRatio: 2, safeArea: null };
  }
  return cached;
};

/** 仅屏幕尺寸变化时清缓存（页面 resize 监听里调用） */
export const refreshWindowInfo = () => {
  cached = null;
  return getWindowInfo();
};

export const windowWidth = () => getWindowInfo().width;
export const windowHeight = () => getWindowInfo().height;

/** 等价 window.matchMedia('(orientation: landscape)').matches */
export const isLandscape = () => windowWidth() > windowHeight();

/** 等价 window.innerWidth / innerHeight 的常用写法 */
export const screen = () => ({ width: windowWidth(), height: windowHeight() });

/** 等价 navigator.vibrate(ms) */
export const vibrate = (ms = 10) => {
  try {
    uni.vibrateShort({ type: 'light' });
  } catch (error) {
    // 设备不支持时忽略
  }
};

/** 等价 navigator.clipboard.writeText */
export const copyText = (text = '') => new Promise((resolve, reject) => {
  uni.setClipboardData({
    data: String(text),
    success: () => resolve(true),
    fail: (error) => reject(new Error(error?.errMsg || '复制失败')),
  });
});

/** 页面标题（等价 document.title） */
export const setTitle = (title = '') => {
  try {
    uni.setNavigationBarTitle({ title: String(title) });
  } catch (error) {
    // 自定义导航栏下无效，忽略
  }
};
