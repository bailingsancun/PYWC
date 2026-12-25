---
type: guide
status: draft
authority: canonical
scope: local
applies_to:
  - admin
version: 0.1.0
last_verified: 2026-07-29
supersedes: []
parent_docs:
  - ../../../docs/README.md
conforms_to:
  - ../../../docs/10-产品/产品组合与端职责.md
  - ../../../docs/30-数据与内容/内容编辑与发布总则.md
  - ../../../docs/50-设计系统/Cloud-Shadow-Material-3设计系统.md
  - ../../../docs/60-工程与质量/全局工程与质量规范.md
deviations: []
---

# Cloud-Shadow Admin 端内文档

> **归档（2026-11-18）**：该工程不在「皮影云幕」参赛交付范围，仅作历史参考。当前交付为 `apps/uniapp` + `server/`，见根 `README.md`。

## 1. 产品职责

Admin 是内部内容生产、素材权利、策展、用户创作模板治理、社区审核和发布工作台。它不是数据库通用管理器，也不是若依兼容前端。

## 2. 当前事实

- Vue 3.5、Vue Router 4、Pinia、Vite 7 和 Element Plus。
- `src/` 当前约 19 个文件，结构包含 auth、dashboard、通用 CrudPageHost、media、gallery-curation 和 operation-logs。
- 通用配置覆盖题库、每日一赏、互动素材、历史、工艺、影系、地域、地域档案和内容条目。
- 当前认证只判断 `user.role === 'admin'`，尚未使用 permission。
- 通用 CRUD 直接围绕 endpoint 和字段配置，不能表达修订、审核、权利、发布完整性和社区治理状态机。
- 当前样式是通用浅色管理面板，尚未完整映射 Cloud-Shadow MD3。
- 没有正式测试脚本和端到端审核发布流程。

## 3. 目标状态

Admin 是 `Rebuild Target`：

- 复用现有模块清单、字段认知、媒体选择、展馆策展和日志需求。
- 重写信息架构、权限、领域工作流、V2 OpenAPI 数据层和 MD3 实现。
- 不兼容若依的响应、菜单、权限、数据库和代码生成协议。
- UI 框架通过 Admin MD3 组件验证和 ADR 确认；Element Plus 只作为当前实现与组件需求证据。

## 4. 文档索引

| 文档 | 用途 |
| --- | --- |
| [信息架构与工作流](./信息架构与工作流.md) | 定义管理模块、审核发布、社区治理、权限和数据读写 |
| [UI与工程实现规范](./UI与工程实现规范.md) | 定义 MD3、组件框架边界、OpenAPI、测试和旧代码处置 |

## 5. 当前重构处置

| 内容 | 决定 | 说明 |
| --- | --- | --- |
| 当前模块与字段配置 | reference | 作为需求清单，不生成 V2 表和万能表单 |
| MediaPicker/MediaRelationEditor | reuse-concept/rewrite | 适配 Asset、Rendition、Binding 和权利状态 |
| GalleryCurationPage | reuse-concept/rewrite | 改为 Experience Version 和 Manifest 工作流 |
| OperationLogsPage | reuse-concept/rewrite | 扩展业务关联、筛选和治理审计 |
| CrudPageHost | delete-candidate | 领域工作台完成后移除 |
| role 字符串守卫 | delete-candidate | permission 路由和后端授权完成后移除 |
| Element Plus 样式 | reference/delete-candidate | MD3 实现层验收后决定 |
| V1 request adapter | delete-candidate | V2 generated client 切换后移除 |

## 6. 删除规则

当前 Admin 不立即删除。旧页面只有在对应 V2 工作流、权限、审计、测试和数据迁移通过后才能归档或删除。任何旧字段在删除前必须确认不是当前数据库或素材导入的唯一编辑入口。

## 7. 当前差距

- Admin MD3 组件框架尚待 Data Table、Tree、Form、Upload、Dialog 和无障碍原型。
- 内容修订、审核、发布、下线和回退尚未实现完整闭环。
- 来源、许可、Rendition、社区举报、模板安全和 RenderJob 治理尚缺页面。
- permission、重新认证、敏感操作确认和审计关联尚未建立。

