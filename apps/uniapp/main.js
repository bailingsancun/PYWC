/**
 * 实现功能：应用入口文件
 * 职责：创建 Vue 3 SSR 应用实例并挂载到 DOM，支持 UniApp 多端渲染
 * 说明：平台垫片必须在应用创建之前执行（rAF / localStorage / window 等），
 *       放在这里比放 App.vue 更可靠——App.vue 的副作用 import 会被摇树掉。
 */
import '@/adapters/shim.js';
import { createSSRApp } from 'vue';
import App from './App.vue';

export function createApp() {
  const app = createSSRApp(App);
  return {
    app
  };
}
