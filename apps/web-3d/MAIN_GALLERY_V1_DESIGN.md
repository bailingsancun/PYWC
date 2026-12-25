# Cloud Shadow 主展馆新 V1 设计稿

> [!WARNING]
> 本文件是旧 Vue/Three.js 与 Blender 方案的历史设计参考，不是当前实现规范。六厅规模、AI Lab、坐标、节点数量、第一人称主路径和脚本生成完整室内等决定已失效。当前产品与工程决定以 [`docs/展馆与个人陈列规范.md`](./docs/展馆与个人陈列规范.md)、[`docs/技术架构与重开发规范.md`](./docs/技术架构与重开发规范.md) 和 [`docs/场景工程与资源规范.md`](./docs/场景工程与资源规范.md) 为准。本文件只允许用于提取策展概念、视觉反例和旧资产审计信息。

## 0. 版本边界

本设计是 Cloud Shadow 主展馆重启线的 V1。旧 V1-V62 只作为反例参考，不继承其建模、布局、墙体、论坛、展柜、灯光和动线。

新 V1 的目标不是继续修补旧主展馆，而是从空 Blender 场景建立一个可接入 Three.js `/gallery` 的当代东方皮影数字文博馆。

### 必须断开的旧版本习惯

| 旧方向 | 新 V1 处理 |
| --- | --- |
| 长直主轴加左右分区 | 改为一个可回游的云形环游空间 |
| 中央论坛或剧场 | 改为无座席、无论坛语义的“影云中庭” |
| 连续白墙和模块墙板 | 改为半透影幕、低矮地景、悬浮档案面和光井 |
| 玻璃展柜队列 | 改为数字影幕、皮影剪影层、悬浮图谱和交互台 |
| 大量旧命名 Vxx 对象 | 全部使用新 `V1_` 和语义节点命名 |
| 旧脚本 import 旧版本 | 新 Blender 脚本从 factory scene 开始，不 import `build_v*.py` |

## 1. 设计定位

新 V1 是“主展馆”，承担三件事：

1. 作为 `/gallery` 的第一人称沉浸入口。
2. 用轻量动态展陈承接后端内容，不把真实业务内容烘死在模型里。
3. 为六个独立展厅提供空间预告和入口识别。

它不承担完整的六个展厅内容深度。主展馆的内容表达应当像文博馆序厅和索引厅，给用户建立空间情绪、主题关系和下一步行动。

## 2. 核心概念

### 名称

**影云庭 Cloud Shadow Court**

“云”不是装饰图案，而是空间组织方式：动线像云气回流，展面像影幕漂浮，信息以层叠剪影出现。皮影不被做成传统戏台复刻，而是转译为当代数字文博馆里的光、影、纸、皮、线和空白。

### 关键词

- 当代东方
- 皮影数字文博
- 半透影幕
- 剪影层叠
- 暗色基座
- 温润纸光
- 皮革、木作、石材和纸面质感
- 青绿色数据光
- 可回游动线
- 后端内容挂载

## 3. 空间总图

### 尺度建议

- 总占地：约 118m x 92m
- 可行走边界：`x -59..59`，`z -46..46`
- 主体净高：7.8m
- 中庭最高点：9.2m
- 玩家视高：1.62m
- 主通行宽度：4.2m 以上
- 局部停留区：直径 8m 以上

### 平面组织

新 V1 不使用旧版本的长直走廊。空间由三个层级组成：

1. **入馆压缩段**  
   一个短而低的黑色门廊，进入时只看到前方一条暖色纸光裂缝。

2. **影云中庭**  
   主空间，不是论坛，不设座席，不设舞台。中庭中心是一片低矮的水镜式暗面，悬浮一组半透明剪影云屏，用于建立主题和导航。

3. **六个云岫展湾**  
   六个展区围绕中庭错位展开，形成环游而不是分叉。每个展湾有不同的展陈语法，但都能回到中庭。

### 建议坐标

| 区域 | 中心坐标 | 体量 | 语义 |
| --- | ---: | ---: | --- |
| Entry | `[0, 0, 42]` | `18 x 16` | 入馆压缩段 |
| Cloud Court | `[0, 0, 8]` | `30 x 28` | 影云中庭 |
| Origin | `[-34, 0, 22]` | `30 x 22` | 影源档案 |
| Regions | `[32, 0, 23]` | `32 x 22` | 地脉图谱 |
| Craft | `[42, 0, -10]` | `28 x 24` | 手作工序 |
| Characters | `[-38, 0, -11]` | `30 x 26` | 角色谱系 |
| Heritage | `[-13, 0, -31]` | `30 x 20` | 活态传承 |
| AI Lab | `[25, 0, -31]` | `28 x 20` | 共创实验 |

坐标只是新 V1 的初始建模基准。真正建模时可以微调，但不得回到旧版本的长轴加矩形房间逻辑。

## 4. 游览动线

### 玩家出生点

`SPAWN_main_entry`

- 位置：`[0, 1.62, 42]`
- 面向：中庭方向
- 体验：进入后先看到中庭纸光，不直接看到六个展区全貌。

### 主动线

推荐路径：

Entry -> Cloud Court -> Origin -> Characters -> Heritage -> AI Lab -> Craft -> Regions -> Cloud Court

这是推荐路径，不是强制路径。玩家从中庭可以自由选择任意展湾。

### 动线原则

- 不设置论坛区。
- 不设置长排座椅。
- 不设置旧式展柜墙。
- 每 12m 至少给一次视觉回望点，避免迷路。
- 每个展区必须有回到中庭的视线线索。
- 门洞不做传统牌楼，改用半透屏、地面细铜线、低矮体块完成转场；金属只作为线脚和收边，不形成强烈工业风。

## 5. 六个展湾设计

### 5.1 Origin - 影源档案

空间气质：温暖、低照度、档案感。

展陈方式：

- 一组弧形悬浮时间影幕。
- 地面用细铜线表达时间刻度。
- 背后不是墙，而是半透纸面和暗色纵向影片。

动态内容锚点：

`ANCHOR_origin_timeline_001` 至 `ANCHOR_origin_timeline_013`

注意：

- 不做旧版时间线墙。
- 不做连续白墙挂图。
- 时间内容由后端动态面板承载。

### 5.2 Regions - 地脉图谱

空间气质：开阔、地形、青绿数据光。

展陈方式：

- 一个低矮地形图台，不是传统展柜。
- 主地图作为悬浮斜面影幕。
- 区域分支以小型竖向光签围绕地图展开。

动态内容锚点：

- `ANCHOR_regions_map_screen_001`
- `ANCHOR_regions_branch_001` 至 `ANCHOR_regions_branch_008`

注意：

- 地图区不要变成科技大屏控制室。
- 青绿色只用于信息边缘和选中状态，不主导全馆色彩。

### 5.3 Craft - 手作工序

空间气质：工坊，但不是仿古作坊。

展陈方式：

- 八个工序点沿曲线工作台展开。
- 工作台是暗色石材和皮革质感组合。
- 每个工序点有斜向纸光屏，像被刀刻开的光。

动态内容锚点：

- `ANCHOR_craft_step_select_001`
- `ANCHOR_craft_step_prep_001`
- `ANCHOR_craft_step_draft_001`
- `ANCHOR_craft_step_transfer_001`
- `ANCHOR_craft_step_carve_001`
- `ANCHOR_craft_step_paint_001`
- `ANCHOR_craft_step_finish_001`
- `ANCHOR_craft_step_assemble_001`

注意：

- 不做旧式工具陈列柜。
- 工具可以作为低多边形剪影符号，不作为主展品。

### 5.4 Characters - 角色谱系

空间气质：人物森林、剪影层叠。

展陈方式：

- 36 个竖向半透角色影片，形成可穿行的谱系林。
- 面板高低错落，避免旧版本整齐展柜队列。
- 中央保留 5m 以上通行宽度。

动态内容锚点：

`ANCHOR_characters_vitrine_001` 至 `ANCHOR_characters_vitrine_036`

命名可以沿用现有后端 slot 的 `vitrine` 字段以兼容数据，但模型形态不做玻璃展柜。

### 5.5 Heritage - 活态传承

空间气质：安静、人物、口述档案。

展陈方式：

- 一侧为档案文字片，一侧为传承人影像片。
- 空间中央不设讲坛和座席。
- 局部使用圆形声场标记，但不制作论坛。

动态内容锚点：

- `ANCHOR_heritage_archive_001` 至 `ANCHOR_heritage_archive_006`
- `ANCHOR_heritage_person_001` 至 `ANCHOR_heritage_person_010`

注意：

- 传承主题不能做成旧论坛。
- 面向后续可接音频，但 V1 先以静态和视频面板预留。

### 5.6 AI Lab - 共创实验

空间气质：暗场、精密、克制的未来感。

展陈方式：

- 九个 AI 共创站点围成不规则弧线。
- 中心使用半透明生成影幕，显示程序化剪影纹理。
- 深色木作、雾面玻璃、皮革面板和少量青绿微光构成界面；金属只用于薄边框、接口和设备脚，不做大面积金属壳体。

动态内容锚点：

`ANCHOR_ai_station_001` 至 `ANCHOR_ai_station_009`

注意：

- 不覆盖皮影主题。
- AI 是修复、生成、共创和解释的工具，不是独立视觉奇观。

## 6. 材料与色彩

材料策略要避免“金属风过重”。新 V1 的质感主语是纸、皮、木、石和柔光，金属只是结构暗线、保护边和局部高精度设备细节。远看应像当代文博空间，近看才看到精密数字装置。

### 主色

- 纸白：`#d8cfbc`
- 墨黑：`#11100e`
- 暖铜：`#b4874d`
- 朱砂：`#8f332a`
- 青绿：`#2f8f86`
- 烟灰：`#5b5d58`

### 材料系统

| 材料 | 用途 | 表达 |
| --- | --- | --- |
| 温润纸幕 | 主要动态展面 | 皮影幕布的当代表达 |
| 半透牛皮感材质 | 剪影层、角色片 | 呼应皮影材料 |
| 深色木作 | 入口、展台、界面背板 | 当代东方的温度和秩序 |
| 烟灰石材 | 地面和低矮台面 | 文博馆重量 |
| 暗色织物吸音面 | 转角、停留区、声场边界 | 降低冷硬感 |
| 暖铜细线 | 地面导向、时间刻度 | 东方秩序感 |
| 少量雾面黑钢 | 薄边框、灯槽、设备脚 | 只做收边，不做主视觉 |
| 青绿发光材料 | 地图、AI、选中提示 | 数字层 |

纹理优先使用高质量外部资产和程序化生成结合。V1 不把真实业务图片烘焙进建筑材质。

### 外部高精度资产优先级

新 V1 应优先引入合适的高精度外部资产，再用自建低模补齐空间结构。外部资产不是装饰堆料，而是用于提升材质可信度、文博细节和皮影主题识别。

优先引入：

1. **PBR 材质**  
   石材、深色木纹、纸张纤维、皮革、织物、微划痕玻璃、低反射金属边。优先选择 CC0 来源，例如 Poly Haven 和 ambientCG。

2. **文博器物与传统工艺辅助模型**  
   刻刀、案台、卷轴、灯具、木格、收纳匣、纹样浮雕、低矮展台细节。可使用开放博物馆藏品或授权明确的模型，例如 Smithsonian Open Access 中可用的 CC0 数字藏品。

3. **皮影主题资产**  
   皮影人物、道具、纹样、镂空图案和关节结构。若无合适开放资产，优先自建或由项目资产库生成，不使用授权不清的民俗图片直接贴图。

4. **HDRI 与照明参考**  
   使用柔和室内 HDRI 或博物馆级参考光，不使用强烈金属展厅或科幻棚拍光。

不优先引入：

- 大面积金属墙板、金属舱体、机甲设备。
- 与皮影无关的通用科幻控制台。
- 授权不清、不可商用或无法再分发的模型。
- 过高面数且无法减面、无法拆分 LOD 的资产。

### 外部资产接入规则

- 优先 CC0；非 CC0 资产只需在引入前确认可用于项目，不强制记录作者、许可证、下载时间、原始链接和用途。
- 原始资产放入归档目录，运行时资产导出为压缩后的 glb/ktx2/webp。
- 高模只作为烘焙源或近景重点物件，进入 `/gallery` 的运行时模型必须控制面数。
- 同一类资产需建立 LOD 或远景替代体。
- 不允许因为外部资产精度高而破坏新 V1 的空间节奏、动线和当代东方气质。

候选来源：

- Poly Haven：`https://polyhaven.com/license`
- ambientCG：`https://docs.ambientcg.com/license/`
- Smithsonian Open Access：`https://www.si.edu/openaccess`

## 7. 灯光设计

新 V1 的光源逻辑是“纸光、侧光、低位反射”，不是旧版本的大面积补光和强论坛灯。

### 灯光层级

1. **环境基光**  
   暖色低强度，保证可见但不平。

2. **纸幕背光**  
   各动态面板背后有柔和面光，让内容像被投影到幕上。

3. **地面导向光**  
   细铜线旁有低强度暖光，不做明显跑马灯。

4. **数字边缘光**  
   Regions 和 AI Lab 允许少量青绿边缘光。

5. **中庭云屏光**  
   中庭上方有柔和天光井，形成主空间记忆点。

### 禁止

- 不做论坛聚光灯。
- 不做旧版本大范围点光堆叠。
- 不做全馆单一金色或单一蓝紫色。
- 不用强烈泛光掩盖建模问题。

## 8. Blender 生产方案

### 目标产物

- Blender 文件：`public/assets/blender/cloud-shadow-main-gallery-v1.blend`
- GLB 文件：`public/assets/models/cloud-shadow-main-gallery-v1.glb`
- 构建脚本：`tools/build_main_gallery_v1.py`
- 渲染快照脚本：`tools/render_main_gallery_v1_shots.py`

不使用 `build_v1_full_gallery.py` 命名，避免和旧版本链路混淆。模型内部对象仍以 `V1_` 开头，表示重启线 V1。

### 脚本原则

脚本必须从空场景开始：

```python
bpy.ops.wm.read_factory_settings(use_empty=True)
```

不得：

- 打开旧 `.blend` 作为 source。
- import 任何 `build_v*.py`。
- copy 旧对象、旧 collection、旧材质名称。
- 使用旧 V1-V62 的坐标和布局。

### Collection 结构

```text
V1_00_Contract_Nodes
V1_10_Architecture
V1_20_Projection_Surfaces
V1_30_Content_Anchors
V1_40_Collision
V1_50_Lighting
V1_60_Cameras
V1_90_QA
```

### 对象命名

建筑对象：

```text
V1_entry_compressed_dark_lintel
V1_cloud_court_suspended_shadow_screen_01
V1_origin_arc_timeline_paper_membrane_01
V1_regions_low_topographic_table
V1_craft_curved_process_workbench
V1_characters_layered_shadow_forest_panel_01
V1_heritage_oral_archive_membrane_01
V1_ai_lab_co_creation_station_shell_01
```

运行时节点：

```text
SPAWN_main_entry
NAV_cloud_court
NAV_origin
NAV_regions
NAV_craft
NAV_characters
NAV_heritage
NAV_ai_lab
ZONE_origin
ZONE_regions
ZONE_craft
ZONE_characters
ZONE_heritage
ZONE_ai-lab
COLLISION_entry_lintel
COLLISION_cloud_court_water_mirror
COLLISION_origin_back_membrane
```

动态内容锚点必须精确匹配 `galleryContent.api.js` 当前 slot 约定。

## 9. Three.js 接入契约

### 新模型 URL

未来接入时建议在 `src/scenes/gallery/config/galleryLayout.js` 中新增：

```js
export const mainGalleryV1ModelUrl = '/assets/models/cloud-shadow-main-gallery-v1.glb?v=20260614-main-gallery-v1-1'
```

并将：

```js
galleryLayout.modelUrl = mainGalleryV1ModelUrl
```

### 配置建议

```js
export const galleryBounds = {
  minX: -62,
  maxX: 62,
  minZ: -50,
  maxZ: 48
}

export const cameraSpawn = {
  position: [0, 1.62, 42],
  yaw: 0,
  pitch: -0.035
}
```

`forumNode` 后续应改为兼容字段：

```js
forumNode: 'NAV_cloud_court'
```

它只是旧配置字段名的兼容，不代表新 V1 有论坛。

### GLB 节点要求

`loadGalleryModel.js` 会读取：

- `SPAWN_` 和 `NAV_`：出生点与导航点。
- `ZONE_`：懒加载区域。
- `ANCHOR_`：动态内容挂载点。
- `COLLISION_`：运行时碰撞代理。

因此新 V1 GLB 必须包含完整节点，不能只输出可见模型。

## 10. 动态内容锚点清单

### Origin

```text
ANCHOR_origin_timeline_001
ANCHOR_origin_timeline_002
ANCHOR_origin_timeline_003
ANCHOR_origin_timeline_004
ANCHOR_origin_timeline_005
ANCHOR_origin_timeline_006
ANCHOR_origin_timeline_007
ANCHOR_origin_timeline_008
ANCHOR_origin_timeline_009
ANCHOR_origin_timeline_010
ANCHOR_origin_timeline_011
ANCHOR_origin_timeline_012
ANCHOR_origin_timeline_013
```

### Regions

```text
ANCHOR_regions_map_screen_001
ANCHOR_regions_branch_001
ANCHOR_regions_branch_002
ANCHOR_regions_branch_003
ANCHOR_regions_branch_004
ANCHOR_regions_branch_005
ANCHOR_regions_branch_006
ANCHOR_regions_branch_007
ANCHOR_regions_branch_008
```

### Craft

```text
ANCHOR_craft_step_select_001
ANCHOR_craft_step_prep_001
ANCHOR_craft_step_draft_001
ANCHOR_craft_step_transfer_001
ANCHOR_craft_step_carve_001
ANCHOR_craft_step_paint_001
ANCHOR_craft_step_finish_001
ANCHOR_craft_step_assemble_001
```

### Characters

```text
ANCHOR_characters_vitrine_001
ANCHOR_characters_vitrine_002
ANCHOR_characters_vitrine_003
ANCHOR_characters_vitrine_004
ANCHOR_characters_vitrine_005
ANCHOR_characters_vitrine_006
ANCHOR_characters_vitrine_007
ANCHOR_characters_vitrine_008
ANCHOR_characters_vitrine_009
ANCHOR_characters_vitrine_010
ANCHOR_characters_vitrine_011
ANCHOR_characters_vitrine_012
ANCHOR_characters_vitrine_013
ANCHOR_characters_vitrine_014
ANCHOR_characters_vitrine_015
ANCHOR_characters_vitrine_016
ANCHOR_characters_vitrine_017
ANCHOR_characters_vitrine_018
ANCHOR_characters_vitrine_019
ANCHOR_characters_vitrine_020
ANCHOR_characters_vitrine_021
ANCHOR_characters_vitrine_022
ANCHOR_characters_vitrine_023
ANCHOR_characters_vitrine_024
ANCHOR_characters_vitrine_025
ANCHOR_characters_vitrine_026
ANCHOR_characters_vitrine_027
ANCHOR_characters_vitrine_028
ANCHOR_characters_vitrine_029
ANCHOR_characters_vitrine_030
ANCHOR_characters_vitrine_031
ANCHOR_characters_vitrine_032
ANCHOR_characters_vitrine_033
ANCHOR_characters_vitrine_034
ANCHOR_characters_vitrine_035
ANCHOR_characters_vitrine_036
```

### Heritage

```text
ANCHOR_heritage_archive_001
ANCHOR_heritage_archive_002
ANCHOR_heritage_archive_003
ANCHOR_heritage_archive_004
ANCHOR_heritage_archive_005
ANCHOR_heritage_archive_006
ANCHOR_heritage_person_001
ANCHOR_heritage_person_002
ANCHOR_heritage_person_003
ANCHOR_heritage_person_004
ANCHOR_heritage_person_005
ANCHOR_heritage_person_006
ANCHOR_heritage_person_007
ANCHOR_heritage_person_008
ANCHOR_heritage_person_009
ANCHOR_heritage_person_010
```

### AI Lab

```text
ANCHOR_ai_station_001
ANCHOR_ai_station_002
ANCHOR_ai_station_003
ANCHOR_ai_station_004
ANCHOR_ai_station_005
ANCHOR_ai_station_006
ANCHOR_ai_station_007
ANCHOR_ai_station_008
ANCHOR_ai_station_009
```

## 11. 碰撞与可走区域

### 碰撞策略

- 使用简单 box 代理，不用高模网格参与碰撞。
- 所有碰撞对象命名为 `COLLISION_...`。
- 碰撞对象必须不可见，但保留在 GLB 中供运行时读取。
- 中庭水镜面是低矮不可穿越体块，避免玩家踩进视觉中心。
- 动态内容面板不做碰撞墙，只通过交互半径触发。

### 可走宽度

- 主环路最窄处：4.2m。
- 展湾入口：3.6m 以上。
- 中庭环路：5.2m 以上。
- 动态面板前停留距离：2.2m 至 4.5m。

## 12. 性能预算

V1 是主展馆入口，应保持轻量。

### 建议指标

- GLB：小于 45MB。
- 可见 mesh：小于 700 个。
- 材质：小于 45 个。
- 单张纹理：不超过 2048。
- 程序化展面优先，真实内容由后端动态加载。
- 不在 GLB 中内嵌大型视频。

### 建模策略

- 建筑体量用低多边形精修倒角。
- 半透影幕可以使用 plane 加材质，不做厚重实体。
- 重复元素使用脚本生成，但最终命名清晰。
- 细节优先放在视线高度 0.8m 至 3.2m。

## 13. 首轮建模任务拆分

### Phase 1 - 空间骨架

- 空场景初始化。
- 建立地面、入馆压缩段、中庭、六个展湾体量。
- 放置 `SPAWN_`、`NAV_`、`ZONE_`、`COLLISION_`。
- 导出 GLB 并验证 `/gallery` 能加载。

### Phase 2 - 展陈语言

- 加入纸幕、剪影层、地形图台、工序台、角色谱系林。
- 放置完整 `ANCHOR_`。
- 验证动态内容无 missing slot warning。

### Phase 3 - 灯光与材质

- 建立纸光、低位导向光、数字边缘光。
- 加程序化材质。
- 输出 Blender 快照。

### Phase 4 - 接入与验收

- 更新 `galleryLayout.js` 指向新 V1。
- 执行 `npm run build`。
- 在 `/gallery` 检查加载、移动、交互、ESC、控制台错误。

## 14. 验收标准

新 V1 合格条件：

1. 从空 Blender 场景生成，无旧 source blend。
2. 构建脚本不 import 旧 `build_v*.py`。
3. GLB 命名使用 `cloud-shadow-main-gallery-v1`。
4. 对象命名使用 `V1_` 或运行时语义节点。
5. 没有论坛、旧展柜队列、旧长轴侧厅布局。
6. `/gallery` 可加载新模型。
7. 所有 `ZONE_` 能触发后端内容懒加载。
8. 所有 `ANCHOR_` 与当前前端 slot 清单匹配。
9. 玩家出生点、移动、碰撞、交互正常。
10. 控制台没有新增 error。
11. 视觉上明确是当代东方皮影数字文博馆，而不是旧馆翻修。

## 15. 设计一句话

新 V1 是一座围绕“影云中庭”展开的当代东方皮影数字文博馆：它用半透纸幕、剪影层、低矮地景和克制数字光构建可回游主展馆，并通过标准 GLB 节点接入 Three.js `/gallery` 的动态内容系统。
