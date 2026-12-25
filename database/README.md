# 数据库（原 Cloud-Shadow V2）

> **2026-11-18 现状**：当前小程序服务（`server/`）读取的是 **legacy 结构**库（`deepseek` 或 `cloud_shadow_legacy`）里的业务表（`shadow_*`、`app_common_image`、`daily_appreciation`、`quiz_questions`、`interactive_characters` 等），**不读 `cloud_shadow_v2`**。
> 本目录的 V2 migrations / reports 是原 Go 后端线的设计产物，保留作历史参考；`release/cloud_shadow_v2_full.sql` 仍是本地初始化（建两个库）与验收的输入。

本目录是 Cloud-Shadow 数据库 V2 的物理结构、冻结数据导入和验收入口。目标版本固定为 MySQL 8.0.12。

## 数据库边界

- `cloudshadow`：现有 V1 运行库，本阶段不修改。
- `cloud_shadow_legacy`：V1 SQL 的完整归档，包含 26 张表和 1166 条原记录，不供新应用读写。
- `cloud_shadow_v2`：新的业务库，只接收通过 V2 导入规则登记的数据。

旧开发账号、密码哈希、3 条 mock AI 记录和废弃体验配置只存在于归档/暂存层，不进入 V2 有效身份或业务记录。

## 目录

| 路径 | 职责 |
| --- | --- |
| `migrations/` | 按编号执行的不可变结构和引用数据 SQL |
| `generated/` | PowerShell 从冻结输入生成的数据 SQL，不手工编辑 |
| `release/cloud_shadow_v2_full.sql` | 空环境完整初始化文件 |
| `validation/` | MySQL 8.0.12 验收查询与报告查询 |
| `reports/` | 构建、去重、映射、异常和实际导入报告 |

`数据库脚本/cloudshadow.sql` 与 `素材/结构化素材库` 是冻结输入，构建过程不会覆盖它们。

当前追加 migration：

- `004_add_email_verification_challenge.sql` 为邮箱身份链路增加只保存令牌摘要的一次性验证挑战。
- `005_publish_initial_cultural_catalog.sql` 公开首批 24 件 Web 图鉴记录，并开放其中 23 个已绑定素材的交付位置；文化浏览不要求登录。
- `006_expand_public_cultural_catalog.sql` 将其余已入库图片投影为公开图鉴档案，沿用原始 Asset、来源与署名，不再由审核或登录状态阻断浏览。
- `007_limit_public_catalog_to_structured_assets.sql` 排除旧系统界面、地图等未进入结构化素材总账的图片，保证图鉴只展示经过结构化登记的真实素材。
- `008_comment_email_verification_challenge.sql` 为邮箱验证挑战表补充物理模型要求的中文职责注释。
- `009_localize_public_puppet_catalog.sql` 为 182 条公开图鉴档案写入简体中文规范名称与摘要，并在 `entity_name` 中保留来源原题。
- `010_project_cultural_story_pages.sql` 建立地域、工艺和历史页面所需的首批 Knowledge 投影。
- `011_canonical_assets_and_complete_regions.sql` 将运行时素材切换到项目级 canonical storage，补齐 14 个地域流派，并重建地域、工艺与历史媒体绑定。
- `012_align_eight_step_craft_sequence.sql` 将工艺流程校准为选皮至缀结的 8 个步骤，使 8 张现有示意图与数据库步骤逐一对应。
- `017_complete_history_visual_sequence.sql` 为历史恢复章节补充一张明确标注为当代旁证的独立影像，使 8 个时间节点均有不同视觉素材。
- `018_normalize_identity_timestamps_to_utc.sql` 通过 UUIDv7 创建时间识别并校正既有身份审计记录的 `+08:00` 偏移；运行时数据库连接同时固定使用 UTC。

中文编辑源位于 `database/catalog/puppets.zh-Hans.json`，状态为 `machine_draft`。发布构建会运行以下命令，校验目录与已登记 migration 完全一致：

```powershell
pwsh -NoProfile -File scripts/database/build-puppet-catalog.ps1 -Check
```

`009` 一经执行即保持不可变。后续人工审核或修订应追加新的递增 migration，不得覆盖 `009`；原始素材标题、文件名、来源、许可和署名始终不会被覆盖。

既有 migration 不修改，新环境按编号顺序执行。

## 构建

使用 PowerShell 7：

```powershell
pwsh -NoProfile -File scripts/database/build-v2-release.ps1
```

构建器会：

1. 校验旧 SQL 为 26 张表、1166 条 INSERT。
2. 校验结构化素材数量、路径和所有实体文件 SHA-256。
3. 扫描旧 `server_resources`，按 SHA-256 合并重复文件。
4. 生成 staging、来源、权利、素材、实体、关系和旧 ID 映射 SQL。
5. 校验每张 V2 表和每个字段均有唯一且非空的中文注释。
6. 组合 migration、旧库原始 SQL 和生成数据，产出完整发布文件。

连续构建必须得到相同字节和 SHA-256。当前发布文件 SHA-256：

```text
171f53e161ee19dc829b269acf52521d765eaa7214cc7914711c6ffe05211e8b
```

## 验收

密码只通过进程环境传入，不写进脚本或报告：

```powershell
$env:CLOUD_SHADOW_DB_PASSWORD = '<本机密码>'
pwsh -NoProfile -File scripts/database/validate-v2.ps1
```

完整脚本只用于空环境；目标库已存在时会立即失败，避免覆盖数据。重新验证现有 V2：

```powershell
pwsh -NoProfile -File scripts/database/validate-v2.ps1 -SkipImport
```

`-ResetTargetSchemas` 只允许在明确需要重建开发库时使用，它只删除 `cloud_shadow_v2` 和 `cloud_shadow_legacy`，不会操作 `cloudshadow`。

## 文件存储

数据库不保存 BLOB、绝对路径或环境 URL。V2 运行时只读取一个项目级素材根：

- `CLOUD_SHADOW_ASSET_STORAGE_ROOT`：默认指向仓库的 `storage/assets`，包含 `library/` 与 `legacy-import/` 两个稳定前缀。

旧 `material-library` 与 `legacy-backend-resources` location 仅以 `archived` 状态保留迁移溯源，不再被 Assets API 读取。`storage_object` 以 SHA-256 表达文件身份，`storage_location` 表达可变化的物理位置。后续迁入独立文件服务或对象存储时只新增/切换位置，不修改 Asset ID 和业务外键。

## 当前结果

- 692 个 active canonical 文件位置与 692 个 archived 来源位置共同指向 646 个去重文件对象。
- 地域页投影包含 14 个流派；工艺页包含 8 个准确步骤与 8 张逐步素材；历史页包含 8 个节点、8 条来源记录与 8 张不同视觉素材，时代意象和当代旁证均在图注中与事件证据明确区分。
- 185 条结构化 Asset 全部进入 V2，保持 `internal`。
- 旧 `media_assets` 中 404 条解析到文件；6 条缺少实体文件，保留为导入警告。
- 24 个藏品、10 个剧目、3 个人物、9 个机构、3 个项目、3 个活动已作为内部草稿导入。
- 81 个受限知识片段仅进入 `source_excerpt`，不生成公开正文。

详细结果见 `database/reports/`。
