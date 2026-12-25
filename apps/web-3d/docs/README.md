---
type: guide
status: draft
authority: canonical
scope: local
applies_to:
  - web3d
version: 0.4.1
last_verified: 2026-07-30
supersedes: []
parent_docs:
  - ../../../docs/README.md
conforms_to:
  - ../../../docs/10-产品/产品组合与端职责.md
  - ../../../docs/20-架构/ADR/ADR-0008-Web3D采用React与React-Three-Fiber重开发.md
  - ../../../docs/30-数据与内容/跨端媒体资源与派生规范.md
  - ../../../docs/50-设计系统/Cloud-Shadow-Material-3设计系统.md
  - ../../../docs/60-工程与质量/全局工程与质量规范.md
deviations: []
---

# Cloud-Shadow Web3D 端内文档

> **归档（2026-11-18）**：该工程不在「皮影云幕」参赛交付范围，仅作历史参考。当前交付为 `apps/uniapp` + `server/`，见根 `README.md`。

## 1. 产品职责

Web3D 是观看优先的数字策展空间与个人数字陈列空间。它负责空间导览、展品聚焦、音视频叙事、剧目暗场和个人资产观看，不承担完整文化档案、AI 创作、角色编辑器或社区管理。

## 2. 旧实现事实

- 旧应用使用 Vue 3.5、Three.js 0.181、Pinia、GSAP、ECharts、MediaPipe 和 Vite 7。
- 当前有约 25 个 Vue 文件和 66 个 JavaScript 文件，路由包含主馆和六类展厅。
- 已具备 GLB 分层资产、桌面/移动 tier、加载预算、节点契约、第一人称控制、碰撞、触屏控制、展品聚焦和内容面板。
- 旧主馆期望 6 个 zone、24 个 anchor 和明确 collision 数量范围。
- 已有 Python GLB 管线验证、Node 交互状态测试和大量 QA 截图/报告。
- gallery 与各展厅仍包含 V1 API、fallback、硬编码布局和原型内容。

以上事实只用于资源审计和经验提取，不构成新应用的技术或产品约束。

## 3. 目标状态

Web3D 为无兼容层的 `Rebuild Target`：

- 使用 React、TypeScript、Vite、React Three Fiber 和 Three.js 重新开发应用层。
- 旧 Vue 页面、状态、路由、V1 API 和硬编码布局不迁移。
- 只复用通过来源、视觉、性能和契约复核的 GLB、媒体、工具与测试结论。
- 新建 Experience Manifest、Showcase Manifest、媒体 profile、用户状态和错误降级接入。
- 真实文化内容和用户资产不再写入场景源码或本地 fallback。
- 公共展馆移除 AI Lab，以“剧目与舞台”承接第六主题；“我的影阁”作为登录用户独立支线。
- 首个公共竖切只完成主展厅和角色藏品区；随后分别验证剧目暗场和“我的影阁”，不一次建设六个完整展厅。
- 实时 3D 与 360 度全景可以在统一 Manifest 和导览状态下混合使用。
- 数字化风格以光、影、线、幕为运行语言，不使用通用霓虹科幻风格替代皮影文化身份。

## 4. 文档索引

| 文档 | 用途 |
| --- | --- |
| [展馆与个人陈列规范](./展馆与个人陈列规范.md) | 定义产品体验、Manifest、内容、个人资产和跨端出口 |
| [技术架构与重开发规范](./技术架构与重开发规范.md) | 定义 React/R3F 技术栈、应用边界、代码分层与实施顺序 |
| [场景工程与资源规范](./场景工程与资源规范.md) | 定义 R3F/Three.js 生命周期、GLB 契约、性能、测试和旧资产处置 |
| [导览移动与手势交互规范](./导览移动与手势交互规范.md) | 定义统一 Visitor Rig、跨区域视角与移动一致性、食指停留和确认交互 |
| [数字化空间与视觉表现规范](./数字化空间与视觉表现规范.md) | 定义数字皮影视觉语言、七区表现矩阵、实现分级、难度边界和渐进交付路线 |

## 5. 当前重构处置

| 内容 | 决定 | 说明 |
| --- | --- | --- |
| compact gallery GLB 与 art-source | review-candidate | 逐项进行来源、视觉、契约和性能复核 |
| 控制器、碰撞、触屏和交互状态 | reference | 保留行为与测试结论，不迁移 Vue/Pinia 实现 |
| 旧 6 zone/24 anchor 契约 | reference | 只用于评估空间规模和节点 Schema，不锁定新布局 |
| hall 场景与空间叙事 | reference | 可提取策展概念，不继承旧 AI Lab 和完整六厅结构 |
| V1 API 与 fallback 内容 | delete-candidate | 新 Manifest 竖切完成后移除 |
| 运行时硬编码布局 | delete-candidate | 新业务 placement 进入版本化 Manifest |
| QA 截图和导出报告 | consolidate/archive | 选择基线，其余有登记后再清理 |
| MediaPipe 能力 | planned-enhancement | 核心输入完成后接入食指指向、停留和确认，不迁移旧手势代码 |

## 6. 删除规则

重开发准备阶段不批量删除 GLB、art-source、导出工具、节点契约和 QA 证据。先建立来源与引用清单；新竖切通过场景、Manifest、输入、权限、性能和降级验收后，旧应用层必须删除或归档，不长期维护双运行时。

## 7. 当前差距

- Experience/Showcase Manifest 尚未定义可执行 Schema。
- 用户角色 web3d-display rendition 尚未原型验证。
- 真实发布内容、媒体权利和 2D 详情未形成完整闭环。
- React/R3F 竖切、全景混合空间和共享包边界尚未验证。
- 合格的模块化展馆资产与视觉验收基线尚未建立。
- 统一 Visitor Rig、跨区域 FOV/移动一致性和食指停留交互尚未验证。
- 近似皮影透光、幕布投影、光幕转场和标准角色跨端链路尚未完成技术探针。
- 当前大量截图尚未区分基线、临时探针和可删除生成物。
- WebGL context lost、低端设备和部分音视频失败路径仍需系统验收。
