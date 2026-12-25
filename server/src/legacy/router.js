/**
 * 实现功能：v1 只读数据路由（原 shim 的 HTTP 层迁入本服务，挂在 /api/v1）
 * 职责：为小程序页面提供与原 shim 完全一致的 GET 契约：
 *         /api/v1/assets/common
 *         /api/v1/daily-appreciations/random?region=
 *         /api/v1/quiz/questions/random?limit=
 *         /api/v1/craft-process/steps
 *         /api/v1/history/timeline
 *         /api/v1/regions/by-name?name=
 *         /api/v1/interactive-materials/random?limit=
 *       始终返回 200 + {code,data,message}（业务失败用 code 表达，前端 unwrapResponse 依赖这一点），
 *       与原 shim 语义一致；仅 GET，内部只走只读 SELECT。
 * 说明：迁移后小程序不再需要单独的 8787 服务，一个 8788 端口同时提供数据 + AI + 微信能力。
 * 接口/函数清单：
 *   - createLegacyRouter({ pool })：返回 (req, res, rest, method) => Promise<boolean>
 */
import { ok, fail } from '../envelope.js';
import {
  assetsCommon,
  dailyRandom,
  quizRandom,
  craftSteps,
  historyTimeline,
  regionByName,
  interactiveRandom,
  normalizeLimit,
  DEFAULT_QUIZ_LIMIT,
  DEFAULT_PUPPET_LIMIT,
} from './endpoints.js';

const ROUTES = [
  { path: '/assets/common', handler: (pool) => assetsCommon(pool) },
  { path: '/daily-appreciations/random', handler: (pool, params) => dailyRandom(pool, params.get('region')) },
  {
    path: '/quiz/questions/random',
    handler: (pool, params) => quizRandom(pool, normalizeLimit(params.get('limit'), DEFAULT_QUIZ_LIMIT)),
  },
  { path: '/craft-process/steps', handler: (pool) => craftSteps(pool) },
  { path: '/history/timeline', handler: (pool) => historyTimeline(pool) },
  { path: '/regions/by-name', handler: (pool, params) => regionByName(pool, params.get('name')) },
  {
    path: '/interactive-materials/random',
    handler: (pool, params) => interactiveRandom(pool, normalizeLimit(params.get('limit'), DEFAULT_PUPPET_LIMIT)),
  },
];

const sendJson = (res, payload) => {
  if (res.writableEnded || res.destroyed) return;
  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(payload));
};

export const createLegacyRouter = ({ pool }) => async (req, res, rest, method) => {
  const path = rest || '/';
  let url;
  try {
    url = new URL(req.url || '/', 'http://localhost');
  } catch {
    sendJson(res, fail('非法的请求地址', 400));
    return true;
  }
  const params = url.searchParams;

  if (method !== 'GET') {
    sendJson(res, fail('数据接口只支持 GET', 405));
    return true;
  }

  const route = ROUTES.find((item) => item.path === path);
  if (!route) {
    sendJson(res, fail(`未知数据端点：${path}`, 404));
    return true;
  }

  try {
    const data = await route.handler(pool, params);
    sendJson(res, ok(data));
  } catch (error) {
    // 业务失败也走 HTTP 200，靠 code 让前端进错误分支；内部细节只留日志不回显
    console.error(`[v1] ${path} 失败：${error?.message || error}`);
    sendJson(res, fail('服务异常，请稍后再试', 500));
  }
  return true;
};
