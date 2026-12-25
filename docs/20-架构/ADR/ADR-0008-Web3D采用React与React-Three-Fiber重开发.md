---
type: decision
status: accepted
authority: canonical
scope: root
applies_to:
  - web3d
version: 1.0.0
last_verified: 2026-07-30
supersedes: []
---

# ADR-0008：Web3D 采用 React 与 React Three Fiber 重开发

## 状态

Accepted，2026-07-30。

## 背景

旧 Web3D 使用 Vue 3、Pinia、Three.js 和 Vite，已经形成主馆、六类展厅、碰撞、触屏、展品聚焦和部分 GLB 管线，但同时存在 V1 API、fallback、硬编码布局、区域相机与移动参数不一致以及原型内容混入正式体验等问题。

Web3D 已确定作为独立应用重新开发，产品目标调整为一个主展厅、六个逻辑主题区域和登录用户的“我的影阁”。新体验要求单一持久 Canvas、统一 Visitor Rig、Manifest 驱动内容、动态用户资产、Cloud-Shadow Material 3 覆盖层以及分阶段场景装卸。

旧问题不证明 Vue 无法承载 Three.js；本决策来自新应用边界、团队统一的 TypeScript/React 生态方向和已确认的重开发要求，不把框架替换包装成性能修复。

## 决策

Web3D 目标应用采用：

- React。
- TypeScript。
- Vite。
- Three.js。
- React Three Fiber 作为 React 与 Three.js 的主要场景组织层。
- Drei 等辅助库只按经审计的具体需要引入。

新应用不建立旧 Vue 页面、Pinia 状态、V1 路由或 V1 API 的运行时兼容层。旧代码只用于需求、行为和测试结论审计；GLB、纹理、HDRI、音视频、导出工具与 QA 证据逐项通过来源、视觉、契约和性能复核后复用。

React Three Fiber 不接管业务契约和逐帧高频状态。场景内容通过 Experience/Showcase Manifest 与稳定 adapter 进入；Three.js 对象保留在渲染运行时，不存入 React 全局状态、TanStack Query 或业务 DTO。

## 备选方案

### 保留 Vue 3 与原生 Three.js

能够降低应用框架替换成本，也可继续复用旧生命周期和组件，但会保留大量待删除应用结构，不符合已确认的无兼容层重开发方向。

### React 与原生 Three.js

减少 R3F 抽象，但需要自行维护 React 生命周期、场景对象和资源释放的集成层。当前场景组件化、声明式展位和动态个人资产更适合受约束地使用 R3F。

### Unity WebGL、PlayCanvas、Babylon.js 或其他引擎

可以用于专项原型比较，但当前没有证据证明其能以更低的个人维护成本完成 Manifest、Web UI、用户资产、加载和 Web 平台集成，因此不作为目标运行时。

## 结果

正面：

- Web3D 与主 Web 候选方向共享 TypeScript、React、设计 Token、契约类型和部分非渲染基础设施。
- Three.js 资产格式和既有资源审计经验仍可使用。
- R3F 可以按场景包、展位和动态用户资产组织生命周期。
- 不需要长期维护两套 Web3D 应用层和兼容 API。

代价：

- 旧 Vue 组件、Pinia store 和页面逻辑不能直接迁移。
- R3F 的声明式模型不能替代 Three.js 生命周期、性能和 dispose 管理。
- 必须先完成单 Canvas、统一 Visitor Rig、Manifest、透光/投影和移动端性能技术探针。
- React 生态统一不能成为把 WebGL 依赖打入主 Web 首屏包的理由。

## 复评条件

只有技术探针证明 R3F 在声明参考设备上持续无法达到已接受的性能、资源生命周期或输入要求，并且原生 Three.js 或其他方案通过同等竖切对照，才复评场景组织层。产品范围变化、暂时原型困难或对框架的个人偏好不足以单独推翻本决策。

