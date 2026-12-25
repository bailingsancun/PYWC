---
type: decision
status: superseded
authority: canonical
scope: root
applies_to:
  - backend
  - admin
  - web
  - web3d
  - uniapp
  - webgame
  - app
version: 2.0.0
last_verified: 2026-07-29
supersedes: []
---

# ADR-0004：API 版本演进策略（已替代）

## 状态

Superseded，2026-07-29。由 [ADR-0006：采用 V2 断代重构](./ADR-0006-采用V2断代重构.md)替代。

## 背景

现有客户端依赖 `/api/v1`，但 V1 数据模型无法完整表达来源权利、统一实体、素材派生、跨产品身份和体验版本。直接破坏 V1 会让多个客户端同时失效，继续扩展 V1 又会把旧约束带入新模型。

## 决策

- `/api/v1` 保持迁移期兼容，仅修复既有行为和提供必要兼容投影。
- 新的领域模型和产品能力进入 `/api/v2`。
- V2 的精确契约由 OpenAPI 定义并进行契约测试。
- V2 的 RESTful 设计与 OpenAPI 契约优先方式遵守 [ADR-0005](./ADR-0005-采用RESTful与OpenAPI契约优先.md)。
- V1 可从目标模型读取兼容投影，但不允许长期双向双写。
- 平台差异通过内容投影、派生 profile 或体验 Manifest 处理，不复制 `/web`、`/mini` 等内容 API。
- V1 下线以正式消费者完成迁移和观测无未知调用为条件，不以日期强制切断。

## 结果

正面：现有客户端可以渐进迁移，新模型不受旧字段永久束缚。

代价：迁移期需要维护兼容投影、消费者清单和版本观测。

## 复评条件

V1 所有正式消费者迁移完成、兼容核对通过且观察期内无未知调用后，启动 V1 收缩决策。

## 替代说明

项目所有者确认除 UniApp 外的现有客户端都将重新开发，当前完成度不足以证明兼容层的维护价值；UniApp 采用一次性 V2 协同升级。因此本 ADR 中的 V1 兼容投影、并行读取和渐进退役策略不再指导目标实现。
