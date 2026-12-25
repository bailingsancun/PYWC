/**
 * 实现功能：小程序登录态的自签 token（HMAC-SHA256，无第三方依赖）
 * 职责：签发/校验 Bearer token；payload 只放 uid/openid 与过期时间，不放敏感信息。
 *       与微信侧解耦——微信只负责证明"这个 code 对应的 openid 是谁"。
 * 接口/函数清单：
 *   - createTokenService(secret, ttlSeconds)：{ sign(payload), verify(token) }
 */
import crypto from 'node:crypto';

const encode = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');

const hmac = (secret, data) => crypto.createHmac('sha256', secret).update(data).digest('base64url');

export const createTokenService = (secret, ttlSeconds = 2592000) => {
  // 未配置密钥时用进程内随机密钥（重启后旧 token 失效，属可接受的降级）
  const key = secret && String(secret).trim() ? String(secret).trim() : crypto.randomBytes(32).toString('hex');
  const ttl = Math.max(60, Number(ttlSeconds) || 2592000);

  const sign = (payload = {}) => {
    const now = Math.floor(Date.now() / 1000);
    const body = encode({ ...payload, iat: now, exp: now + ttl });
    return `${body}.${hmac(key, body)}`;
  };

  const verify = (token = '') => {
    const value = String(token || '').replace(/^Bearer\s+/i, '').trim();
    const dot = value.lastIndexOf('.');
    if (dot <= 0) return null;
    const body = value.slice(0, dot);
    const signature = value.slice(dot + 1);
    const expected = hmac(key, body);
    // 定长比较，避免时序侧信道
    const a = Buffer.from(signature);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    let payload;
    try {
      payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    } catch {
      return null;
    }
    if (!payload || typeof payload.exp !== 'number' || payload.exp * 1000 <= Date.now()) return null;
    return payload;
  };

  return { sign, verify, ttl };
};
