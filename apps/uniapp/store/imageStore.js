/**
 * 实现功能：全局图片资源表（对应小程序 store/imageStore.js）
 * 职责：应用启动时拉一次 /assets/common，把 imageKey → URL 存入 globalImages；
 *       artAssets 的每个 getter 都先查这张表，查不到才回落到 art-v2 本地路径（HANDOFF §3.4）。
 * 接口/函数清单：
 *   - globalImages / imageStoreState：响应式状态
 *   - normalizeImageUrl(url)：相对路径走素材源（pack 包内 / local·remote 补 origin），绝对/data/blob 原样
 *   - getImageByKey(key, fallback)：查表 + 回落
 *   - initImageStore(force)：应用级初始化（8 个页面共同依赖，见 §7.2）
 */
import { reactive } from 'vue';
import request from '@/api/index.js';
import { resolveMaterialUrl } from '@/adapters/config.js';

export const globalImages = reactive({});

export const imageStoreState = reactive({
  loading: false,
  loaded: false,
  error: null,
});

let pendingRequest = null;

export const normalizeImageUrl = (url = '') => resolveMaterialUrl(url);

const applyCommonAssets = (data) => {
  if (Array.isArray(data)) {
    data.forEach((item) => {
      if (!item?.imageKey) return;
      globalImages[item.imageKey] = normalizeImageUrl(item.fullUrl || item.relativePath);
    });
    return;
  }
  if (data && typeof data === 'object') {
    Object.keys(data).forEach((key) => {
      globalImages[key] = normalizeImageUrl(data[key]);
    });
  }
};

export const getImageByKey = (key, fallback = '') => normalizeImageUrl(globalImages[key] || fallback);

export const initImageStore = async (force = false) => {
  if (imageStoreState.loaded && !force) return globalImages;
  if (pendingRequest && !force) return pendingRequest;

  imageStoreState.loading = true;
  imageStoreState.error = null;

  pendingRequest = request({ url: '/assets/common' })
    .then((data) => {
      applyCommonAssets(data);
      imageStoreState.loaded = true;
      return globalImages;
    })
    .catch((err) => {
      imageStoreState.error = err;
      return globalImages;
    })
    .finally(() => {
      imageStoreState.loading = false;
      pendingRequest = null;
    });

  return pendingRequest;
};
