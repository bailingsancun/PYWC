export const experienceSections = [
  {
    id: 'origin',
    index: '01',
    title: '光影源流',
    shortTitle: '源流',
    englishTitle: 'Origin Archive',
    summary: '讲清皮影的起源、发展脉络、戏台形态与文化定位。',
    stageRole: 'intro-card',
    asset: '/assets/creative/stage-bg.jpg',
    futureRoute: '/origin',
    contentStatus: 'planned',
    tags: ['起源', '历史', '戏台']
  },
  {
    id: 'regions',
    index: '02',
    title: '地域流派',
    shortTitle: '地域',
    englishTitle: 'Regional Schools',
    summary: '展示不同省份、流派、唱腔与地方皮影风格差异。',
    stageRole: 'map-card',
    asset: '/assets/creative/china-map.png',
    futureRoute: '/regions',
    contentStatus: 'ready',
    tags: ['地图', '流派', '地方']
  },
  {
    id: 'craft',
    index: '03',
    title: '工艺造物',
    shortTitle: '工艺',
    englishTitle: 'Craft Process',
    summary: '展示制皮、描样、雕刻、敷彩、装订、操演等工艺步骤。',
    stageRole: 'process-card',
    asset: '/assets/creative/process-carve.png',
    futureRoute: '/craft',
    contentStatus: 'ready',
    tags: ['雕刻', '材料', '流程']
  },
  {
    id: 'characters',
    index: '04',
    title: '角色图鉴',
    shortTitle: '角色',
    englishTitle: 'Character Gallery',
    summary: '展示生旦净丑、神怪动物、道具布景等皮影造型体系。',
    stageRole: 'catalog-card',
    asset: '/assets/creative/catalog-character.png',
    futureRoute: '/characters',
    contentStatus: 'ready',
    tags: ['角色', '造型', '图鉴']
  },
  {
    id: 'heritage',
    index: '05',
    title: '传承档案',
    shortTitle: '传承',
    englishTitle: 'Living Heritage',
    summary: '展示代表人物、传承谱系、非遗保护与当代传播案例。',
    stageRole: 'timeline-card',
    asset: '/assets/creative/timeline-bg.jpg',
    futureRoute: '/heritage',
    contentStatus: 'planned',
    tags: ['非遗', '人物', '档案']
  },
  {
    id: 'ai-lab',
    index: '06',
    title: 'AI 共创',
    shortTitle: 'AI',
    englishTitle: 'Generative Lab',
    summary: '承接 AI 对话、生图、作品收藏与用户共创结果展示。',
    stageRole: 'ai-card',
    asset: '/assets/creative/catalog-prop.png',
    futureRoute: '/ai-lab',
    contentStatus: 'developing',
    tags: ['AI', '生成', '共创']
  }
]

export const sectionMap = Object.fromEntries(
  experienceSections.map((section) => [section.id, section])
)
