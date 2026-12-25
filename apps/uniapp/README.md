# 皮影云幕 微信小程序端

非遗皮影项目「皮影云幕」的微信小程序端，uni-app 3 + Vue 3 + Vite 5。

## 运行

```powershell
npm install
npm run dev:mp-weixin     # 开发，产物 dist/dev/mp-weixin
npm run build:mp-weixin   # 发布，产物 dist/build/mp-weixin
```

微信开发者工具导入对应的 `dist` 目录，AppID 选「无 AppID / 游客模式」，详情 → 本地设置 → 勾选「不校验合法域名」。

也可以直接使用根目录的一键脚本：`demo-dev.cmd`、`demo-build.cmd`、`demo-all.cmd`。

## 接口

统一由本工作区 `server/` 提供（默认 `http://127.0.0.1:8788`），不再依赖外部 Web 工作区：

| 前缀 | 能力 |
| --- | --- |
| `/api/v1/*` | 页面数据（每日一赏 / 题库 / 工序 / 历史 / 流派 / 互动素材） |
| `/api/ai/*` | AI 讲解员（RAG / 多 Agent / 识图 / 出题 / 照片转影人） |
| `/api/app/*` | 微信登录 / 小程序码 / 订阅消息 |
| `/images/**` | 素材静态托管（`storage/assets/legacy-import`） |

在 `apps/uniapp/.env.local` 配置地址（编译期内联）：

```dotenv
VITE_API_BASE_URL=http://127.0.0.1:8788
VITE_MATERIAL_MODE=remote
VITE_MATERIAL_BASE=http://127.0.0.1:8788
```

> 环境变量优先于 `.env.local`：若启动 watch 时设过 `VITE_API_BASE_URL`，记得清掉或改成同一地址。

## 页面

`pages-v2` 共 11 页：首页、地图寻影、皮影展示、工艺流程、光影互动、知识挑战、光影溯源、地域流派、身入影幕、扫码入馆、我的。

## 微信能力

- 登录：`store/auth.js` 静默登录 → `api/app.js`；token 由 `utils/token.js` 存取，请求自动带 `Authorization`
- 分享：皮影展示 / 知识挑战结果 / 影人作品；顶栏分享按钮在微信端用原生 `open-type="share"`
- 扫码：`pages-v2/entry/entry` 解析 `scene`（`r-<拼音>` / `e-<活动>` / `u-<用户>`）
- 订阅：答题结果与活动码落地页；未配置模板时显示「待配置模板」而非隐藏

## 说明

本工程由 V2 Web 端（`D:\PiYingGameWeb`）回迁而来；V1 旧页面与一次性迁移脚本已清理，清理记录见根目录 `CLEANUP-清单.md`。
