/**
 * 实现功能：运行期配置（接口地址 + 素材地址）单源
 * 职责：
 *   1) 从构建期环境变量读取 API origin，缺省走同源（小程序里等于远端 base）
 *   2) 提供素材源三档：pack（包内）/ local（内网 dev server）/ remote（远端域名）
 *   3) 绝不把局域网 IP 写死进源码——V1 的 request.js:1 就是栽在这里
 *
 * 环境变量（构建时注入，见 .env / vite.config.js）：
 *   VITE_API_BASE_URL   后端 origin，例如 http://192.168.1.10:5173（V2 dev server，已代理 /api）
 *                       或 http://192.168.1.10:8787（直接连 shim）
 *   VITE_MATERIAL_MODE  pack | local | remote（默认 remote：素材由 server 的 /images/** 托管）
 *   VITE_MATERIAL_BASE  仅 remote/local 用，默认复用 API origin
 */

const trimTrailingSlash = (value = '') => String(value).replace(/\/+$/, '');

/** 运行时兜底读取：uni-app 编译期会把 import.meta.env.* 内联，缺失时回落空串 */
const readEnv = (key) => {
  try {
    const env = import.meta.env || {};
    return String(env[key] || '').trim();
  } catch (error) {
    return '';
  }
};

/** 后端 origin（不含 /api/v1）。未配置时兜底本机服务 8788（开发期）；真机请配置局域网 IP 或 HTTPS 域名 */
const FALLBACK_ORIGIN = 'http://127.0.0.1:8788';
export const API_ORIGIN = trimTrailingSlash(readEnv('VITE_API_BASE_URL')) || FALLBACK_ORIGIN;

/**
 * 素材源模式
 *   pack   包内相对路径（/static/... 或分包内）——仅当素材确实打进包时使用
 *   local  本地静态服务（与 API 同源，当前 server 的 /images/**）
 *   remote 远端域名
 * 默认 remote：素材由 server 托管，不进小程序包。
 */
// 默认 remote：素材由 server 的 /images/** 托管；包内 static 没有 art-v2 图片，走 pack 会 404
export const MATERIAL_MODE = (readEnv('VITE_MATERIAL_MODE') || 'remote').toLowerCase();

/** 素材服务 origin；pack 模式下为空串（走包内相对路径） */
export const MATERIAL_ORIGIN = trimTrailingSlash(readEnv('VITE_MATERIAL_BASE') || API_ORIGIN);

/**
 * 打进包内的素材前缀（体积小、任何页面都要用）。
 * 其余 /images/** 是数据库动态返回的图片（interactive/map/history…），总量 600MB+，
 * 不可能打包，必须走素材服务。
 */
const PACKED_PREFIXES = ['/images/art/v2/', '/images/web/'];

/**
 * 把 /images/xx.png 这类站内绝对路径解析成小程序可用的完整 URL
 * - pack 模式：白名单前缀映射到包内 /static/**，其余走素材服务
 * - local/remote：拼上素材 origin
 * - 已经是 http(s)/data/blob 的原样返回
 */
export const resolveMaterialUrl = (path = '') => {
  const value = String(path || '').trim();
  if (!value) return '';
  if (/^(https?:)?\/\//i.test(value) || value.startsWith('data:') || value.startsWith('blob:')) {
    return value;
  }

  const origin = MATERIAL_ORIGIN;
  const toNetwork = () => (origin ? `${origin}${value.startsWith('/') ? value : `/${value}`}` : value);

  if (MATERIAL_MODE === 'pack') {
    // 已打进包的小图
    if (PACKED_PREFIXES.some((prefix) => value.startsWith(prefix))) {
      let rel = value.replace(/^\/+/, '');
      // art/v2 已全部转码为 webp，但数据库 /assets/common 仍返回 .png 路径，
      // 不转会导致所有 art-v2 图 404（地图、背景、按钮底图）。
      if (rel.startsWith('images/art/v2/')) {
        rel = rel.replace(/\.(png|jpe?g)$/i, '.webp');
      }
      return rel.startsWith('static/') ? `/${rel}` : `/static/${rel}`;
    }
    // 动态图：走素材服务（tools/asset-server.mjs 托管 storage/assets/legacy-import/images）
    return toNetwork();
  }

  return toNetwork();
};
