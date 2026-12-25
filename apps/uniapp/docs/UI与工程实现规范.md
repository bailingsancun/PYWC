---
type: specification
status: draft
authority: canonical
scope: local
applies_to:
  - uniapp
version: 0.1.1
last_verified: 2026-07-29
supersedes: []
parent_docs:
  - ../../../docs/README.md
conforms_to:
  - ../../../docs/50-设计系统/Cloud-Shadow-Material-3设计系统.md
  - ../../../docs/50-设计系统/跨端UI与UX总则.md
  - ../../../docs/60-工程与质量/全局工程与质量规范.md
deviations: []
---

# UniApp UI 与工程实现规范

## 1. 设计方向

UniApp 使用 Cloud-Shadow Material 3 语义和现有生成式皮影视觉资产，形成移动端 `paper-light` 与适量 `stage-dark` 体验：

- 真实内容和角色图片优先，装饰不压过阅读和操作。
- 朱砂、玉青、影金和宣纸色映射根 Token，不在页面散落十六进制值。
- 保留现有 art-v2 组件和图片的文化表达，但统一状态、字体、间距和无障碍。
- 小程序界面密度、触控和页面导航按移动任务设计，不缩放桌面 Web。

## 2. Token 映射

- 根机器 Token 输出 UniApp SCSS/主题对象。
- `uni.scss` 只作为入口，不复制另一套品牌数值。
- 业务页面使用 system/component token，平台特殊颜色有清楚用途。
- 状态不能只靠颜色，发布、权利、离线和错误同时提供文字/图标。
- 暗场只用于影像、互动和少量沉浸段落，不让全部页面成为深色科技风。

## 3. 组件

优先形成稳定本地组件：

```text
CsTopBar
CsContentCard
CsArchiveRow
CsMedia
CsStatus
CsEmptyState
CsErrorState
CsFilterSheet
CsShareLandingItem
CsAssetSummary
CsShareEntry
```

第三方 uni-ui 只作为实现层。业务页面不直接复制第三方样式覆盖和平台分支。

## 4. 触控与布局

- 触控目标优先 48x48px，处理安全区域和系统导航。
- 自定义顶部导航正确处理状态栏、胶囊按钮和标题截断。
- 360px 等效宽度无非预期横向滚动。
- 列表媒体使用稳定比例和派生资源，避免加载后跳动。
- 底部操作、Sheet 和输入处理软键盘与手势区域。
- 长文本进入详情或 Web，不在卡片中无限扩张。

## 5. 网络 adapter

- API base 仅由构建/运行环境注入，不包含固定开发机 IP。
- 目标只使用 `/api/v2`，路径由 generated client 或集中资源定义提供。
- 客户端 ID 只用于观测和能力协商，不决定权限或资源地址。
- 删除 `X-Api-Base-Url`、`X-Backend-Origin` 和等效服务端地址控制头。
- 统一处理 Authorization、超时、取消、错误、重试和资源解析。
- GET 可按策略重试；写入只有具备幂等键或明确安全时重试。

## 6. 平台状态

- 页面覆盖 loading、refresh、content、empty、partial、error、offline 和 unauthorized。
- `uni.showToast` 只处理短反馈，关键错误保留在页面相关区域。
- 登录过期保留当前目标并引导重新登录，不循环弹窗。
- 上传、分享、扫码和权限拒绝有恢复动作。
- 图片、视频和字体失败显示可识别占位和文字。

## 7. 构建范围

- `mp-weixin` 是主要验收构建。
- H5 用于开发与必要共享验证，但不替代微信真机测试。
- App、支付宝、百度等脚本是技术能力，不进入发布完成定义，除非另行立项。
- alpha 依赖升级前记录兼容风险并执行页面、登录、分享、上传和构建回归。

## 8. 测试

| 层级 | 重点 |
| --- | --- |
| Unit | URL、缓存、错误、深链和状态转换 |
| Component | 导航、列表、媒体、空态、分享落地和资产摘要 |
| Contract | V2 generated types、响应和错误 |
| E2E/真机 | 微信登录、分享、扫码、收藏、分享授权状态和弱网 |
| Visual | 关键机型、安全区域、深浅主题和最长中文文本 |
| Build | `mp-weixin` 与目标 H5 production build |

## 9. 迁移完成条件

- 8 个现有页面的保留、合并和删除决定均有对照证据。
- art-v2 资产通过来源、权利、清晰度和 Token 映射检查。
- 所有正式请求只通过 V2 adapter，不存在固定内网地址和 V1 路径。
- 微信身份、收藏、分享、扫码、个人资产、分享落地和极轻互动核心旅程通过。
- 旧页面/组件只有在替代页面真机和构建通过后才删除。
