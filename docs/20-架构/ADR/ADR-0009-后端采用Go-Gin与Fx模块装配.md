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
version: 1.0.0
last_verified: 2026-07-31
supersedes:
  - ./ADR-0001-采用模块化单体.md
---

# ADR-0009：后端采用 Go、Gin 与 Fx 模块装配

## 状态

Accepted，2026-07-31。

## 背景

Cloud-Shadow 已确定通过 V2 断代重构统一后端，不保留 V1 运行时兼容层。旧 Java/Spring Boot 实现仍用于提取业务规则、迁移证据和测试意图，但目标后端必须使用 Go 重写。

目标后端同时承载身份、文化内容、素材权利、编辑发布、用户创作、社区、渲染任务和多端 API。仅按全局 Controller、Service、Mapper 分层会重新形成超级模块；为每个业务对象拆微服务又会给个人开发引入不必要的网络、部署和一致性成本。

Gin 只提供 HTTP 路由、中间件和请求上下文，不提供业务模块、依赖装配或应用生命周期。目标架构需要明确 Web 模块的装配方式，同时保持业务代码不依赖容器。

## 决策

### 1. 总体技术基线

- 目标后端使用 Go 1.26 系列和模块化单体架构。
- HTTP 运行时使用 Gin 1.12 系列。
- Web 模块装配和进程生命周期使用 Uber Fx。
- API 继续遵守 RESTful 设计，以 OpenAPI 3.1 为唯一机器契约。
- 使用 oapi-codegen 2.8 系列从 OpenAPI 生成 Gin strict server 接口和类型，并配合请求与安全校验中间件。
- 数据访问使用 `database/sql`、MySQL Driver 和 SQLC；禁止 ORM 自动修改 V2 schema。
- 数据库结构继续通过不可变 SQL migration 演进，MySQL 8.0.12 是当前验证基线。
- 日志优先使用 `log/slog`，可观测性使用 OpenTelemetry。
- Remotion 保持隔离的 Node Worker；Go 后端管理权限、任务、不可变输入和产物登记。

### 2. 模块化单体

后端首先按业务能力划分 Identity、Knowledge、Assets、Editorial、Experience、Engagement、Creation、Community、Rendering 和 Audit 等模块。模块内部保留轻量职责分层：

```text
HTTP/OpenAPI Adapter -> Application Service -> Domain/Rules -> Repository/External Adapter
```

模块不是数据库表、Controller 或单个页面的同义词。旧 admin、catalog、craft、history、media 等 V1 包仅作为需求和迁移输入，不与目标模块机械对应。

### 3. Fx 的职责边界

Fx 只负责：

- 构造配置、日志、数据库、存储和 HTTP Server。
- 按类型装配模块构造函数和显式依赖。
- 注册各模块的 OpenAPI/Gin HTTP adapter。
- 管理 HTTP Server、Worker 和其他进程级组件的启动与关闭。
- 在测试和启动阶段验证依赖图。

Fx 不负责：

- 业务流程、权限判断、数据库事务或状态转换。
- 运行时按名称查找 Service。
- 在模块间传递 Gin Context、Fx 容器或未约束的 `map[string]any`。
- 替代应用服务、领域事件或后台任务状态机。

Fx 仅允许出现在 `module.go`、bootstrap 和生命周期入口。Application、Domain、Repository contract 和业务测试不得依赖 Fx。禁止构建 Service Locator；谨慎使用命名注入和分组注入，并通过 `fx.ValidateApp` 与完整启动测试校验依赖图。

### 4. 模块间协作

- 模块间通过公开应用服务、小型查询/命令接口或提交后的内部事件协作。
- 同一进程内禁止通过 HTTP 调用另一个业务模块。
- 禁止跨模块直接调用 Repository、SQLC Query 或修改对方拥有的表。
- 一个功能涉及多个模块时，由拥有最终业务结果的 Application Service 负责同步用例编排。
- 没有自然所有者的跨模块用例可以建立具名 workflow/usecase 包，但不得形成万能 CommonService。
- 查询投影可以显式跨表读取；业务写入仍必须经过表所属模块规则。
- 模块依赖必须形成有向无环图；循环依赖通过提升用例编排、内部事件或重新划分边界解决。

### 5. API 与模块注册

OpenAPI 契约可以按业务模块拆分源文件，发布时 bundle 为统一 V2 文档。每个模块实现自己生成的 strict server 接口，并将路由注册到统一 `/api/v2` Gin Router。模块间协作调用 Go 接口，不调用 HTTP Handler。

### 6. Agent 边界

Agent 不是首批 Web 模块装配的前置条件。本 ADR 不引入 Eino 运行时或 Agent 数据模型。未来角色创作、视频模板创作或内容辅助确实需要 Agent 时，通过单独 ADR 和原型决定 Eino 的具体使用方式；Agent 作为独立业务模块接入 Fx，但其内部模型编排不由 Gin/Fx 接管。

## 结果

正面：

- 业务代码按领域聚合，模块入口、依赖和生命周期可统一验证。
- Gin、OpenAPI、Fx 和 SQLC 各自承担单一职责，不形成新的全能框架。
- Go 后端仍保持单进程、单数据库和本地事务，适合个人长期维护。
- 未来 Agent、Worker 或新产品能力可以作为独立模块加入，不要求改写已有领域模块。

代价与风险：

- Go 重写不复用旧 Spring Controller、Bean、MyBatis Mapper 和注解配置。
- Fx 使用反射装配，依赖错误在构建/启动验证阶段暴露而非普通编译阶段，必须有依赖图和启动测试。
- oapi-codegen 对 OpenAPI 3.1 的支持需要固定版本并在 CI 验证实际使用的规范子集。
- 模块边界仍需通过包规则、测试和代码评审维护，Fx 不会自动阻止业务越界。

## 未选择方案

- 继续 Java/Spring Boot：不符合已确认的 Go 硬性要求。
- 直接复制 Spring MVC 目录与 IService/ServiceImpl 模式：不符合 Go 的显式依赖、小接口和组合习惯。
- 只用 Gin 并在 `main.go` 手工堆叠全部依赖：初期简单，但随着模块增多会形成难以验证的装配入口。
- 自研依赖注入容器：重复实现类型解析、依赖图和生命周期，不能降低业务技术债。
- Hertz + Eino 全家桶：当前 Web 生态、OpenAPI 生成支持和 LLM 代码覆盖不如 Gin 组合。
- 微服务：当前没有独立扩缩容、故障隔离和团队所有权证据，运维成本高于收益。

## 复评条件

- Fx 的反射装配持续造成不可接受的启动故障或调试成本。
- 某模块具有明确的独立扩缩容、发布、故障隔离或团队所有权要求。
- oapi-codegen 无法覆盖已接受的 OpenAPI 3.1 契约且不存在可控适配方案。
- Agent 原型证明需要独立进程、运行时或部署边界；该复评不得反向污染 Gin Web 模块装配。

