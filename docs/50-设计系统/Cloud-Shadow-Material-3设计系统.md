---
type: specification
status: draft
authority: canonical
scope: root
applies_to:
  - admin
  - web
  - web3d
  - uniapp
  - webgame
  - app
version: 0.2.0
last_verified: 2026-07-29
supersedes: []
---

# Cloud-Shadow Material 3 设计系统

## 1. 定位

Cloud-Shadow 使用 Material Design 3 作为交互语义、组件状态、响应式、动效和无障碍基线，并以皮影文化中的幕、影、光、纸、皮、刻、戏建立专属品牌表达。

设计方向：

> 纸上观影，幕中入戏。

目标不是仿古网站，也不是套用通用 Material 默认主题，而是形成具有文化出处的当代数字展馆语言。

## 2. 适用边界

根设计系统统一：

- 品牌语义和颜色角色。
- 字体角色、字号、间距、圆角、边界和阴影。
- 组件状态、反馈和 Motion Token。
- 响应式、触控、无障碍和内容呈现门槛。
- 媒体、来源、许可和 AI 输出的展示语义。

根设计系统不统一：

- 各端页面布局和导航实现。
- Vue、UniApp、Element Plus 或 WebGL HUD 的组件代码。
- Web3D 场景材质、游戏世界和 App 原生控件的所有视觉细节。

各端通过本地设计映射实现同一语义，不强制共享 UI 组件库。

## 3. 设计原则

1. 内容就是展品，装饰不能压过真实媒体和文化信息。
2. 先读清，再入戏；核心内容必须有稳定 2D 阅读路径。
3. 传统语汇适量使用，不堆叠纹样、印章、仿古材质和深红色。
4. 现代交互保持诚实，熟悉命令使用标准图标和行为。
5. 多端同源但不同形，按设备和产品任务调整密度与交互。
6. 状态不能只依赖颜色，文化事实不能只靠视觉暗示。
7. 动效服务进入、理解、反馈和创作，不制造持续干扰。

## 4. 主题

| 主题 | 场景 | Surface | Primary | Accent |
| --- | --- | --- | --- | --- |
| `paper-light` | 档案、地图、工艺、账户和管理阅读 | 暖宣纸 | 朱砂 | 深玉青 |
| `stage-dark` | 影像专题、演出和沉浸章节 | 墨黑 | 浅朱砂/影金 | 玉青 |
| `gallery-immersive` | Web3D HUD 和展品面板 | 透明暗墨 | 影金 | 玉青 |
| `high-contrast` | 辅助模式 | 高对比实色 | 明确行动色 | 不依赖色相 |

主题由内容语境和用户偏好决定。禁止让单张卡片随意进入另一套主题，也禁止把暗色主题理解为全屏蓝黑科技风。

## 5. 色彩角色

### 5.1 MD3 核心角色

| 角色 | paper-light | stage-dark | 语义 |
| --- | --- | --- | --- |
| `primary` | `#8B2E2E` | `#E7A4A0` | 主操作、当前步骤、品牌标识 |
| `on-primary` | `#FFF8F0` | `#4B0B0F` | Primary 上文字与图标 |
| `primary-container` | `#F3D5CF` | `#671F25` | 选中、提示和次级强调 |
| `secondary` | `#315C56` | `#9ACBC0` | 地图、关系和辅助操作 |
| `tertiary` | `#7A5B1D` | `#E4C98A` | 展品编号和暗场灯光强调 |
| `surface` | `#F8F3E8` | `#171413` | 页面或场景 UI 基底 |
| `surface-container` | `#EEE4D2` | `#2A2522` | 面板、导航和内容层 |
| `on-surface` | `#171413` | `#F8F3E8` | 默认正文 |
| `on-surface-variant` | `#625A53` | `#D8CFC0` | 元数据和辅助说明 |
| `outline` | `#786F67` | `#A89C90` | 边界、分隔和焦点 |
| `error` | `#A33A32` | `#F2B8B5` | 错误、危险和失败 |

完整实现必须补齐 MD3 的 on-color、container、surface level、inverse、scrim 和 shadow 角色。组件不得直接把 `primary` 当成大面积页面背景。

### 5.2 品牌参考色

| 名称 | 值 | 用途 |
| --- | --- | --- |
| Ink Black | `#171413` | 暗场底色、主文字 |
| Ink | `#2A2522` | 深层面板 |
| Warm Paper | `#F8F3E8` | 阅读背景 |
| Old Paper | `#EEE4D2` | 纸面容器 |
| Cinnabar | `#8B2E2E` | 品牌 Primary |
| Deep Cinnabar | `#671F25` | 暗场 Container |
| Shadow Gold | `#C89A4B` | 暗场重点、大号编号 |
| Gold Line | `#E4C98A` | 细分隔和焦点装饰 |
| Jade | `#477A72` | 信息、地图和文化关联 |
| Deep Jade | `#315C56` | 亮色表面上的辅助强调 |

影金不用于亮色背景小号正文。朱砂不作为错误色的替代。颜色对必须通过 WCAG 2.2 AA 对比度检查。

### 5.3 功能状态

| 状态 | 基线色 | 同时提供 |
| --- | --- | --- |
| Success | `#3D6B50` | 成功图标和文字 |
| Warning | `#8A5B16` | 原因、影响和下一步 |
| Error | `#A33A32` | 错误图标、文字或确认说明 |
| Info | Deep Jade | 信息图标和标题 |

地图、图表、步骤和题目结果必须同时使用文字、图标、形状、线型或纹理。

## 6. Design Token

采用三层 Token：

```text
Reference Token -> System Token -> Component Token
```

推荐语义：

```text
cs.ref.*     原始色阶、字体、尺寸和时长
cs.sys.*     surface、text、primary、focus、spacing 等系统角色
cs.comp.*    button、navigation、exhibit、hud 等组件角色
```

规则：

- 业务组件只能使用 System 或 Component Token。
- 精确 Token 最终进入一个机器可读源，不在多端分别维护数值。
- Web 映射为 CSS Variables，UniApp 映射为 SCSS/主题对象，Admin 映射到最终选定组件实现层的主题接口，Web3D 映射到 HUD 和场景主题配置。
- WebGL 可以使用 Reference Token 数值镜像，但禁止散落颜色常量。
- 端内规范记录映射，不重新定义根 Token 语义。

## 7. 字体与文字

| 角色 | 字体栈 | 用途 |
| --- | --- | --- |
| 展陈标题 | `Noto Serif SC`, `Source Han Serif SC`, `Songti SC`, serif | 品牌、章节和展品标题 |
| 正文与控件 | `Noto Sans SC`, `Source Han Sans SC`, `Microsoft YaHei`, sans-serif | 正文、导航、按钮、表单和数据 |
| 数字与编号 | 正文字体 tabular numbers | 年代、数量、时间和统计 |

- 书法字体只用于经过设计确认的短字标或图片，不用于正文和动态数据。
- 中文字距为 `0`，不使用负字距。
- 不使用 viewport width 连续缩放字号。
- 长篇正文建议每行 28-38 个汉字，最大阅读宽度约 `42rem`。

### 字号基线

| Token | 桌面 | 移动 | 建议行高 |
| --- | ---: | ---: | ---: |
| Display | 48px | 36px | 1.2 |
| Headline 1 | 36px | 30px | 1.3 |
| Headline 2 | 28px | 26px | 1.35 |
| Headline 3 | 22px | 21px | 1.4 |
| Title | 18px | 18px | 1.5 |
| Body Large | 17px | 17px | 1.75 |
| Body | 16px | 16px | 1.75 |
| Label | 14px | 14px | 1.5 |
| Caption | 12px | 12px | 1.5 |

紧凑面板和 Admin 工具面不使用页面级 Display 字号。

## 8. 空间、形状和层级

- 间距序列：`4 / 8 / 12 / 16 / 24 / 32 / 48 / 64 / 96px`。
- 普通组件圆角：`2 / 4 / 6 / 8px`，卡片不超过 `8px`。
- 胶囊形只用于标签、分段控制和开关轨道。
- 普通边界使用 1px，选中和焦点使用 2px 明确边界。
- 阴影只用于菜单、Dialog、浮动工具和媒体遮罩。
- 页面章节使用无框布局、背景分区或分隔线。
- 禁止卡片嵌套卡片，禁止把每个页面分区做成浮动卡片。

## 9. 响应式与触控

| 区间 | 宽度 | 策略 |
| --- | ---: | --- |
| Compact | `0-599px` | 单列、16px 边距、触控优先 |
| Medium | `600-1023px` | 单列或窄双列、24px 边距 |
| Expanded | `1024-1439px` | 12 栏、32px 边距 |
| Wide | `1440px+` | 最大内容宽度 1280px、居中留白 |

- 断点以内容拥挤为依据，不按设备品牌写死。
- 360px 宽度不得出现非预期整页横向滚动。
- 固定格式媒体和工具使用 `aspect-ratio`、稳定网格和 min/max 约束。
- 移动端处理安全区域、软键盘和系统手势区。
- 触控目标最小 `44x44px`，小程序优先 `48x48px`。

## 10. 组件状态

所有交互组件必须覆盖：

```text
default | hover | focus | pressed | selected | disabled | loading | error
```

- Focus Ring 比 Hover 更明确，不能无替代移除 outline。
- Loading 保持控件尺寸和原动作语义，阻止重复提交。
- 破坏性操作使用错误语义，不与品牌主按钮混淆。
- Icon Button 使用熟悉图标并提供 Tooltip 与可访问名称。
- 表单标签持久显示，placeholder 只作为示例。
- 错误保留用户输入，并提供原因与恢复动作。

## 11. 内容组件

### 展品卡与档案行

标准展品卡至少包含真实缩略图、名称、1-2 项核心元数据、内容/收藏状态和详情入口。同一集合保持媒体比例一致。

密集档案优先无卡片分隔行。Hover 只做轻微边界、色调或不超过 2px 位移，不引发布局变化。

### 筛选与导航

- 筛选使用 Checkbox、Radio、Select、Segmented Control 或 Filter Chip。
- 不用一排相同圆角文字按钮冒充所有控件。
- 移动筛选使用底部 Sheet，并显示已选数量、重置和应用。
- Tabs 只切换同一页面同级内容，不承担跨模块导航。

### Overlay

- Dialog 锁定焦点、支持 Escape，并把焦点返回触发元素。
- Drawer 用于移动导航和辅助工具，不在桌面替代稳定布局。
- Snackbar 只处理短反馈；重要错误保留在相关区域。
- 禁止使用浏览器 `alert`、`confirm` 和 `prompt` 作为正式交互。

## 12. 数据状态

所有异步内容模块必须覆盖：

```text
initial loading | refresh | content | empty | partial | error | offline
```

- Skeleton 形状与最终内容一致。
- 空状态解释原因和合理下一步。
- 错误说明受影响范围并提供重试。
- 缓存内容不因局部刷新失败被整页清空。
- 图片、视频、字体和 WebGL 失败提供可识别占位和文字信息，禁止黑屏。
- 开发态 fallback 必须标记来源，Public 不用 fallback 冒充成功数据。

## 13. Motion

| Token | 时长 | 场景 |
| --- | ---: | --- |
| Fast | 120ms | Hover、Pressed、图标状态 |
| Standard | 200ms | 菜单、Tooltip、局部切换 |
| Emphasized | 320ms | Drawer、章节进入、媒体展开 |
| Scene | 480ms | 少量幕布或场景过渡 |

- 动效时长和 easing 通过 Token 使用。
- 禁止无业务含义的持续漂浮、发光、脉冲、弹跳和视差。
- `prefers-reduced-motion: reduce` 移除位移、缩放、视差和自动滚动，保留即时状态反馈。
- Web3D 的镜头和场景动效也必须提供减少动画或跳过路径。

## 14. 无障碍

- 主 Web 与移动 H5 核心流程目标 WCAG 2.2 AA。
- 正常文字对比度至少 4.5:1；大号文字和关键边界至少 3:1。
- 页面 200% 缩放仍能阅读和操作。
- 所有核心功能可用键盘完成，焦点与阅读顺序一致。
- 图片提供有信息价值的替代文本；纯纹理标为装饰。
- 视频提供字幕，重要口述提供文字稿；音频可暂停和调音量。
- 地图、图表和 Web3D 提供列表、摘要或 2D 详情替代。
- 颜色、声音、Hover 和手势不能成为唯一信息通道。

## 15. 视觉资产

- 优先使用能够辨认真实展品、人物、工艺、演出或场景的媒体。
- 主视觉不能依赖模糊、过暗、过度裁切或纯氛围图隐藏真实内容。
- 装饰纹理、边框和印章不承担可访问名称、焦点和状态。
- 所有 Public 素材遵守来源、许可、署名和文化语境要求。
- 母版不作为普通卡片资源；各端使用适当派生 profile。

## 16. Web3D 与游戏边界

- Web3D 场景全屏或无框，不放进装饰性预览卡片。
- HUD 占用尽量少，位置稳定，使用 `gallery-immersive` Token。
- 控制提示可弱化但可重新打开，必须有退出沉浸模式路径。
- 游戏界面可以有独立世界观表达，但系统状态、焦点、错误和可访问性仍遵守根语义。
- 3D 和游戏文化事实必须能追溯到统一内容，不用视觉设定替代来源说明。

## 17. Admin 设计边界

Admin 使用相同品牌语义和状态色，但优先密度、扫描、比较和重复操作：

- 不使用营销式 Hero 和装饰卡片墙。
- 列表、筛选、批量操作、表单和差异对比优先。
- 权利、发布和危险状态必须清楚，不用品牌色掩盖风险。
- Admin 组件库只作为实现层，选型必须通过复杂表格、树、表单、上传、对话框和无障碍原型；主题映射必须遵守根 Token。

## 18. 工程落地

设计系统接受后应建立机器可读 Token 源，至少输出：

- Web CSS Variables。
- UniApp SCSS/主题映射。
- Admin 组件实现层主题映射。
- Web3D HUD/Three.js 主题对象。
- 可供 WebGame 和未来 App 使用的 JSON Token。

机器 Token 是精确值权威，本文件是语义和使用规则权威。

## 19. 接受条件

- 色彩、字体、空间、状态、Motion 和无障碍语义得到确认。
- 各端可以在不复制整套文档的情况下编写本地映射。
- Token 值不存在与当前参考设计无法解释的冲突。
- Admin、Web3D 和移动端不会被迫使用同一布局密度。
- Public 验收能够测量对比度、焦点、触控和减少动画。
