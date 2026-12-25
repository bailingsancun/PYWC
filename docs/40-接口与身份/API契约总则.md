---
type: specification
status: draft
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
version: 0.4.0
last_verified: 2026-07-29
supersedes: []
---

# Cloud-Shadow API 契约总则

## 1. 目的

本总则定义全产品共享的 API 权威关系、版本边界、认证、响应外壳、错误注册、客户端消费和弃用原则。具体设计分别遵守：

- [RESTful API 设计规范](./RESTful-API设计规范.md)：资源、URI、HTTP 方法、状态码、分页、缓存、并发和业务动作资源化。
- [OpenAPI 接口文档规范](./OpenAPI接口文档规范.md)：路径、参数、Schema、安全方案、示例、兼容检查和生成物。
- [账号与身份总则](./账号与身份总则.md)：内部用户、外部身份、会话、角色和权限。
- [跨端媒体资源与派生规范](../30-数据与内容/跨端媒体资源与派生规范.md)：Asset、Rendition、Profile、Binding、Manifest、权利过滤和文件交付。

数据库 V2 未定稿前，本文件不承诺完整 V2 资源列表和字段。

## 2. 契约权威

| 内容 | 权威来源 |
| --- | --- |
| 产品能力和优先级 | 需求基线与产品组合 |
| API 目标、版本和切换原则 | 本总则与 ADR-0005、ADR-0006 |
| RESTful 设计规则 | RESTful API 设计规范 |
| 精确路径、参数、字段、响应和安全 | Backend canonical OpenAPI |
| V2 目标行为 | V2 OpenAPI 源契约与契约测试 |
| 旧接口迁移事实 | Controller 审计、UniApp 依赖与 V2 映射清单 |
| 数据库字段和约束 | migration 与数据库模型，不直接暴露给客户端 |
| 客户端运行时行为 | 各端 request adapter、生成类型和消费测试 |

Markdown 不复制完整接口字段表；Swagger UI、静态接口页和生成客户端不成为第二份契约。

## 3. V2 断代边界

- 新后端只提供 `/api/v2`，承载统一实体、素材权利、发布、身份和产品体验能力。
- V2 采用 RESTful API 和 OpenAPI 3.1 契约优先流程。
- `/api/v1` 只存在于旧实现和审计材料，不进入新后端部署单元。
- Backend、Admin、Web 和 Web3D 直接按 V2 重构，不作为 V1 兼容消费者。
- UniApp 通过旧接口依赖清单一次性迁移到 V2，并与 V2 平台协同切换。
- 不提供 V1 兼容 Controller、兼容投影、字段别名、双路径或长期双写。
- V2 投产后的破坏性变更不得在同一 major 版本中静默发生。

## 4. 服务与产品边界

API 按业务资源和用例组织，不按客户端复制。目标资源域包括但不限于：

```text
entities
assets
sources
exhibitions
experiences
engagement
sessions
operations
admin
```

精确资源和路径由数据库 V2、端内需求与 OpenAPI 共同定稿。平台差异通过公开内容投影、语义 Rendition Profile、Media Binding、体验 Manifest、产品状态资源和必要的能力协商解决。

禁止为相同文化内容分别维护 `/web/**`、`/mini/**`、`/app/**` 真相接口。产品专属状态可以拥有独立资源，但必须引用共享用户和文化实体 ID。

## 5. 请求上下文

正式客户端提供可观测的产品身份和版本，注册值目标集合为：

```text
web | web3d | miniapp | uniapp-h5 | admin | game | app
```

请求上下文按 operation 需要包含：

- 客户端 ID 和版本。
- API major 版本。
- Trace/Request ID。
- 受保护接口的 `Authorization`。
- 并发、幂等或缓存所需的标准 HTTP 请求头。

客户端 ID 只用于观测、兼容和能力协商，不能代替权限。客户端不得通过 `X-Api-Base-Url`、`X-Backend-Origin` 或类似请求头控制服务端生成资源地址。

## 6. 认证与授权

- 受保护接口使用标准 `Authorization: Bearer <accessToken>`。
- Access Token 短期有效；Refresh Session 可轮换、撤销并按设备管理。
- 匿名读取、普通用户能力和管理能力在 OpenAPI operation 中分别声明。
- 管理端和高风险写操作由后端按 permission 检查，客户端隐藏按钮不构成权限控制。
- Cookie、CORS、CSRF 和本地凭据存储按运行时设计，但不得降低根安全规范。

## 7. 响应外壳

当前 V2 JSON 业务响应使用统一 envelope：

```json
{
  "code": 0,
  "message": "success",
  "data": {},
  "traceId": "request-trace-id",
  "timestamp": "2026-07-29T12:00:00+08:00"
}
```

- HTTP 状态码表达协议结果；`code` 表达稳定业务错误类型。
- 页面不能根据本地化 `message` 判断业务分支。
- `data` 必须在 OpenAPI 中引用具体 Schema。
- 204、304、重定向、媒体流和文件下载遵守 HTTP 原生表示，不强套 envelope。
- 改为无 envelope 需要 ADR 和 major 版本变更，不在 V2 中临时混用。

## 8. 错误注册

错误类别至少统一为：

| 类别 | 典型 HTTP |
| --- | ---: |
| Validation | 400 |
| Unauthenticated | 401 |
| Forbidden | 403 |
| Not Found | 404 |
| Method Not Allowed | 405 |
| Conflict / Precondition | 409 / 412 |
| Unsupported Media Type | 415 |
| Rate Limited | 429 |
| Internal | 500 |
| Dependency | 502 / 503 |

业务错误码由 Backend 单一注册表维护，并在 OpenAPI 中引用。错误不得泄露 SQL、堆栈、密钥、内部路径、完整令牌和未公开资源。

## 9. OpenAPI 生命周期

Backend 必须维护：

- 契约优先的 V2 OpenAPI 3.1 源文件。
- 可发布的单文件 bundle。
- 风格 lint 和破坏性变更检查。
- 核心 operation 契约测试。
- 错误码、枚举和安全方案定义。

V2 变更先修改 OpenAPI，评审通过后再修改实现。紧急安全修复必须在同一修复批次回补契约和测试。

## 10. 客户端契约

客户端共享 OpenAPI 生成的类型、枚举和纯请求定义，同时保留薄运行时适配：

- Browser 使用适合浏览器的 HTTP adapter。
- UniApp 使用 `uni.request` adapter。
- Web3D、游戏和 App 保留各自生命周期、缓存和取消策略。

页面组件不解析 envelope、不拼接资源根地址、不维护接口字段别名。UniApp 可以在迁移分支中集中改造 request adapter，但目标分支只保留 V2。

## 11. 可观测性

日志和审计至少可以关联：

- traceId/requestId。
- clientId/clientVersion。
- API major 版本和 operationId。
- 内部 userId（适用时）。
- entity、revision、asset、experience version（适用时）。
- import batch、job 或 publish operation（适用时）。

日志不得记录密码、完整令牌、验证码、敏感个人数据和受限素材 URL。

## 12. 兼容与弃用

弃用流程：

1. 在 OpenAPI 标记 `deprecated: true`。
2. 提供替代 operation 和迁移说明。
3. 记录正式消费者和实际调用。
4. 完成消费者迁移与观察期。
5. 通过发布决策或 ADR 移除。

客户端 fallback 不是 API 兼容策略。网络失败可以显示缓存或占位，但不能以另一套最终内容掩盖契约错误。

## 13. 接受条件

- RESTful 与 OpenAPI 专项规范得到接受。
- Backend 端内规范能够落实旧接口盘点、V2 源契约位置、工具与命令。
- 各端能够映射到统一认证、错误和客户端上下文。
- 没有为平台差异复制文化内容接口。
- 数据库 V2 可以引用本总则，而不被提前字段和表结构绑定。
