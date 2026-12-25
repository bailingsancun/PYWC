/**
 * 实现功能：路由适配（替代 vue-router）
 * 职责：保持 V2 页面里的 `useRouter()/useRoute()` 调用形状不变，内部换成 uni 页面栈：
 *   - useRouter().push('/select')  → uni.navigateTo / redirectTo（按 REPLACE 表）
 *   - useRoute().query             → 从 getCurrentPages() 的 options 读页面参数
 *   - back()                       → uni.navigateBack
 * 说明：V2 用的是 redirectTo 式跳转（页面栈只留一个），这里默认用 redirectTo 保持一致，
 *       底部 tab 用 navigateTo 会产生页面栈堆积，故统一 redirectTo。
 */

/** V2 路径 → 小程序页面路径 */
const ROUTE_TABLE = {
  '/': 'pages-v2/index/index',
  '/index': 'pages-v2/index/index',
  '/select': 'pages-v2/select/select',
  '/display': 'pages-v2/display/display',
  '/process': 'pages-v2/process/process',
  '/interactive': 'pages-v2/interactive/interactive',
  '/quiz': 'pages-v2/quiz/quiz',
  '/history': 'pages-v2/history/history',
  '/school': 'pages-v2/school/school',
  '/curtain': 'pages-v2/curtain/curtain',
  '/entry': 'pages-v2/entry/entry',
  '/profile': 'pages-v2/profile/profile',
  '/game': 'pages-game/game/game',
};

const HOME_PATH = 'pages-v2/index/index';

/** 小程序页面路径 → V2 路由（供 useRoute().path 使用，让页面里 route.path 判断仍然成立） */
const PAGE_TO_ROUTE = Object.entries(ROUTE_TABLE).reduce((acc, [routePath, pagePath]) => {
  if (!acc[pagePath]) acc[pagePath] = routePath;
  return acc;
}, {});

/** 把 V2 的 path + query 拼成小程序 url */
export const buildUrl = (location) => {
  const target = typeof location === 'string' ? { path: location } : (location || {});
  const path = String(target.path || target.url || '/');
  const page = ROUTE_TABLE[path] || HOME_PATH;
  const query = target.query && Object.keys(target.query).length
    ? Object.entries(target.query)
      .filter(([, value]) => value !== undefined && value !== null && value !== '')
      .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
      .join('&')
    : '';
  return `/${page}${query ? `?${query}` : ''}`;
};

const navigate = (location, mode = 'redirect') => new Promise((resolve, reject) => {
  const url = buildUrl(location);
  const options = {
    url,
    success: resolve,
    fail: (error) => {
      // 已经是当前页（redirectTo 到自身）会 fail，视为成功
      if (/same page|重复/i.test(error?.errMsg || '')) {
        resolve();
        return;
      }
      reject(new Error(error?.errMsg || '跳转失败'));
    },
  };
  if (mode === 'navigate') {
    uni.navigateTo(options);
    return;
  }
  uni.redirectTo(options);
});

/** 与 vue-router 的 useRouter() 返回形状对齐（仅用到的成员）
 *  push 必须压栈（navigateTo），否则二级页返回时栈里只有 1 层，会回落到首页；
 *  replace 才是替换当前页（底部 tab 用，避免栈堆积）。 */
export const useRouter = () => ({
  push: (location) => navigate(location, 'navigate'),
  replace: (location) => navigate(location, 'redirect'),
  navigateTo: (location) => navigate(location, 'navigate'),
  back: () => {
    const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : [];
    if (pages.length > 1) {
      uni.navigateBack();
    } else {
      uni.redirectTo({ url: `/${HOME_PATH}` });
    }
  },
  /** 保留 V2 里 `router.currentRoute.value` 的最小可用形状 */
  currentRoute: { value: { path: '/', query: {} } },
});

/** 当前页面参数（等价 route.query） */
export const useRoute = () => {
  const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : [];
  const page = pages[pages.length - 1];
  const options = (page && (page.options || page.$page?.options)) || {};
  const pagePath = page?.route || '';
  // 返回 V2 路由（如 '/select'）而不是小程序页面路径，页面里的 route.path 判断才成立
  const routePath = PAGE_TO_ROUTE[pagePath] || (pagePath ? `/${pagePath}` : '/');
  return { path: routePath, query: { ...options } };
};

/** 页面跳转后需要带上的公共参数（region 等），供交互页使用 */
export const withRegion = (path, region) => (region ? { path, query: { region } } : { path });

export default { useRouter, useRoute, buildUrl, withRegion };
