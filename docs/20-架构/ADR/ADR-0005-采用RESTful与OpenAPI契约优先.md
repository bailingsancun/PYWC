---
type: decision
status: accepted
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

# ADR-0005：采用 RESTful API 与 OpenAPI 契约优先

## 状态

Accepted，2026-07-29。

## 背景

当前 V1 同时存在资源型 CRUD、动作型路径、查询伪资源、全部成功返回 200、PUT 局部更新和手写接口字段说明。多个客户端各自维护请求封装与字段兼容，精确契约无法自动比较，继续直接扩展会把历史技术债带入数据库 V2 和所有新产品。

## 决策

- V2 接口按照资源导向的 RESTful API 设计，统一 URI、HTTP 方法、状态码、缓存、并发和幂等语义。
- V2 使用 OpenAPI 3.1 作为路径、参数、Schema、响应和安全方案的唯一机器契约。
- V2 采用契约优先流程：先修改并评审 OpenAPI，再实现后端与客户端。
- V2 是唯一目标 API；版本切换方式遵守 [ADR-0006](./ADR-0006-采用V2断代重构.md)。
- 旧 V1 只做端点与 UniApp 依赖盘点，不要求补建完整 OpenAPI，也不进入新后端。
- 复杂动作必须建模为会话、任务、修订、发布或其他资源；协议例外必须通过根 ADR。
- 当前不强制 HATEOAS Level 3；一方客户端通过稳定资源、自描述响应、OpenAPI、缓存和版本语义协作。
- CI 必须验证 OpenAPI、破坏性变更、后端契约和至少一个真实消费者。

## 结果

正面：接口设计和接口文档拥有明确权威，多端可共享生成类型，历史技术债不会作为兼容要求进入新平台。

代价：API 变更必须先维护契约；UniApp 必须配合 V2 切换，不能依赖新后端继续提供 V1。

## 复评条件

只有出现已验证的实时双向通信、复杂聚合查询或外部标准协议需求，并且 REST 无法以可维护方式满足时，才评审 GraphQL、WebSocket、RPC 或其他协议；不得因个别路径命名不便整体放弃本决策。
