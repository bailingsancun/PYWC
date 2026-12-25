# 功能模块目录

`features` 用于承载后续真实内容模块。当前阶段先不写业务页面，只约定边界：

- `origin`：光影源流，承接历史、起源、发展脉络。
- `regions`：地域流派，承接地图、省份、流派详情。
- `craft`：工艺造物，承接流程、材料、步骤拆解。
- `characters`：角色图鉴，承接角色、道具、布景图库。
- `heritage`：传承档案，承接人物、非遗保护、案例。
- `ai-lab`：AI 共创，承接对话、生图、作品展示。

入口数据先由 `src/config/experienceSections.js` 统一驱动。新增模块时，先加配置，再建 feature。
