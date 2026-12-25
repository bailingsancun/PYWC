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

# Cloud-Shadow OpenAPI 接口文档规范

## 1. 目的

本规范定义 Cloud-Shadow 如何使用 OpenAPI 维护、评审、验证和交付接口文档。OpenAPI 是路径、方法、参数、请求体、响应、Schema、安全方案和弃用状态的唯一机器可读权威。

Markdown 负责解释架构原则和流程，不复制完整接口字段表。Swagger UI、静态 HTML、客户端类型和 SDK 都是 OpenAPI 的生成物，不是第二份契约。

## 2. 版本与权威策略

- V2 使用 OpenAPI `3.1.0` 和 JSON Schema 2020-12 语义。
- V2 采用契约优先：先评审 OpenAPI 变更，再实现后端和客户端。
- 旧 V1 不补建完整 OpenAPI；只盘点 operation、UniApp 依赖和 V2 映射。
- 同一 API major 版本只有一份 canonical 源契约。
- 发布时必须生成单文件 bundle，开发时允许使用 `$ref` 拆分维护。

建议由 Backend 端内规范落实以下位置：

```text
services/backend/openapi/
├── v2/openapi.yaml
├── v2/paths/
├── v2/components/
└── dist/openapi-v2.bundle.yaml
```

具体构建命令和工具版本属于 Backend 端内规范，但不得改变上述权威关系。

## 3. 根文档必填信息

`openapi.yaml` 至少包含：

- `openapi: 3.1.0`。
- `info.title`、`info.version`、`info.description` 和维护联系入口。
- 相对或环境无关的 `servers`；不得写入个人开发机地址和密钥。
- 按业务域组织的 `tags`。
- 完整 `paths`、`components.schemas`、`components.responses` 和 `components.securitySchemes`。
- 顶层安全默认值，以及匿名接口的显式覆盖。
- JSON Schema dialect 声明或与 OpenAPI 3.1 一致的默认语义。

## 4. Operation 规范

每个 operation 必须包含：

- 全局唯一且稳定的 `operationId`，使用 lowerCamelCase，例如 `listExhibitions`、`createAsset`。
- 业务域 `tags`。
- 简短 `summary` 和描述约束、副作用的 `description`。
- 路径、查询、请求头和 Cookie 参数的来源、类型、必填性与约束。
- 请求体的媒体类型和 Schema。
- 所有可能的成功响应和主要错误响应。
- 认证与 permission 要求。
- 至少一个不含敏感信息的有效示例；复杂错误补充错误示例。
- 弃用接口的 `deprecated: true`、替代 operation 和迁移说明。

不得只写 200 响应，也不得以无约束 `object` 或 `Map<String, Object>` 代替正式业务 Schema。

## 5. Schema 规范

媒体相关 Schema 必须落实[跨端媒体资源与派生规范](../30-数据与内容/跨端媒体资源与派生规范.md)，不得退化为平台 URL 字段或无约束 Map。

- 请求 DTO、响应 DTO、列表项和详情表示按实际差异拆分，不直接暴露数据库实体。
- 公共 Schema 使用稳定 PascalCase 名称，例如 `ExhibitionSummary`、`CreateAssetRequest`。
- 每个字段声明 `type`，必要时声明 `format`、`enum`、`pattern`、长度和数值范围。
- 必填字段进入 `required`；可空与可省略必须区分。
- OpenAPI 3.1 可空值使用 JSON Schema 类型联合，不使用 3.0 的 `nullable`。
- 时间使用 `type: string`、`format: date-time`，示例带时区。
- 二进制上传使用 `type: string`、`format: binary`，不把 base64 文件塞入普通 JSON。
- 对未知字段的处理必须显式选择；写入 DTO 默认拒绝未声明字段。
- 枚举值使用稳定机器值，中文展示名称不作为协议枚举。
- 资源 URL、ID、revision 和状态必须在跨操作 Schema 中保持一致。

## 6. 响应和错误

- 成功状态遵守 [RESTful API 设计规范](./RESTful-API设计规范.md)。
- JSON 成功响应引用统一 envelope 外壳和具体 `data` Schema。
- 204、304、文件流和重定向不套 JSON envelope。
- 错误响应复用统一 `ApiError` Schema，并列出稳定业务错误码示例。
- 401、403、404、409、412、429 和 5xx 按接口实际风险声明，不机械复制无意义响应。
- 响应头中需要的 `Location`、`ETag`、`Retry-After`、追踪标识必须进入契约。

## 7. 参数、分页和查询

- 可复用参数进入 `components.parameters`，但名称相同而语义不同的参数不得强行共用。
- 页码分页和 cursor 分页使用不同响应 Schema。
- 参数默认值、最大值、排序白名单和组合限制必须可读。
- 复杂筛选优先使用明确查询参数；确需表达式语言时必须单独安全评审。
- `style`、`explode` 和数组序列化方式必须明确，客户端不得猜测。

## 8. 安全定义

- Bearer Token 使用 `type: http`、`scheme: bearer` 的统一安全方案。
- OAuth、微信身份交换或其他流程在确定后使用对应标准方案或明确交换接口。
- 匿名 operation 使用 `security: []` 显式声明。
- 管理接口描述 permission，不只写“需要 admin”。
- 示例、服务器地址和扩展字段不得包含真实令牌、验证码、Cookie、签名 URL 或个人数据。

## 9. 示例与说明

- 示例必须符合 Schema，并能通过自动校验。
- 示例使用稳定、虚构且符合皮影业务语义的数据。
- 请求与响应示例至少覆盖正常路径；关键冲突、校验和异步任务补充错误示例。
- 字段描述解释业务含义、单位、状态和约束，不重复字段英文名。
- 不在 OpenAPI 中编写长篇教程；使用外部文档链接指向根规范或端内运行手册。

## 10. 变更流程

V2 接口变更按以下顺序：

```text
需求或缺陷
-> 修改 OpenAPI 源契约
-> lint 与 bundle
-> breaking change 检查
-> 评审 REST、身份、数据和消费者影响
-> 后端实现与契约测试
-> 客户端类型/SDK 生成
-> 至少一个真实消费者验证
-> 发布
```

紧急安全修复可以先阻断风险，但必须在同一修复批次补齐契约和回归测试。

## 11. 兼容性判断

以下通常属于破坏性变更：

- 删除或重命名路径、方法、参数、字段和响应。
- 新增必填请求字段，或收紧已接受的格式和范围。
- 改变字段类型、含义、单位、可空性或 ID 语义。
- 改变成功状态码、认证要求或分页模型。
- 将响应字段改为必定缺失，或删除已声明枚举值。
- 响应枚举新增客户端未知值但客户端未按开放枚举设计。

以下通常可以兼容：

- 新增可选请求字段。
- 新增独立路径或 operation。
- 在已声明可扩展的响应对象中新增可选字段。
- 补充描述、示例和未改变语义的约束说明。

所有兼容性结论仍需通过消费者测试确认，不能只依赖文本判断。

## 12. CI 验证门槛

每次涉及 API 的变更至少执行：

1. OpenAPI 语法和引用解析。
2. 风格 lint。
3. 单文件 bundle 生成。
4. 与目标基线的 breaking change 检查。
5. 后端核心 operation 契约测试。
6. 生成客户端类型无未提交漂移。
7. 至少一个相关客户端构建或消费测试。

Public 发布还必须验证认证方案、错误响应、敏感示例和实际部署契约可访问性。

## 13. 生成物

允许从 canonical OpenAPI 生成：

- Swagger UI 或其他只读接口浏览页。
- 静态 HTML/PDF 参考文档。
- TypeScript 类型和客户端调用代码。
- Java 测试 stub、mock server 和契约测试输入。

生成物必须可重建并带源契约版本。禁止直接修改生成物后不回写 OpenAPI。

客户端可以包装生成代码处理运行时差异，但不得手工维护第二套字段类型。

## 14. 旧接口盘点策略

旧 V1 只建立迁移清单，不升级为目标契约：

1. 枚举 Controller operation、实际状态码和主要请求响应字段。
2. 标记 UniApp 正在使用、其他旧端使用、未发现消费者或可以删除。
3. 为 UniApp 使用的 operation 指定 V2 `operationId` 和迁移验收流程。
4. 为有价值的业务规则、校验和错误语义指定 V2 承接位置。
5. 将其余动作路径、字段别名、兼容请求头和页面化接口标记为删除。

旧接口清单是一次性审计证据，不是 OpenAPI 权威，也不要求与 V2 并行运行。

## 15. 接受条件

- UniApp 使用的旧 operation 已全部进入旧接口到 V2 的映射清单。
- V2 源契约可以 lint、bundle 和执行 breaking change 检查。
- OpenAPI 与实现、契约测试和生成客户端没有漂移。
- 接口文档页面完全由 OpenAPI 生成，不再维护手写字段清单。
- 每个破坏性变更都有 major 版本或迁移兼容方案。
