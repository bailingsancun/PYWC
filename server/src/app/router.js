/**
 * 实现功能：小程序应用侧 HTTP 路由（登录 / 小程序码 / 订阅消息），挂在 /api/app 下
 * 职责：
 *   POST /api/app/auth/login      { code }                         → { token, user, mock }
 *   GET  /api/app/auth/me         Authorization: Bearer <token>    → { user }
 *   POST /api/app/auth/profile    { nickname, avatarUrl }          → { user }
 *   GET  /api/app/qr?scene=...&width=280&env=develop               → image/png|image/svg+xml（公开）
 *   GET  /api/app/qr?mine=1        Authorization（个人入馆码）
 *   GET  /api/app/config                                           → { mock, appidConfigured, templates }
 *   POST /api/app/notify/subscribe { kind|templateId, page, data } → { ok, mock }
 *   GET  /api/app/notify/logs      Authorization（最近订阅记录）     → { logs: [...] }
 * 说明：与 AI 服务共用 8788 端口；用户库使用独立可写连接池（src/app/db.js）。
 * 接口/函数清单：
 *   - createAppRouter({ pool, config })：返回 (req, res, rest, method) => Promise<boolean>
 */
import { ok, fail } from '../envelope.js';
import { createWechatClient } from './wechat.js';
import { createTokenService } from './token.js';

const MAX_BODY = 32 * 1024;
const LOGIN_RATE_MAX = 30;
const LOGIN_RATE_WINDOW_MS = 60 * 1000;

/** 读取 JSON 请求体（对象；空体返回 {}） */
const readJson = (req, maxBytes = MAX_BODY) => new Promise((resolve, reject) => {
  let size = 0;
  let overflow = false;
  const parts = [];
  req.on('data', (chunk) => {
    if (overflow) return;
    size += chunk.length;
    if (size > maxBytes) {
      overflow = true;
      parts.length = 0;
      return;
    }
    parts.push(chunk);
  });
  req.on('end', () => {
    if (overflow) {
      reject(new Error('请求体过大'));
      return;
    }
    if (!parts.length) {
      resolve({});
      return;
    }
    try {
      const parsed = JSON.parse(Buffer.concat(parts).toString('utf8'));
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        reject(new Error('请求体必须是 JSON 对象'));
        return;
      }
      resolve(parsed);
    } catch {
      reject(new Error('请求体不是合法 JSON'));
    }
  });
  req.on('error', reject);
});

const sendJson = (res, payload) => {
  if (res.writableEnded || res.destroyed) return;
  const status = Number(payload?.code) >= 400 ? Number(payload.code) : 200;
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
};

const sendBuffer = (res, buffer, contentType) => {
  if (res.writableEnded || res.destroyed) return;
  res.writeHead(200, {
    'Content-Type': contentType || 'application/octet-stream',
    'Content-Length': buffer.length,
    'Cache-Control': 'no-store',
  });
  res.end(buffer);
};

const bearerOf = (req) => String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();

const publicUser = (row) => ({
  id: Number(row.id),
  nickname: row.nickname || '',
  avatarUrl: row.avatar_url || '',
  createdAt: row.created_at || '',
  lastLoginAt: row.last_login_at || '',
});

export const createAppRouter = ({ pool, config }) => {
  const wechat = createWechatClient(config);
  const tokens = createTokenService(config.APP_TOKEN_SECRET, config.APP_TOKEN_TTL);
  const dbReady = Boolean(pool);

  // 登录限流：每 IP 每分钟 30 次
  const buckets = new Map();
  const allowLogin = (req) => {
    const ip = req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const bucket = buckets.get(ip);
    if (!bucket || now >= bucket.resetAt) {
      buckets.set(ip, { count: 1, resetAt: now + LOGIN_RATE_WINDOW_MS });
      return true;
    }
    bucket.count += 1;
    return bucket.count <= LOGIN_RATE_MAX;
  };

  const findUserByOpenid = async (openid) => {
    const [rows] = await pool.execute('SELECT * FROM app_user WHERE openid = ? LIMIT 1', [openid]);
    return rows[0] || null;
  };

  const findUserById = async (id) => {
    const [rows] = await pool.execute('SELECT * FROM app_user WHERE id = ? LIMIT 1', [id]);
    return rows[0] || null;
  };

  /** 从 Bearer token 解析出库里的用户；失败返回 null */
  const authenticate = async (req) => {
    const payload = tokens.verify(bearerOf(req));
    if (!payload || !pool) return null;
    const user = await findUserById(payload.uid);
    return user || null;
  };

  return async (req, res, rest, method) => {
    const path = rest || '/';

    if (path === '/config' && method === 'GET') {
      sendJson(res, ok({
        mock: wechat.mock,
        appidConfigured: Boolean(config.WECHAT_APPID && config.WECHAT_SECRET),
        templates: {
          quiz: config.SUBSCRIBE_TEMPLATE_QUIZ || '',
          event: config.SUBSCRIBE_TEMPLATE_EVENT || '',
        },
        userService: dbReady,
      }));
      return true;
    }

    if (path === '/auth/login' && method === 'POST') {
      if (!allowLogin(req)) {
        sendJson(res, fail('登录请求过于频繁，请稍后再试', 429));
        return true;
      }
      if (!dbReady) {
        sendJson(res, fail('用户库未初始化：请检查数据库权限或手动执行 server/sql/wechat_app.sql', 503));
        return true;
      }
      let body;
      try {
        body = await readJson(req);
      } catch (error) {
        sendJson(res, fail(error.message, 400));
        return true;
      }
      const code = String(body.code || '').trim();
      if (!code) {
        sendJson(res, fail('缺少登录 code', 400));
        return true;
      }
      try {
        const session = await wechat.code2session(code);
        const nickname = String(body.nickname || '').trim().slice(0, 64);
        const avatarUrl = String(body.avatarUrl || '').trim().slice(0, 512);
        await pool.execute(
          `INSERT INTO app_user (openid, unionid, nickname, avatar_url)
           VALUES (?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE unionid = VALUES(unionid), last_login_at = NOW()`,
          [session.openid, session.unionid || '', nickname, avatarUrl],
        );
        const user = await findUserByOpenid(session.openid);
        if (!user) throw new Error('用户创建失败');
        const token = tokens.sign({ uid: Number(user.id), openid: session.openid });
        sendJson(res, ok({ token, user: publicUser(user), mock: Boolean(session.mock) }));
      } catch (error) {
        console.error(`[app] 登录失败：${error.message}`);
        sendJson(res, fail(`登录失败：${error.message}`, 502));
      }
      return true;
    }

    if (path === '/auth/me' && method === 'GET') {
      if (!dbReady) {
        sendJson(res, fail('用户库未初始化', 503));
        return true;
      }
      const user = await authenticate(req);
      if (!user) {
        sendJson(res, fail('登录已失效，请重新登录', 401));
        return true;
      }
      sendJson(res, ok({ user: publicUser(user) }));
      return true;
    }

    if (path === '/auth/profile' && method === 'POST') {
      if (!dbReady) {
        sendJson(res, fail('用户库未初始化', 503));
        return true;
      }
      const user = await authenticate(req);
      if (!user) {
        sendJson(res, fail('登录已失效，请重新登录', 401));
        return true;
      }
      let body;
      try {
        body = await readJson(req);
      } catch (error) {
        sendJson(res, fail(error.message, 400));
        return true;
      }
      const nickname = String(body.nickname ?? '').trim().slice(0, 64);
      const avatarUrl = String(body.avatarUrl ?? '').trim().slice(0, 512);
      await pool.execute(
        'UPDATE app_user SET nickname = ?, avatar_url = ? WHERE id = ?',
        [nickname || user.nickname, avatarUrl || user.avatar_url, Number(user.id)],
      );
      const fresh = await findUserById(Number(user.id));
      sendJson(res, ok({ user: publicUser(fresh || user) }));
      return true;
    }

    if (path === '/qr' && method === 'GET') {
      const url = new URL(req.url || '/', 'http://localhost');
      const width = Number(url.searchParams.get('width') || 280);
      const envVersion = ['develop', 'trial', 'release'].includes(url.searchParams.get('env') || '')
        ? url.searchParams.get('env')
        : 'develop';
      let scene = String(url.searchParams.get('scene') || '').trim();
      let targetPage = String(url.searchParams.get('page') || 'pages-v2/entry/entry').replace(/^\/+/, '');

      if (url.searchParams.get('mine') === '1') {
        // 个人入馆码：需要登录；<image> 无法带 Authorization 头，允许 ?token= 兜底
        let user = await authenticate(req);
        if (!user) {
          const queryToken = String(url.searchParams.get('token') || '').trim();
          const payload = queryToken ? tokens.verify(queryToken) : null;
          if (payload && pool) {
            const row = await findUserById(payload.uid);
            user = row || null;
          }
        }
        if (!user) {
          sendJson(res, fail('登录已失效，请重新登录', 401));
          return true;
        }
        scene = `u-${Number(user.id)}`;
        targetPage = 'pages-v2/entry/entry';
      }
      if (!scene) {
        sendJson(res, fail('缺少 scene 参数（如 scene=r-shaanxi 或 mine=1）', 400));
        return true;
      }

      try {
        const result = await wechat.getUnlimitedCode({ scene, page: targetPage, width, envVersion });
        if (dbReady) {
          // 记录场景码（失败不影响返回）
          pool.execute(
            'INSERT INTO app_qr_scene (scene, target_page, note) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE target_page = VALUES(target_page)',
            [scene.slice(0, 32), targetPage.slice(0, 128), 'auto'],
          ).catch(() => {});
        }
        sendBuffer(res, result.buffer, result.contentType);
      } catch (error) {
        console.error(`[app] 生成小程序码失败：${error.message}`);
        sendJson(res, fail(`生成小程序码失败：${error.message}`, 502));
      }
      return true;
    }

    if (path === '/notify/logs' && method === 'GET') {
      if (!dbReady) {
        sendJson(res, fail('用户库未初始化', 503));
        return true;
      }
      const user = await authenticate(req);
      if (!user) {
        sendJson(res, fail('登录已失效，请重新登录', 401));
        return true;
      }
      const url = new URL(req.url || '/', 'http://localhost');
      const raw = Number(url.searchParams.get('limit') || 10);
      const limit = Math.min(20, Math.max(1, Number.isFinite(raw) ? Math.floor(raw) : 10));
      const [rows] = await pool.execute(
        `SELECT id, template_id, page, status, created_at FROM app_subscribe_log
         WHERE user_id = ? ORDER BY id DESC LIMIT ${limit}`,
        [Number(user.id)],
      );
      const kindOf = (tpl) => (tpl === config.SUBSCRIBE_TEMPLATE_QUIZ ? 'quiz'
        : tpl === config.SUBSCRIBE_TEMPLATE_EVENT ? 'event' : '');
      sendJson(res, ok({
        logs: rows.map(row => ({
          id: Number(row.id),
          kind: kindOf(row.template_id),
          templateId: row.template_id,
          page: row.page || '',
          status: row.status,
          createdAt: row.created_at || '',
        })),
      }));
      return true;
    }

    if (path === '/notify/subscribe' && method === 'POST') {
      if (!dbReady) {
        sendJson(res, fail('用户库未初始化', 503));
        return true;
      }
      const user = await authenticate(req);
      if (!user) {
        sendJson(res, fail('登录已失效，请重新登录', 401));
        return true;
      }
      let body;
      try {
        body = await readJson(req);
      } catch (error) {
        sendJson(res, fail(error.message, 400));
        return true;
      }
      const kind = String(body.kind || '').trim();
      const templateId = String(body.templateId || (kind === 'quiz'
        ? config.SUBSCRIBE_TEMPLATE_QUIZ
        : kind === 'event' ? config.SUBSCRIBE_TEMPLATE_EVENT : '')).trim();
      if (!templateId) {
        sendJson(res, fail('订阅模板未配置：请在微信公众平台申请模板后填入 SUBSCRIBE_TEMPLATE_QUIZ / SUBSCRIBE_TEMPLATE_EVENT', 400));
        return true;
      }
      const page = String(body.page || '').replace(/^\/+/, '').slice(0, 200);
      const data = body.data && typeof body.data === 'object' && !Array.isArray(body.data) ? body.data : {};
      try {
        const result = await wechat.sendSubscribe({
          openid: user.openid,
          templateId,
          page,
          data,
          miniprogramState: wechat.mock ? 'developer' : (body.state || 'developer'),
        });
        await pool.execute(
          'INSERT INTO app_subscribe_log (user_id, template_id, page, status) VALUES (?, ?, ?, ?)',
          [Number(user.id), templateId.slice(0, 128), page.slice(0, 255), result.mock ? 'mock' : 'accepted'],
        );
        sendJson(res, ok({ ok: true, mock: Boolean(result.mock), templateId }));
      } catch (error) {
        console.error(`[app] 订阅消息发送失败：${error.message}`);
        sendJson(res, fail(`发送失败：${error.message}`, 502));
      }
      return true;
    }

    sendJson(res, fail(`未知接口：${method} ${path}`, 404));
    return true;
  };
};
