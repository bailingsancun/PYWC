/**
 * 实现功能：微信小程序服务端接口封装（登录 / 小程序码 / 订阅消息）
 * 职责：
 *   1) code2session：用 wx.login 的 code 换 openid/unionid；
 *   2) access_token：全局缓存（提前 5 分钟刷新），供小程序码与订阅消息使用；
 *   3) getUnlimitedCode：生成带参小程序码（scene 上限 32 字符）；
 *   4) sendSubscribe：发送订阅消息；
 *   5) 未配置 AppID/Secret 或 WECHAT_MOCK=1 时进入 mock：登录返回模拟 openid、二维码返回占位 SVG、
 *      订阅返回 mock 成功，保证开发/演示阶段整条链路可跑通（响应体带 mock:true 明确标识）。
 * 说明：所有上游错误只回传可读摘要，不泄露 secret；access_token 不落盘、不写日志。
 * 接口/函数清单：
 *   - createWechatClient(config)：{ mock, code2session, getAccessToken, getUnlimitedCode, sendSubscribe }
 */
import crypto from 'node:crypto';

const JSON_TIMEOUT_MS = 10000;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** SVG 里插入外部字符串前必须转义（scene 来自查询串，防反射型注入） */
const escapeXml = (value = '') => String(value).replace(/[&<>"']/g, (ch) => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&apos;',
}[ch]));

export const createWechatClient = (config = {}) => {
  const appid = String(config.WECHAT_APPID || '').trim();
  const secret = String(config.WECHAT_SECRET || '').trim();
  const base = String(config.WECHAT_API_BASE || 'https://api.weixin.qq.com').replace(/\/+$/, '');
  // 显式 mock，或能力缺失时自动降级（保证开发环境可用）
  const mock = config.WECHAT_MOCK === '1' || !appid || !secret;

  let cache = { token: '', expiresAt: 0 };

  const mockOpenid = (code) =>
    `mock_${crypto.createHash('sha1').update(`${appid}:${code}`).digest('hex').slice(0, 20)}`;

  const requestJson = async (url, options = {}) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), JSON_TIMEOUT_MS);
    try {
      const response = await fetch(url, { ...options, signal: controller.signal });
      const text = await response.text();
      let data;
      try {
        data = JSON.parse(text);
      } catch {
        throw new Error(`微信接口返回非 JSON（HTTP ${response.status}）`);
      }
      return data;
    } catch (error) {
      if (error?.name === 'AbortError') throw new Error('微信接口超时');
      throw error;
    } finally {
      clearTimeout(timer);
    }
  };

  /** code → { openid, unionid, sessionKey } */
  const code2session = async (code) => {
    const jsCode = String(code || '').trim();
    if (!jsCode) throw new Error('缺少登录 code');
    if (mock) {
      return { openid: mockOpenid(jsCode), unionid: '', sessionKey: 'mock', mock: true };
    }
    const url = `${base}/sns/jscode2session?appid=${encodeURIComponent(appid)}`
      + `&secret=${encodeURIComponent(secret)}`
      + `&js_code=${encodeURIComponent(jsCode)}&grant_type=authorization_code`;
    const data = await requestJson(url);
    if (data.errcode) throw new Error(`微信登录失败（${data.errcode}）：${data.errmsg || '未知错误'}`);
    if (!data.openid) throw new Error('微信登录失败：未返回 openid');
    return { openid: data.openid, unionid: data.unionid || '', sessionKey: data.session_key || '', mock: false };
  };

  /** access_token（内存缓存，提前 5 分钟刷新；失败重试一次） */
  const getAccessToken = async () => {
    if (mock) {
      cache = { token: 'mock_access_token', expiresAt: Date.now() + 7200 * 1000 };
      return cache.token;
    }
    if (cache.token && Date.now() < cache.expiresAt) return cache.token;

    for (let attempt = 0; attempt < 2; attempt += 1) {
      const url = `${base}/cgi-bin/token?grant_type=client_credential`
        + `&appid=${encodeURIComponent(appid)}&secret=${encodeURIComponent(secret)}`;
      try {
        const data = await requestJson(url);
        if (data.errcode) throw new Error(`获取 access_token 失败（${data.errcode}）：${data.errmsg || ''}`);
        if (!data.access_token) throw new Error('获取 access_token 失败：未返回 token');
        const ttl = Math.max(60, Number(data.expires_in) || 7200);
        // 提前 5 分钟刷新；ttl 很小时（<300s）保底 30 秒，避免每次请求都重新换 token
        cache = { token: data.access_token, expiresAt: Date.now() + Math.max(30, ttl - 300) * 1000 };
        return cache.token;
      } catch (error) {
        if (attempt === 1) throw error;
        await sleep(500);
      }
    }
    throw new Error('获取 access_token 失败');
  };

  /**
   * 生成带参小程序码。
   * @param {{scene:string, page?:string, width?:number, envVersion?:'develop'|'trial'|'release'}} input
   * @returns {Promise<{ buffer: Buffer, contentType: string, mock: boolean }>}
   */
  const getUnlimitedCode = async ({ scene, page = 'pages-v2/entry/entry', width = 280, envVersion = 'develop' } = {}) => {
    const safeScene = String(scene || '').trim().slice(0, 32);
    if (!safeScene) throw new Error('缺少 scene 参数');
    const safePage = String(page || '').replace(/^\/+/, '').slice(0, 128);

    if (mock) {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${width}">
<rect width="100%" height="100%" fill="#fff8e1"/>
<rect x="16" y="16" width="${width - 32}" height="${width - 32}" fill="none" stroke="#3e2723" stroke-width="4"/>
<text x="50%" y="44%" text-anchor="middle" font-size="18" fill="#3e2723" font-family="serif">扫码入馆（演示占位）</text>
<text x="50%" y="56%" text-anchor="middle" font-size="14" fill="#7a5b4a" font-family="monospace">${escapeXml(safeScene)}</text>
<text x="50%" y="66%" text-anchor="middle" font-size="11" fill="#7a5b4a" font-family="serif">配置 AppID/Secret 后生成真实小程序码</text>
</svg>`;
      return { buffer: Buffer.from(svg, 'utf8'), contentType: 'image/svg+xml; charset=utf-8', mock: true };
    }

    const token = await getAccessToken();
    const url = `${base}/wxa/getwxacodeunlimit?access_token=${encodeURIComponent(token)}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scene: safeScene,
          page: safePage,
          width: Math.min(1024, Math.max(160, Number(width) || 280)),
          check_path: false,
          env_version: envVersion,
          auto_color: false,
          line_color: { r: 62, g: 39, b: 35 },
          is_hyaline: false,
        }),
        signal: controller.signal,
      });
      const contentType = response.headers.get('content-type') || '';
      // 微信成功时返回图片（image/*），失败时返回 JSON 或纯文本；非图片一律按错误处理
      if (!response.ok || !contentType.toLowerCase().startsWith('image/')) {
        const text = await response.text().catch(() => '');
        let detail = text.slice(0, 200);
        try {
          const parsed = JSON.parse(text);
          detail = `${parsed.errcode || ''} ${parsed.errmsg || ''}`.trim();
        } catch {
          // 保持原文
        }
        throw new Error(`生成小程序码失败：${detail || `HTTP ${response.status}`}`);
      }
      const buffer = Buffer.from(await response.arrayBuffer());
      return { buffer, contentType: contentType || 'image/png', mock: false };
    } catch (error) {
      if (error?.name === 'AbortError') throw new Error('生成小程序码超时');
      throw error;
    } finally {
      clearTimeout(timer);
    }
  };

  /**
   * 发送订阅消息。
   * @param {{openid:string, templateId:string, page?:string, data:object, miniprogramState?:string}} input
   */
  const sendSubscribe = async ({ openid, templateId, page = '', data = {}, miniprogramState = 'developer' } = {}) => {
    if (!openid) throw new Error('缺少 openid');
    if (!templateId) throw new Error('缺少订阅模板 ID');
    if (mock) return { ok: true, errcode: 0, errmsg: 'ok(mock)', mock: true };

    const token = await getAccessToken();
    const url = `${base}/cgi-bin/message/subscribe/send?access_token=${encodeURIComponent(token)}`;
    const payload = {
      touser: openid,
      template_id: templateId,
      page: String(page || '').replace(/^\/+/, ''),
      data,
      miniprogram_state: ['developer', 'trial', 'formal'].includes(miniprogramState) ? miniprogramState : 'developer',
      lang: 'zh_CN',
    };
    const result = await requestJson(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (result.errcode) {
      const message = `${result.errcode} ${result.errmsg || ''}`.trim();
      throw new Error(`发送订阅消息失败：${message}`);
    }
    return { ok: true, errcode: 0, errmsg: 'ok', mock: false };
  };

  return { mock, appid, code2session, getAccessToken, getUnlimitedCode, sendSubscribe };
};
