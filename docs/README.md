# 皮影云幕 文档索引

> **2026-11-18 现状**：本目录原是 Cloud-Shadow 多端项目的治理文档（产品 / 架构 / ADR / 数据 / 接口 / 设计 / 工程 / 运维 / 迁移），其中多数以「Go V2 后端 + 多端重构」为交付目标。项目收敛为微信小程序后，这些目标已不执行。
>
> **当前有效文档**：
> - [README.md](../README.md)（交付结构与快速开始）
> - [演示说明.md](../演示说明.md)（演示脚本全套）
> - [server/README.md](../server/README.md)（服务端接口与配置）
> - [apps/uniapp/README.md](../apps/uniapp/README.md)（小程序运行）
> - [apps/uniapp/docs/微信生态接入说明.md](../apps/uniapp/docs/微信生态接入说明.md)（微信四能力）
> - [CLEANUP-清单.md](../CLEANUP-清单.md)（清理记录）

## 保留参考

| 文档 | 仍适用的内容 |
| --- | --- |
| [10-产品/项目章程.md](./10-产品/项目章程.md) | 产品愿景、非遗内容治理原则 |
| [10-产品/需求基线.md](./10-产品/需求基线.md) | AI 能力治理要求（AI-001~006：AI 输出标识、mock 不伪装、密钥不入客户端） |
| [50-设计系统/Cloud-Shadow-Material-3设计系统.md](./50-设计系统/Cloud-Shadow-Material-3设计系统.md) | 视觉 Token 与组件状态约定 |
| [30-数据与内容/](./30-数据与内容/) | 数据库 V2 设计历史与素材权利规则 |

## 已过时（仅作历史）

- `20-架构/`（目标架构、ADR-0001~0009）：面向 Go 模块化单体与多端重构
- `40-接口与身份/`：`/api/v2` 与 OpenAPI 契约
- `60-工程与质量/`、`70-运行与运维/`：原 Web/Go 工程的门槛与部署
- `80-迁移路线/`：原 V2 迁移排期

## 现行约定（替代上述目标）

1. 小程序只依赖本工作区 `server/`（8788），不接 `/api/v2`；
2. 业务数据读 legacy 结构库（`deepseek` / `cloud_shadow_legacy`），`cloud_shadow_v2` 不含业务表；
3. 微信能力未配置 AppID 时走 mock，并在响应中显式 `mock:true`；
4. 清理与删除以 [CLEANUP-清单.md](../CLEANUP-清单.md) 为准。
