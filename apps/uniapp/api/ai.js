/**
 * 实现功能：AI 讲解员客户端（小程序版，替代 V2 Web 的 fetch + ReadableStream）
 * 职责：保持 V2 `src/api/ai.js` 的公开接口（getHealth / streamGuide / streamAgent / generateQuiz）
 *       与回调形状（onSources/onDelta/onDone/onError/onAbort/onSafety 等），
 *       内部改用 uni.request：
 *         - 开启 enableChunked 时逐块解析 SSE（基础库 2.20.1+），保留打字机效果
 *         - 基础库不支持分块时，退化为「等响应结束再一次性解析」，功能不丢、只是没有逐字动画
 * 平台差异：fetch/AbortController/ReadableStream → uni.request + RequestTask.abort()
 */
import { unwrapResponse } from './index.js';
import { API_ORIGIN } from '@/adapters/config.js';

const AI_PREFIX = '/api/ai';
const AI_BASE = API_ORIGIN ? `${API_ORIGIN}${AI_PREFIX}` : AI_PREFIX;
const DEFAULT_TIMEOUT = 90000;

/** UTF-8 ArrayBuffer → 字符串（小程序没有稳定的 TextDecoder） */
const decodeChunk = (buffer) => {
  try {
    if (typeof TextDecoder !== 'undefined') return new TextDecoder('utf-8').decode(new Uint8Array(buffer));
  } catch (error) {
    // 继续走手写解码
  }
  const bytes = new Uint8Array(buffer);
  let out = '';
  let i = 0;
  while (i < bytes.length) {
    const byte = bytes[i++];
    if (byte < 0x80) {
      out += String.fromCharCode(byte);
    } else if (byte >= 0xc0 && byte < 0xe0 && i < bytes.length) {
      out += String.fromCharCode(((byte & 0x1f) << 6) | (bytes[i++] & 0x3f));
    } else if (byte >= 0xe0 && byte < 0xf0 && i + 1 < bytes.length) {
      out += String.fromCharCode(((byte & 0x0f) << 12) | ((bytes[i++] & 0x3f) << 6) | (bytes[i++] & 0x3f));
    } else if (byte >= 0xf0 && i + 2 < bytes.length) {
      const code = ((byte & 0x07) << 18) | ((bytes[i++] & 0x3f) << 12) | ((bytes[i++] & 0x3f) << 6) | (bytes[i++] & 0x3f);
      out += String.fromCodePoint(code);
    }
  }
  return out;
};

/**
 * 逐行解析 SSE，dispatch(event, data)。
 * state.event 必须跨行/跨 chunk 保持：服务端格式是 event: X + data: Y 成对出现，
 * 而分块回调是逐行喂入的——每次调用都重置 event 会让所有事件名丢失（delta 被整段丢弃）。
 */
const parseSseText = (text = '', dispatch, state = { event: '' }) => {
  const lines = String(text).split('\n');
  for (const rawLine of lines) {
    const line = rawLine.replace(/\r$/, '');
    if (line.startsWith('event:')) {
      state.event = line.slice(6).trim();
      continue;
    }
    if (!line.startsWith('data:')) continue;
    const raw = line.slice(5).trim();
    if (!raw) continue;
    let data;
    try {
      data = JSON.parse(raw);
    } catch (error) {
      continue;
    }
    dispatch(state.event, data);
    state.event = '';
  }
};

const httpError = (status) => new Error(
  status === 429 ? 'AI 请求过于频繁，请稍后再试' : `AI 服务 HTTP ${status}`,
);

/**
 * 统一 SSE 请求：优先分块，失败退化为整体解析
 * @returns {{abort: Function}}
 */
const sseRequest = (path, payload, dispatch, handlers = {}) => {
  const { onError = () => {}, onAbort = () => {} } = handlers;
  let aborted = false;
  let buffer = '';
  let finished = false;
  // 跨 chunk 的 SSE 事件名状态（逐行解析必须复用同一个 state）
  const sseState = { event: '' };

  const task = uni.request({
    url: `${AI_BASE}${path}`,
    method: 'POST',
    timeout: DEFAULT_TIMEOUT,
    data: payload || {},
    header: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
    enableChunked: true,
    success: (response) => {
      if (aborted) return;
      if (response.statusCode < 200 || response.statusCode >= 300) {
        onError(httpError(response.statusCode).message);
        return;
      }
      // 未走分块回调时，data 是完整文本
      if (!buffer && typeof response.data === 'string') {
        parseSseText(response.data, (event, data) => {
          if (event === 'done') finished = true;
          dispatch(event, data);
        }, sseState);
      }
      if (!finished) {
        // 服务端没发 done：补一次，避免页面一直转圈
        dispatch('done', {});
      }
    },
    fail: (error) => {
      if (aborted) {
        onAbort();
        return;
      }
      onError(error?.errMsg || '网络错误');
    },
  });

  // 分块解析（基础库 2.20.1+ 才有 onChunkReceived）
  if (task && typeof task.onChunkReceived === 'function') {
    task.onChunkReceived((chunk) => {
      if (aborted || !chunk?.data) return;
      buffer += decodeChunk(chunk.data);
      let index;
      while ((index = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, index).replace(/\r$/, '');
        buffer = buffer.slice(index + 1);
        parseSseText(`${line}\n`, (event, data) => {
          if (event === 'done') finished = true;
          dispatch(event, data);
        }, sseState);
      }
    });
  }

  return {
    abort: () => {
      aborted = true;
      try {
        task.abort();
      } catch (error) {
        // 忽略
      }
    },
  };
};

export const getHealth = () => new Promise((resolve, reject) => {
  uni.request({
    url: `${AI_BASE}/health`,
    method: 'GET',
    timeout: 10000,
    header: { Accept: 'application/json' },
    success: (response) => {
      if (response.statusCode < 200 || response.statusCode >= 300) {
        reject(new Error(`HTTP ${response.statusCode}`));
        return;
      }
      try {
        resolve(unwrapResponse(response.data));
      } catch (error) {
        reject(error);
      }
    },
    fail: (error) => reject(new Error(error?.errMsg || '网络错误')),
  });
});

/**
 * RAG 问答/讲解（流式）
 * @param {{mode:'ask'|'narrate', question?:string, region?:string, page?:string}} payload
 */
export const streamGuide = (payload = {}, handlers = {}) => {
  const {
    onSources = () => {}, onDelta = () => {}, onDone = () => {},
    onError = () => {}, onAbort = () => {}, onSafety = () => {},
  } = handlers;
  const mode = payload.mode === 'narrate' ? 'narrate' : 'ask';
  return sseRequest(
    `/${mode}`,
    { question: payload.question, region: payload.region, page: payload.page },
    (event, data) => {
      if (event === 'sources') onSources(data);
      else if (event === 'safety') onSafety(data);
      else if (event === 'delta') onDelta(data.text || '');
      else if (event === 'done') onDone(data);
      else if (event === 'error') onError(data.message || 'AI 服务错误');
    },
    { onError, onAbort },
  );
};

/** Agent 工具调用工作流（流式） */
export const streamAgent = (payload = {}, handlers = {}) => {
  const {
    onStep = () => {}, onToolCall = () => {}, onToolResult = () => {},
    onSources = () => {}, onNavigate = () => {}, onDelta = () => {},
    onDone = () => {}, onError = () => {}, onAbort = () => {}, onSafety = () => {},
  } = handlers;
  return sseRequest(
    '/agent',
    {
      question: payload.question,
      region: payload.region,
      page: payload.page,
      mode: payload.mode,
    },
    (event, data) => {
      if (event === 'step') onStep(data);
      else if (event === 'tool_call') onToolCall(data);
      else if (event === 'tool_result') onToolResult(data);
      else if (event === 'sources') onSources(data);
      else if (event === 'navigate') onNavigate(data);
      else if (event === 'safety') onSafety(data);
      else if (event === 'delta') onDelta(data.text || '');
      else if (event === 'done') onDone(data);
      else if (event === 'error') onError(data.message || 'AI 服务错误');
    },
    { onError, onAbort },
  );
};

/**
 * AI 动态出题：返回 {mode:'ai'|'curated', questions:[...], fallback?}
 * 服务端已做安全复核与严格 JSON 校验，失败会回落 curated 种子题。
 */
export const generateQuiz = (payload = {}) => new Promise((resolve, reject) => {
  uni.request({
    url: `${AI_BASE}/quiz`,
    method: 'POST',
    timeout: 35000,
    data: { count: payload.count, region: payload.region, focus: payload.focus },
    header: { 'Content-Type': 'application/json', Accept: 'application/json' },
    success: (response) => {
      if (response.statusCode < 200 || response.statusCode >= 300) {
        reject(httpError(response.statusCode));
        return;
      }
      try {
        resolve(unwrapResponse(response.data));
      } catch (error) {
        reject(error);
      }
    },
    fail: (error) => reject(new Error(error?.errMsg || '网络错误')),
  });
});

/** 多模态识图（DataURL 图片 → SSE 讲解） */
export const streamVision = (payload = {}, handlers = {}) => {
  const {
    onSources = () => {}, onSafety = () => {}, onDelta = () => {},
    onDone = () => {}, onError = () => {}, onAbort = () => {},
  } = handlers;
  return sseRequest(
    '/vision',
    {
      image: payload.image,
      question: payload.question,
      region: payload.region,
      page: payload.page,
    },
    (event, data) => {
      if (event === 'sources') onSources(data);
      else if (event === 'safety') onSafety(data);
      else if (event === 'delta') onDelta(data.text || '');
      else if (event === 'done') onDone(data);
      else if (event === 'error') onError(data.message || 'AI 服务错误');
    },
    { onError, onAbort },
  );
};

export default { getHealth, streamGuide, streamAgent, generateQuiz, streamVision };
