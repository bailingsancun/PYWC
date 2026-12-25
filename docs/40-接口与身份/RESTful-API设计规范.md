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
version: 0.3.0
last_verified: 2026-07-29
supersedes: []
---

# Cloud-Shadow RESTful API 设计规范

## 1. 目的

本规范定义 Cloud-Shadow V2 API 的资源、URI、HTTP 方法、状态码、查询、并发、缓存、业务动作资源化和协议例外。V2 采用严格资源导向的 RESTful API；精确路径和 Schema 由 [OpenAPI 接口文档规范](./OpenAPI接口文档规范.md)约束的机器契约维护。

Asset、Rendition、Profile、Media Binding 和 Manifest 的业务语义遵守[跨端媒体资源与派生规范](../30-数据与内容/跨端媒体资源与派生规范.md)。

旧 V1 只作为技术债和 UniApp 依赖盘点输入。新后端不实现 V1 兼容层，所有目标 operation 必须按本规范重新设计进入 V2。

## 2. 严格性边界

Cloud-Shadow V2 采用严格的资源导向 RESTful HTTP API：

- 强制使用资源 URI、标准 HTTP 方法、准确状态码、内容协商、缓存和并发语义。
- API 保持无状态；每个请求包含完成该请求所需的认证和上下文。
- 复杂业务必须建模为修订、发布、任务、会话或其他资源，不新增 RPC 动作路径。
- 违反本规范不能由 Controller 或 Backend 端内文档自行批准，必须通过根 ADR。
- GraphQL、RPC 或 WebSocket 只有在已确认场景无法由 REST 合理表达时另行决策。

当前一方客户端通过 OpenAPI 获取可发现契约，因此不强制 Richardson Level 3/HATEOAS。资源仍应返回稳定 `self` URL，分页和异步任务必须返回下一页、状态或结果链接。若未来开放第三方 API，再复评完整超媒体控制。

## 3. 基础约定

- 正式环境只通过 HTTPS 提供 API。
- API 基础路径使用 `/api/v{major}`，目标平台只交付 `/api/v2`。
- 请求与响应默认使用 JSON UTF-8；上传和媒体下载按内容类型单独定义。
- JSON 字段使用 camelCase；路径使用小写 kebab-case。
- 时间使用 ISO 8601/RFC 3339 并包含时区。
- 客户端不得通过自定义请求头控制服务端资源根地址、存储地址或权限结果。

## 4. 资源与 URI

### 4.1 资源命名

- 集合使用复数名词，例如 `/exhibitions`、`/assets`、`/users`。
- 单个资源使用 `/resources/{resourceId}`。
- URI 不包含 `get`、`query`、`create`、`update`、`delete` 等方法动词。
- 公开 ID、code 或 slug 必须稳定，不直接暴露页面序号和可变存储路径。
- 同一文化实体不按客户端复制 `/web/**`、`miniapp/**` 或 `/app/**` 接口。

### 4.2 关系与子资源

只有存在明确归属或生命周期关系时使用嵌套路径：

```text
GET /api/v2/exhibitions/{exhibitionId}/items
GET /api/v2/users/me/favorites
```

嵌套通常不超过两层。跨领域关系复杂时使用顶级关系资源或查询参数，避免形成反映数据库表连接的深层 URI。

### 4.3 查询而非伪资源

筛选、搜索、排序和随机选择使用查询参数：

```text
GET /api/v2/regions?name=陕西
GET /api/v2/quiz-questions?selection=random&limit=1
GET /api/v2/entities?type=puppet&regionCode=shaanxi
```

不在 V2 新增 `/by-name`、`/findByXxx`、`/random` 之类路径。

## 5. HTTP 方法语义

| 方法 | 用途 | 安全 | 幂等 | 典型成功状态 |
| --- | --- | --- | --- | --- |
| `GET` | 读取集合或资源 | 是 | 是 | 200、304 |
| `HEAD` | 获取与 GET 相同的响应头，不返回正文 | 是 | 是 | 200、304 |
| `POST` | 在集合中创建资源或提交非幂等处理 | 否 | 否 | 201、202、200 |
| `PUT` | 使用完整表示替换已知 URI 的资源 | 否 | 是 | 200、204 |
| `PATCH` | 按声明的补丁格式局部修改资源 | 否 | 由契约声明 | 200、204 |
| `DELETE` | 删除、撤销或终止指定资源 | 否 | 是 | 204、200 |

规则：

- 创建资源优先返回 `201 Created`，设置 `Location`，正文返回创建后的表示。
- 异步处理返回 `202 Accepted`，同时返回可查询的任务或操作资源 URL。
- `204 No Content` 不得包含 envelope 或其他响应正文。
- `PUT` 不得被当作“任意字段更新”；完整替换不可行时使用 `PATCH`。
- V2 局部更新默认使用 `application/merge-patch+json`；例外必须在 OpenAPI 中明确格式和示例。
- 删除后需要返回撤销信息或异步任务时可以使用 200/202，否则使用 204。
- GET 和 HEAD 不得改变业务状态；访问日志和统计不视为业务状态变更。

## 6. HTTP 状态码

| 状态 | 使用场景 |
| ---: | --- |
| 200 | 成功读取、更新，或需要返回结果的操作 |
| 201 | 同步创建新资源，并返回 `Location` |
| 202 | 已接受异步任务，处理尚未完成 |
| 204 | 成功且无需响应正文 |
| 304 | 条件请求命中缓存 |
| 400 | 语法、参数或输入校验失败 |
| 401 | 缺少、无效或过期的认证凭据 |
| 403 | 身份已确认但没有权限 |
| 404 | 资源不存在，或按安全策略不可见 |
| 405 | 路径存在但 HTTP 方法不支持 |
| 406 | 无法提供 `Accept` 请求的媒体表示 |
| 409 | 唯一约束、版本、状态转换或重复操作冲突 |
| 412 | `If-Match` 等前置条件失败 |
| 415 | 不支持请求的媒体类型 |
| 429 | 超过速率限制 |
| 500 | 未预期的服务端错误 |
| 502/503 | 外部依赖失败或服务暂不可用 |

不得始终返回 HTTP 200 再只靠业务 `code` 表达失败。重定向、缓存和无正文响应按 HTTP 原生语义处理。

## 7. 响应表示

除 204、304、媒体流和明确登记的下载接口外，V2 暂时使用统一 envelope：

```json
{
  "code": 0,
  "message": "success",
  "data": {},
  "traceId": "request-trace-id",
  "timestamp": "2026-07-29T12:00:00+08:00"
}
```

- HTTP 状态码表达协议结果，`code` 表达稳定业务错误类型。
- `message` 不得成为客户端业务分支条件。
- `data` 的 Schema 必须在 OpenAPI 中按操作明确，不使用无约束对象代替 DTO。
- `traceId` 用于关联日志，不包含敏感信息。
- 同一 major 版本不得在相似 JSON 接口中任意混用 envelope 和无 envelope。

## 8. 列表、分页、筛选与排序

- 小中型管理列表使用 `page`、`pageSize`，页码从 1 开始。
- 大规模稳定遍历使用 `cursor`、`limit`，不得与页码分页同时出现。
- 集合数据放在 `items`；页码分页可返回 `page`、`pageSize`、`total`、`pages`。
- cursor 分页返回 `nextCursor` 和 `hasMore`，不强制计算 `total`。
- 排序使用白名单字段，例如 `sort=publishedAt,desc`。
- 过滤参数使用业务名称，不暴露 SQL 列名和查询表达式。
- 搜索语义复杂时使用 `/search` 查询资源，但仍通过 GET 查询参数表达只读搜索。

## 9. 写入、并发与幂等

- 可安全重试的 POST 使用 `Idempotency-Key` 或业务唯一键。
- 编辑和发布资源提供 `revision`、`version` 或 ETag。
- 客户端更新已读取资源时优先携带 `If-Match`；冲突返回 412 或按业务状态返回 409。
- 服务端不得无提示采用最后写入覆盖已知并发修改。
- 发布、导入、生成和转码使用独立操作/任务资源记录状态、结果和错误。
- 状态转换必须校验当前状态、权限和目标状态，不能由客户端任意写字符串绕过业务规则。

## 10. 缓存

- 可缓存的公开详情、列表投影和 Manifest 返回 `ETag` 或 `Last-Modified`。
- 条件请求支持 `If-None-Match` 或 `If-Modified-Since`。
- 用户私有响应默认使用 `Cache-Control: private, no-store`，除非经过专项评审。
- 母版、受限素材和短期授权 URL 不得进入公共共享缓存。
- 写操作成功后由服务端返回新版本标识，客户端按资源失效缓存。

## 11. 动作与长任务

无法自然表示为普通 CRUD 的行为，优先转为资源：

| 旧接口/RPC 风格 | V2 资源化方向 |
| --- | --- |
| `POST /auth/login` | `POST /sessions` |
| `POST /auth/logout` | `DELETE /sessions/{sessionId}` 或当前会话资源 |
| `POST /ai/images` | `POST /image-generation-jobs` |
| `POST /ai/analyze` | `POST /analysis-jobs` |
| `PUT /questions/{id}/status` | `PATCH /quiz-questions/{id}` |
| `PUT /zones/{id}/items/order` | `PUT /zones/{id}/item-order` |

V2 不允许通过 `/actions/*`、路径动词或自定义 HTTP 方法规避资源建模。只有外部标准协议强制要求且隔离在适配边界时，才能通过根 ADR 批准例外；Backend 端内规范不能自行增加动作端点。

## 12. 认证与授权

- 公开读取允许匿名；受保护操作使用 `Authorization: Bearer <accessToken>`。
- 认证、授权和资源可见性由后端决定，不依赖客户端隐藏 UI。
- 登录会话、外部身份绑定和令牌轮换按资源或明确安全流程建模。
- 客户端身份和版本用于观测、兼容和能力协商，不能代替用户权限。
- URL、查询参数、日志和错误消息不得包含令牌、密码、验证码或受限资源密钥。

## 13. 旧接口重构规则

旧接口中的以下行为全部视为重构输入，不是兼容要求：

- 动作型或查询型路径。
- 成功响应统一返回 200。
- `PUT` 实际执行局部更新。
- 旧分页、字段别名和响应投影。
- 客户端传入资源根地址等自定义兼容请求头。

Backend 端内审计必须把每个仍被 UniApp 使用的旧 operation 映射到一个 V2 operation、明确删除或确认不再需要。禁止在 V2 内增加字段别名、双路径、兼容响应和 V1 Controller 来降低迁移工作量。

## 14. 评审清单

- URI 是否表示稳定资源而非控制器方法。
- HTTP 方法是否符合安全性和幂等语义。
- 创建、异步、无正文、冲突和缓存状态码是否准确。
- 是否可以通过筛选参数代替 `by-*`、`random` 等伪资源。
- PUT、PATCH 和状态转换语义是否明确。
- 是否声明认证、权限、幂等、并发和缓存。
- 是否有明确请求、成功和错误 Schema。
- 是否已经更新 OpenAPI、契约测试和消费者影响说明。
- 是否仍存在可以建模为任务、会话、修订或状态资源的动作路径。

## 15. 接受条件

- V2 OpenAPI 中的所有路径通过本规范评审。
- 旧接口依赖已经完成盘点和 V2 映射，没有以兼容层进入新后端。
- 创建、更新、删除、任务和状态转换具有一致 HTTP 语义。
- 多端不为同一内容维护平行接口。
- V2 不存在未获根 ADR 批准的 RPC 动作路径。
