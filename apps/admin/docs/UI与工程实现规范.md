---
type: specification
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
  - ../../../docs/50-设计系统/Cloud-Shadow-Material-3设计系统.md
  - ../../../docs/40-接口与身份/OpenAPI接口文档规范.md
  - ../../../docs/60-工程与质量/全局工程与质量规范.md
deviations: []
---

# Admin UI 与工程实现规范

## 1. UI 技术决策边界

- Admin 自主设计信息架构和领域工作流，不兼容若依前后端协议。
- 不引入若依 `AjaxResult`、`TableDataInfo`、`sys_*` 模型、动态菜单契约或代码生成器。
- 不从零实现 Button、Input、Dialog、Tooltip、Menu、Focus Trap 等基础组件。
- 组件框架必须通过 Vue 3/React、TypeScript、MD3、Data Table、Tree、Form、Upload、Dialog、无障碍和维护状态验证后由 ADR 确认。
- 当前 Element Plus 可以提供组件需求与交互参考，不自动成为目标框架。

## 2. Cloud-Shadow MD3 映射

- 使用 `paper-light` 为主要工具主题，危险与权利状态使用独立语义色。
- Admin 保持较高信息密度，不使用营销 Hero、装饰卡片墙和大号 Display 字体。
- 页面结构优先筛选、表格、比较、差异、编辑和批量操作。
- 表面、边界、焦点、状态和 Motion 全部来自机器 Token。
- 文化内容预览可显示品牌视觉，但编辑工具不模仿公共端页面排版。

## 3. 页面框架

```text
应用导航
├── 稳定一级模块
├── 当前任务与待办
└── 用户/环境状态

页面
├── 标题与关键状态
├── 筛选/命令工具栏
├── 主列表或工作区
├── 详情/差异/检查结果
└── 稳定操作区
```

- 桌面优先，但 1024px 下核心审核和紧急处置仍可使用。
- Drawer 只用于辅助详情或短编辑，不承载所有大型表单。
- 长表单分逻辑章节，保存、提交审核和发布是不同命令。
- 批量选择不因分页或刷新静默丢失，跨页选择必须明确范围。

## 4. 领域组件

建议形成项目拥有的组件：

```text
CsResourceTable
CsFilterBar
CsEditorLayout
CsStatusIndicator
CsRevisionDiff
CsCompletenessPanel
CsRightsPanel
CsMediaPicker
CsSourceEditor
CsPublishPanel
CsModerationCase
CsImportReport
CsRenderJobMonitor
CsExperienceManifestEditor
```

领域组件包装实现层，页面不直接散落组件框架主题覆盖和 API 字段兼容。

## 5. 表格与表单

- 服务端分页、排序和筛选通过 OpenAPI 参数，不把全量数据下载后处理。
- 列定义使用领域名称，不直接显示数据库字段名。
- 行操作按 permission、状态和版本控制，不只判断 UI 条件。
- 表单标签持久显示，错误关联字段并保留输入。
- 未保存、版本冲突、引用变化和离开页面有明确提示。
- 文件上传显示验证、进度、取消、失败重试、checksum 和权利待补状态。

## 6. 数据与状态

- API 类型和客户端从 canonical OpenAPI 生成。
- 服务端状态使用查询缓存，表单草稿使用局部状态。
- 不在 Pinia 保存大型文件、全量表格、秘密或可重建查询结果。
- 401、403、409、422、429 和任务失败分别处理。
- 乐观更新仅用于可安全回滚的低风险互动，不用于发布、治理和权限变更。

## 7. 安全

- Token 存储和 Session 刷新遵守统一身份规范。
- 高风险操作必要时重新认证并显示影响范围。
- 私人用户创作默认不可见；治理访问需要 permission、理由和审计。
- 富文本、Markdown、文件名、来源 URL 和社区内容按输出上下文防注入。
- 前端不接收数据库凭据、对象存储长期密钥或 Worker 管理密钥。

## 8. 测试

| 层级 | 重点 |
| --- | --- |
| Unit | 列表参数、权限判断、状态映射和表单转换 |
| Component | 表格、表单、差异、权利、上传和完整性状态 |
| Contract | generated client 与 OpenAPI 漂移 |
| E2E | 内容发布、模板审核、社区举报和失败恢复 |
| Visual/A11y | 密集表格、Dialog、焦点、缩放和关键视口 |

## 9. 旧实现退出条件

- 目标组件框架 ADR 已接受并完成 MD3 映射。
- 旧 CrudPageHost 覆盖的每项业务具有领域工作流替代。
- V2 generated client 覆盖全部正式页面。
- role 字符串、V1 endpoint 和 Element Plus 全局样式无有效引用。
- 新 Admin 通过 production build、E2E、权限和无障碍验收后，旧实现才进入归档/删除。

