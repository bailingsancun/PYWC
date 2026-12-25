/**
 * 实现功能：登录态 store（静默登录 + 用户信息 + mock 标识）
 * 职责：
 *   1) silentLogin()：有 token 先校验，失效或没有就 uni.login → 服务端换 token；
 *      未配置真实 AppID（开发者工具游客模式）时用模拟 code，服务端 mock 模式可完成注册；
 *   2) 暴露响应式 user / mock / ready 供页面展示；
 *   3) 失败不抛给调用方（页面不因登录失败白屏），只在控制台留痕。
 * 用法：App.vue onLaunch 调 silentLogin()；页面用 useAuth().user。
 */
import { ref, computed } from 'vue';
import { loginByWechat, fetchMe, getAppConfig } from '@/api/app.js';
import { getToken, setToken, clearToken, getCachedUser, setCachedUser } from '@/utils/token.js';

const user = ref(getCachedUser());
const mock = ref(false);
const ready = ref(Boolean(getToken()));
const error = ref('');
const appConfig = ref({ mock: false, appidConfigured: false, templates: { quiz: '', event: '' } });

let loginPromise = null;

const isLoggedIn = computed(() => Boolean(user.value));

/** uni.login 的 Promise 封装；游客模式/无 AppID 时降级为模拟 code */
const wechatCode = () => new Promise((resolve) => {
  try {
    uni.login({
      provider: 'weixin',
      success: (result) => resolve({ code: result?.code || '', mock: false }),
      fail: () => resolve({ code: '', mock: true }),
    });
  } catch (err) {
    resolve({ code: '', mock: true });
  }
});

const applyUser = (payload, isMock) => {
  user.value = payload || null;
  mock.value = Boolean(isMock);
  setCachedUser(payload || null);
  ready.value = true;
};

const doLogin = async () => {
  const { code, mock: needMock } = await wechatCode();
  // 模拟 code：服务端处于 WECHAT_MOCK 或未配置 AppID 时可用；真实环境会返回错误
  const finalCode = code || `dev-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const result = await loginByWechat(finalCode);
  setToken(result?.token || '');
  applyUser(result?.user || null, result?.mock || needMock);
  return result;
};

/**
 * 静默登录：页面可直接调用，重复调用复用同一个 Promise。
 * 失败时返回 null，不抛出。
 */
export const silentLogin = async () => {
  if (loginPromise) return loginPromise;
  loginPromise = (async () => {
    try {
      if (getToken()) {
        try {
          const me = await fetchMe();
          applyUser(me?.user || null, mock.value);
          return me?.user || null;
        } catch (err) {
          // token 失效：清掉重新登录
          if (err?.status === 401) clearToken();
        }
      }
      const result = await doLogin();
      return result?.user || null;
    } catch (err) {
      error.value = err?.message || '登录失败';
      mock.value = true;
      ready.value = true;
      console.warn('[auth] 静默登录失败（不影响浏览）：', error.value);
      return null;
    } finally {
      loginPromise = null;
    }
  })();
  return loginPromise;
};

/** 拉服务端能力配置（mock/模板 ID），用于决定是否显示订阅入口 */
export const loadAppConfig = async () => {
  try {
    const data = await getAppConfig();
    appConfig.value = {
      mock: Boolean(data?.mock),
      appidConfigured: Boolean(data?.appidConfigured),
      templates: data?.templates || { quiz: '', event: '' },
      userService: Boolean(data?.userService),
    };
    return appConfig.value;
  } catch (err) {
    console.warn('[auth] 读取应用配置失败：', err?.message || err);
    return appConfig.value;
  }
};

export const logout = () => {
  clearToken();
  setCachedUser(null);
  user.value = null;
  ready.value = false;
};

export const useAuth = () => ({
  user,
  mock,
  ready,
  error,
  isLoggedIn,
  appConfig,
  silentLogin,
  loadAppConfig,
  logout,
});

export default useAuth;
