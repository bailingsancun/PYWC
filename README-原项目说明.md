# 皮影云幕（原「云上皮影 / 云幕皮影」）

## 历史说明

本项目最早是 **Cloud-Shadow** 多端演示：Vue/React 主 Web + Go V2 后端（Gin + Fx）+ 3D 展馆（React Three Fiber）+ UniApp 小程序。

2026-11-18 起收敛为**微信小程序参赛交付**，项目更名为「皮影云幕」：

- Go 后端与多端目标停止投入，`services/` 已移至 `_archive/services-go/`
- 小程序端承接全部页面与微信能力，本地服务由 `server/`（Node）统一提供
- 原 V1 页面、一次性迁移脚本与未使用组件已清理，记录见 [CLEANUP-清单.md](CLEANUP-清单.md)

## 当前有效文档

| 文档 | 内容 |
| --- | --- |
| [README.md](README.md) | 交付结构、快速开始 |
| [演示说明.md](演示说明.md) | 演示脚本全套与排障 |
| [server/README.md](server/README.md) | 服务端接口、Qwen、数据库、微信能力 |
| [apps/uniapp/README.md](apps/uniapp/README.md) | 小程序运行与页面 |
| [apps/uniapp/docs/微信生态接入说明.md](apps/uniapp/docs/微信生态接入说明.md) | 微信四能力实现 |

## 原多端结构（仅存档，不再维护）

```text
apps/web        React 主 Web（归档）
apps/admin      Vue 管理后台（归档）
apps/web-3d     React Three Fiber 3D 展馆（归档，体积最大）
apps/app        App 预留（空壳）
apps/web-game   WebGame 预留（空壳）
services/       Go V2 后端（已移至 _archive/services-go/）
docs/           原多端治理文档与 ADR（多数已过时，见 docs/README.md）
```

原技术栈与约定（Go 1.26 / Gin / Fx / MySQL 8.0.12 / OpenAPI 3.1 / Nginx / mkcert）保留在 `_archive/` 与 `docs/` 中作历史参考，不再进入当前运行链路。
