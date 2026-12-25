---
type: guide
status: draft
authority: canonical
scope: local
applies_to:
  - web
version: 0.2.1
last_verified: 2026-07-29
supersedes: []
parent_docs:
  - ../../../docs/README.md
conforms_to:
  - ../../../docs/10-产品/产品组合与端职责.md
  - ../../../docs/10-产品/用户创作与创作社区产品需求.md
  - ../../../docs/50-设计系统/Cloud-Shadow-Material-3设计系统.md
  - ../../../docs/60-工程与质量/全局工程与质量规范.md
deviations: []
---

# Cloud-Shadow 主 Web 端内文档

> **归档（2026-11-18）**：该工程不在「皮影云幕」参赛交付范围，仅作历史参考。当前交付为 `apps/uniapp` + `server/`，见根 `README.md`。

## 1. 产品职责

主 Web 是完整文化内容门户、统一账号中心、在线角色与故事创作中心和完整创作社区。它也是 Web3D、UniApp 和 WebGame 的稳定 2D 详情与资产管理出口，同时承担平台首页的品牌叙事和多端入口介绍。

## 2. 当前事实

- 当前目标工程使用 Vue 3.5、Vue Router 4、Vite 7、GSAP 和 ECharts。
- `src/features` 有 home、catalog、daily、quiz、history、craft、regions、materials、archive、ai、auth、profile 等 13 个功能目录。
- 当前有 39 个 Vue 文件和 19 个 JavaScript 文件。
- 路由已覆盖内容、AI、认证和个人中心，但没有用户角色、模板、故事项目、渲染任务或社区。
- API 文件包含大量 fallback、字段兼容和本地演示数据，不能进入 V2 目标实现。
- 全局 CSS 已形成一套档案暗色视觉，但精确 Token、MD3 状态和响应式规则未与根设计系统统一。
- 当前没有正式测试脚本、组件测试或 E2E 入口。

## 3. 目标状态

主 Web 为 `Rebuild Target`：

- 当前页面、交互和视觉资产只作为需求与设计参考。
- 目标框架通过专项 ADR 确认；React 是 Remotion Player/Composition 与创作器生态的优先候选，但在原型前不把选择写成已接受事实。
- 新实现只消费 `/api/v2` OpenAPI 客户端，不保留 V1 adapter 和静默 fallback。
- 内容、创作和社区共享账号与设计语义，但按路由、加载和权限边界分包。

## 4. 文档索引

| 文档 | 用途 |
| --- | --- |
| [产品体验与信息架构](./产品体验与信息架构.md) | 定义导航、页面、旅程、数据读写和跨产品出口 |
| [内容与用户产出清单](./内容与用户产出清单.md) | 定义 Web 可展示文化内容、用户创作产出和数据库 V2 输入 |
| [创作器与社区规范](./创作器与社区规范.md) | 定义角色、骨骼原型、模板、故事、Remotion 和社区实现边界 |

## 5. 当前重构处置

| 内容 | 决定 | 说明 |
| --- | --- | --- |
| 内容分类、历史、地域、工艺和检索需求 | reuse-requirements | 用 V2 实体和投影重写 |
| 当前路由别名与深链意图 | reference | 新路由保留稳定公共 slug，旧临时路径不必全部兼容 |
| 当前暗色档案视觉和图片资产 | reference/reuse-candidate | 按 Cloud-Shadow MD3 Token 重新验收 |
| Vue 页面和大型全局 CSS | rewrite/delete-candidate | 新端验收和视觉对照完成后 |
| `api/*Archive.js` fallback 和字段兼容 | delete-candidate | V2 契约与真实状态完成后 |
| Auth/Profile 行为 | reference/rewrite | 改为统一 Session、Creator Profile 和私人资产中心 |
| AI 工坊 | reference/re-scope | AI 为创作辅助，不是独立文化事实来源 |
| 已删除旧 Web | removed | 不迁移、不兼容，仅由 Git 历史提供恢复 |

## 6. 删除规则

本阶段不删除当前 Web 页面、图片、样式或 API 文件。删除必须满足：

1. 新信息架构和路由清单已接受。
2. V2 页面和创作核心流程通过 production build、E2E、无障碍和视觉验收。
3. 旧页面的唯一内容、文案、素材和深链已经迁移或登记放弃。
4. fallback 引用报告为零，真实空态与错误态已实现。
5. 旧部署具备归档与回滚入口。

## 7. 当前差距

- 主 Web 框架、MD3 实现层和编辑器技术尚待 ADR 与原型。
- CharacterSpec、TemplateSpec 和 RenderSpec 尚未形成可执行 Schema。
- Remotion Player/Worker 预览导出一致性尚未验证。
- 社区、治理、通知和权利使用界面尚未设计。
- 用户角色现有图片尚未完成静态/可拆分/可游戏化适配审计。
