# 皮影云幕

非遗皮影主题的微信小程序 + 本地智能服务（AI 讲解 / 导览 / 出题 / 素材托管）。原名「云幕皮影 / 云上皮影」，2026-11-18 更名为「皮影云幕」。

## 交付结构

| 目录 | 说明 |
| --- | --- |
| `apps/uniapp/` | 微信小程序（uni-app 3 + Vue 3），`pages-v2` 共 11 页 |
| `server/` | 本地服务（Node，8788）：`/api/ai` AI、`/api/app` 微信、`/api/v1` 页面数据、`/images` 素材 |
| `database/release/` | 初始化 SQL：`cloud_shadow_legacy`（业务表）+ `cloud_shadow_v2`（新设计表） |
| `storage/assets/` | 运行素材（约 1GB，不进 Git；`legacy-import/` 供 `/images` 托管） |
| `_archive/services-go/` | 已归档的 Go V2 后端（不在交付范围） |

## 快速开始

```powershell
# 1. 配置（在根目录）
Copy-Item server\.env.example .env.local
notepad .env.local
#   DB_PASSWORD=你的MySQL口令
#   DB_NAME=deepseek 或 cloud_shadow_legacy
#   AI_API_KEY=sk-百炼Key

# 2. 一键演示（装依赖 → 构建 → 启动 → 自检）
demo-all.cmd
```

微信开发者工具导入 `apps/uniapp/dist/build/mp-weixin`，AppID 填 `wxed954674ad9b4ebb`（或体验版扫码），详情 → 本地设置 → 勾选「不校验合法域名」。

## 线上体验

- 小程序：**皮影云幕**（AppID `wxed954674ad9b4ebb`）
- 体验版二维码：[皮影云幕体验版（1月3日前有效）.png](皮影云幕体验版（1月3日前有效）.png)
- 服务端：`https://blsc.fjqwm.cn`（健康检查与五项自检全绿，HTTPS 证书有效至 2027-03-27）
- GitHub 仓库：<https://github.com/bailingsancun/PYWC>

## 文档

| 文档 | 内容 |
| --- | --- |
| [本地部署指南.md](本地部署指南.md) | 新电脑本地运行全流程：MySQL 导入、离线素材恢复、`.env.local`、服务端、小程序构建、订阅模板、常见问题 |
| [国赛交付说明.md](国赛交付说明.md) | 国赛交付包内容、体验版二维码、素材库恢复、校验值与已知限制 |
| [演示说明.md](演示说明.md) | 全部演示脚本、首次配置、常见问题 |
| [server/README.md](server/README.md) | 服务端接口、Qwen 配置、数据库选择、微信能力与降级 |
| [deploy/README.md](deploy/README.md) | 云服务器部署（Rocky Linux 9 + Nginx + certbot + Workbench 上传） |
| [apps/uniapp/README.md](apps/uniapp/README.md) | 小程序运行、接口、页面与微信能力 |
| [apps/uniapp/docs/微信生态接入说明.md](apps/uniapp/docs/微信生态接入说明.md) | 登录 / 分享 / 扫码 / 订阅的实现与验收 |
| [CLEANUP-清单.md](CLEANUP-清单.md) | 清理记录与删除清单 |

## 当前范围

- **已实现**：11 个页面、横版动作小游戏《身入影幕 · 决战黄河渡》（光影互动 → 身入影幕，开始游戏过场结束后自动进入；触屏半透明按键在画布内绘制）、AI 讲解员（RAG + 多 Agent + 识图 + 出题）、微信登录 / 分享 / 扫码入馆 / 订阅消息、页面数据与素材托管、演示脚本全套
- **不实现**：Go 后端（已归档）、微信云开发、支付与交易
- **历史文档**：[README-原项目说明.md](README-原项目说明.md)、`docs/`（原多端治理文档，多数已过时，见其 README）

## 配置状态与已知限制（2026-12-27）

- 线上服务 `https://blsc.fjqwm.cn`：HTTPS 证书有效（Let's Encrypt，至 2027-03-27），`/healthz`、`/api/ai/health` 通过；素材 `/images/**` 正常。
- 线上 `.env.local` 已配置数据库、百炼 AI Key（qwen-plus / qwen3-vl-plus / qwen-image-2.1-pro）、微信 AppID/AppSecret、订阅模板（活动：`thing1/thing2/time3/time4`；答题：`number2/number3`）。
- **已知限制**：小程序为个人主体且未完成微信认证，微信 `wxa/getwxacodeunlimit` 返回 `85412 personal entity not verified`，因此「专属入馆码 / 示例入馆码」暂不显示真实小程序码（页面显示占位提示）；**不影响体验版二维码、登录、订阅消息和 AI**。完成微信认证后自动恢复。
- `.env.local` 与所有密钥不随仓库/交付包分发；新环境请按 [本地部署指南.md](本地部署指南.md) 配置。

