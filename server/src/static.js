/**
 * 实现功能：小程序素材静态服务（/images/**、/videos/**、/data/**）
 * 职责：把工作区 storage/assets 下的素材直接对外提供，替代原 Web 工程 Vite dev 的 /images 中间件，
 *       让小程序只需 8788 一个 origin（数据 + AI + 微信 + 素材）。
 * 安全：
 *   - 只允许 GET/HEAD；
 *   - URL 解码后拒绝 NUL 字节；
 *   - path.resolve 后必须仍在素材根内（防 ../ 路径穿越）；
 *   - 未知扩展名回落 application/octet-stream，不猜文本类型。
 * 接口/函数清单：
 *   - createStaticRouter({ roots })：返回 (req, res, pathname, method) => Promise<boolean>
 */
import fs from 'node:fs';
import path from 'node:path';

const MIME = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.txt': 'text/plain; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
};

const sendJson = (res, status, message) => {
  if (res.writableEnded || res.destroyed) return;
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify({ code: status, message, data: null }));
};

export const createStaticRouter = ({ roots = [] } = {}) => {
  const safeRoots = roots.filter(Boolean).map((root) => path.resolve(root));

  return async (req, res, pathname, method) => {
    if (method !== 'GET' && method !== 'HEAD') {
      sendJson(res, 405, '素材接口只支持 GET');
      return true;
    }
    let decoded;
    try {
      decoded = decodeURIComponent(pathname);
    } catch {
      sendJson(res, 400, '素材路径非法');
      return true;
    }
    if (decoded.includes('\0')) {
      sendJson(res, 400, '素材路径非法');
      return true;
    }
    // 去掉前缀斜杠后再 resolve，任何 .. 都会落在 root 之外而被 startsWith 拦住
    const relative = decoded.replace(/^\/+/, '');

    for (const root of safeRoots) {
      const target = path.resolve(root, relative);
      if (target !== root && !target.startsWith(`${root}${path.sep}`)) continue;
      let stat;
      try {
        stat = await fs.promises.stat(target);
      } catch {
        continue;
      }
      if (!stat.isFile()) continue;

      const ext = path.extname(target).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME[ext] || 'application/octet-stream',
        'Content-Length': stat.size,
        'Cache-Control': 'public, max-age=3600',
        'X-Content-Type-Options': 'nosniff',
      });
      if (method === 'HEAD') {
        res.end();
        return true;
      }
      // 流错误必须监听：文件在 stat 之后被删/无权限/客户端中断时，未监听的 error 会打挂进程
      const stream = fs.createReadStream(target);
      stream.on('error', (error) => {
        console.error(`[static] 读取失败 ${relative}：${error.message}`);
        if (!res.headersSent) sendJson(res, 500, '素材读取失败');
        else res.destroy();
      });
      stream.pipe(res);
      return true;
    }

    sendJson(res, 404, '素材不存在');
    return true;
  };
};
