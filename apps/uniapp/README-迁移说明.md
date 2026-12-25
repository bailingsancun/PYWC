# 小程序端迁移与现状说明

## 当前状态（2026-11-18）

| 项 | 状态 |
| --- | --- |
| 页面 | `pages-v2` 共 11 页（首页 / 地图寻影 / 皮影展示 / 工艺流程 / 光影互动 / 知识挑战 / 光影溯源 / 地域流派 / 身入影幕 / 扫码入馆 / 我的），全部自定义导航 |
| AI 讲解员 | `components/art-v2/AiGuide.vue` 已由 `ArtPageShell` 全局挂载，接 `/api/ai/*`（Qwen `qwen-plus` + 视觉 `qwen-vl-max`） |
| 身入影幕 | `curtain` 已完整迁移：QTE 校准、角色切换、AI 影人生成三条链路均接通 |
| 微信能力 | 静默登录、分享卡片、扫码入馆、订阅消息（见 `docs/微信生态接入说明.md`） |
| 接口 | 统一走本工作区 `server/`（8788），不再依赖外部 Web 工作区 |
| 已清理 | V1 页面（`pages/`）、`_legacy-v1/`、一次性迁移脚本、未使用组件 |

## 迁移期处理（历史记录）

| 类别 | 处理 |
| --- | --- |
| 标签 | `div/span/p/img` → `view/text/view/image` |
| 单位 | `calc(N * var(--rpx))` → 原生 `Nrpx`（构建期 PostCSS 转换） |
| 路由 | `vue-router` → `adapters/router.js`（`useRouter/useRoute` 同名） |
| 网络 | `fetch` → `uni.request`；保持 `{code,data,message}` 解包语义 |
| SSE | `fetch + ReadableStream` → `uni.request enableChunked + onChunkReceived` |
| 存储 | `localStorage` → `uni.setStorageSync`（`adapters/shim.js` 垫底） |
| 动画 | `requestAnimationFrame` → shim 的 setTimeout 实现 |

## 已知限制

1. `100dvh` 在小程序无效，代码已用 `100vh` 兜底。
2. 字体 `STKaiti/KaiTi` 在 Android 缺失，会回落系统衬线。
3. `backdrop-filter`（毛玻璃）在部分 Android 不生效，已有 `rgba` 兜底。
4. 内网 HTTP 只在开发者工具「不校验合法域名」下可用；正式环境需 HTTPS 备案域名。
5. 素材文件名含大写扩展名与空格（如 `shanxipy (1).PNG`），Linux 部署需注意大小写。

## 运行

```powershell
npm run dev:mp-weixin     # 产物 dist/dev/mp-weixin
npm run build:mp-weixin   # 产物 dist/build/mp-weixin
```

或使用根目录 `demo-dev.cmd` / `demo-build.cmd`。
