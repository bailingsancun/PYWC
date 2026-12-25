---
type: decision
status: superseded
authority: canonical
scope: root
applies_to:
  - web
version: 1.1.0
last_verified: 2026-07-29
supersedes: []
---

# ADR-0003：主 Web 唯一化

## 状态

Superseded，2026-07-29。主 Web 唯一化及旧 Web 最终处置已由 ADR-0007 统一承接。

## 背景

仓库同时存在 `Cloud-Shadow-web` 和 `apps/web`。两者功能高度重叠，继续并行开发会使 UI、API、账号和数据库 V2 重复迁移。

## 决策

- `apps/web` 是唯一主 Web。
- `Cloud-Shadow-web` 状态为 Frozen，只接受迁移阻断和必要安全修复。
- 新功能、设计系统落地、账号和 V2 API 只进入主 Web。
- 旧 Web 的独有逻辑和资产先登记迁移价值，再决定归档或删除。
- 主 Web 达到对应功能验收后，旧 Web 整体归档并退出默认构建。

## 结果

正面：减少双倍实现和迁移成本，形成明确公开入口。

代价：需要审查旧 Web 是否仍有未迁移的功能、素材或交互细节。

## 复评条件

不复评“双主 Web”。未来出现新 Web 产品时必须拥有不同用户任务，不能以技术重写名义复制主门户。
