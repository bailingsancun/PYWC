---
type: guide
status: draft
authority: canonical
scope: local
applies_to:
  - backend
version: 0.2.0
last_verified: 2026-07-31
supersedes: []
parent_docs:
  - ../../../docs/README.md
conforms_to:
  - ../../../docs/10-产品/需求基线.md
  - ../../../docs/20-架构/目标架构.md
  - ../../../docs/20-架构/ADR/ADR-0009-后端采用Go-Gin与Fx模块装配.md
  - ../../../docs/40-接口与身份/RESTful-API设计规范.md
  - ../../../docs/40-接口与身份/OpenAPI接口文档规范.md
  - ../../../docs/60-工程与质量/全局工程与质量规范.md
deviations: []
---

# Cloud-Shadow Backend 端内文档

> **归档（2026-11-18）**：Go V2 后端已停止投入，整体移至 `_archive/`。当前交付为 `apps/uniapp` + `server/`（Node），见根 `README.md`。

## 1. 端职责

Backend 是所有产品共享的唯一业务服务。目标实现采用 Go 1.26、Gin、Uber Fx 模块装配、MySQL 8、RESTful `/api/v2` 和 OpenAPI 3.1 契约优先，负责文化内容、用户身份、素材权利、用户创作、社区、渲染任务和审计。

Backend 不为 Web、UniApp、Web3D、WebGame 或 App 复制平行领域服务，也不保留 V1 运行时兼容层。

## 2. 当前事实

2026-07-31 已将下列旧实现冻结到 `services/backend-legacy`：

- Java 21、Spring Boot 3.5.7、MyBatis 3.0.3、MySQL。
- `modules/` 下有 admin、ai、auth、catalog、craft、gallery、health、history、interaction、media、quiz、region、school、user 共 14 个模块。
- 17 个 Controller 仍以 `/api/v1` 暴露页面型与动作型接口。
- 认证由自有 TokenService、Interceptor 和 CurrentUserHolder 实现，尚未形成根规范要求的统一 Session、External Identity 与 permission 模型。
- 默认配置包含开发数据库口令、开发 JWT secret 和默认开启的 AI mock，只能作为当前 local 事实，不能进入 Public。
- 测试集中在单个 `CloudShadowApplicationTests` 文件，已有多项 MockMvc 行为测试，但缺少模块化测试、数据库 migration、OpenAPI 和安全边界测试。
- gallery 模块、媒体 URL 生成、异常响应和 traceId 已提供可参考实现，但仍受 V1 数据结构约束。

## 3. 目标状态

Backend 被标记为 `Rebuild Target`：

- 复用经过验证的业务规则、测试意图、媒体处理经验和 gallery 空间契约。
- 使用 Go、Gin、Fx、oapi-codegen 和 SQLC 重写 V2 模块、数据库访问、认证授权、API 和任务边界。
- 旧 V1 Controller、页面型 Entity/VO 和 AdminMapper 不作为新代码模板。
- 数据库 V2 第一批物理结构已经落地；角色、模板、社区和 Agent 相关模型继续通过后续原型与 migration 增加。

## 4. 文档索引

| 文档 | 用途 |
| --- | --- |
| [目标模块与依赖规范](./目标模块与依赖规范.md) | 定义模块、分层、依赖、安全、任务和测试边界 |
| [数据与接口需求](./数据与接口需求.md) | 定义各模块读写、资源族、存储、迁移和旧代码处置 |

## 5. 当前重构处置

| 内容 | 决定 | 条件 |
| --- | --- | --- |
| Java 21、Spring Boot、Maven 工程 | frozen-reference | 已移至 `services/backend-legacy`，仅提取业务规则和测试证据 |
| Go 1.26、Gin、Fx、oapi-codegen、SQLC | target | 依据 ADR-0009 建立目标后端，不建立 Java 兼容层 |
| MyBatis 查询经验与 SQL 语义 | reference/rewrite | 目标 Repository/SQLC Query 只能写入所属模块 V2 表或读取明确投影 |
| V1 Controller 与路径 | archive/delete-candidate | V2 消费端切换且行为证据迁移后 |
| 旧 Entity、VO、页面表 Mapper | reference/delete-candidate | 数据映射和 V2 投影完成后 |
| AuthInterceptor 与 JWT 实现 | reference/rewrite | Session、撤销、permission 和外部身份链路完成后 |
| GalleryContract 与 gallery 业务规则 | reuse-candidate | 与目标 Experience Manifest 对照验证 |
| MediaUrlBuilder 与资源配置思想 | reuse-candidate | 改为 Asset/Rendition/Delivery Policy 后验证 |
| 单文件测试中的行为用例 | reuse/reorganize | 拆分为模块、契约和集成测试 |
| `server_resources` | retain/audit | 完成 Asset 导入、checksum 和引用报告前禁止删除 |

## 6. 删除规则

本阶段不删除现有 Backend 代码、SQL 或资源。删除必须同时满足：

1. V2 对应能力和 OpenAPI 已实现。
2. UniApp 已完成旧接口到 V2 的映射和迁移验证。
3. 旧行为测试已经迁移或明确废弃理由。
4. 旧数据完成单向导入和核对。
5. 资源有引用报告、checksum 和恢复路径。
6. V2 部署切换与回滚演练通过。

## 7. 当前差距

- 根文档仍为 draft，端内规范同样保持 draft。
- 数据库 V2 migration 和本机验收已经建立；V2 OpenAPI 源文件与 Go 工程骨架尚未建立。
- 用户角色、模板、故事和社区没有当前数据实现。
- Remotion Worker 尚未建立运行与隔离原型。
- 微信外部身份、Refresh Session、permission 和社区治理权限尚未实现。
