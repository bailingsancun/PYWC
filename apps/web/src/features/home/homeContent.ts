import {
  BookOpen,
  Box,
  Gamepad2,
  ScanLine,
  Smartphone,
  type LucideIcon,
} from 'lucide-react'

export type CultureChapter = {
  label: string
  title: string
  body: string
  metadata: readonly [string, string][]
}

export const cultureChapters: readonly CultureChapter[] = [
  {
    label: '地域',
    title: '先标记未知，再沿地域线索查证',
    body: '数字档案不替未知信息编造答案。它保留出处、年代与待考字段，让地域知识可以继续被比对。',
    metadata: [
      ['已知', '中国 · 19 世纪'],
      ['待考', '具体地域与流派'],
    ],
  },
  {
    label: '人物',
    title: '从冠饰与衣纹，辨认角色身份',
    body: '一件影偶既是舞台角色，也是工艺档案。名称、年代、收藏机构与编号共同构成它的可信身份。',
    metadata: [
      ['角色', '武将'],
      ['年代', '19 世纪'],
      ['编号', '1982.472.1'],
    ],
  },
  {
    label: '剧目',
    title: '人物进入剧目，关系才开始流动',
    body: '角色、唱词、场次与同台人物彼此连接，让检索不止停在单件藏品，而能继续走向一出完整的戏。',
    metadata: [
      ['关系层', '角色 · 场次 · 同台人物'],
      ['当前状态', '剧目信息待补'],
    ],
  },
  {
    label: '工艺',
    title: '镂刻、敷色与连接，留下手的尺度',
    body: '数字化并不抹平材料细节。部件、连接点与透光纹样被清晰记录，成为阅读和再创作的共同基础。',
    metadata: [
      ['结构线索', '头 · 躯干 · 双臂 · 腿'],
      ['数字用途', '标注 · 拆分 · 动作'],
    ],
  },
]

export const creationSteps = [
  {
    number: '01',
    short: '参考图',
    title: '从可信参考开始',
    body: '选择自有图片或开放许可素材，先确认形象方向与使用边界。',
  },
  {
    number: '02',
    short: '候选',
    title: '比较形象候选',
    body: '在同一视觉方向下比较轮廓与纹样，保留明确的人工选择。',
  },
  {
    number: '03',
    short: '结构拆分',
    title: '整理可动部件',
    body: '将头、躯干与四肢整理为清晰部件，为连接关系做好准备。',
  },
  {
    number: '04',
    short: '基础骨架',
    title: '建立基础连接',
    body: '用示意骨架检查连接点、层级和遮挡，不伪装成尚未接入的真实数据。',
  },
  {
    number: '05',
    short: '动作预览',
    title: '让角色第一次登场',
    body: '以预设动作检查姿态与操演效果，再决定是否进入故事创作。',
  },
] as const

export type EcosystemProduct = {
  title: string
  eyebrow: string
  body: string
  icon: LucideIcon
  signal: string
  image: string
  imageAlt: string
}

export const ecosystemProducts: readonly EcosystemProduct[] = [
  {
    title: '主 Web',
    eyebrow: '阅读与创作',
    body: '完整内容、角色与故事创作、社区和个人资产中心。',
    icon: BookOpen,
    signal: '01 / 阅读',
    image: '/media/home/met-official.webp',
    imageAlt: '中国诙谐官员影偶馆藏图',
  },
  {
    title: '数字展馆',
    eyebrow: '空间观看',
    body: '在主展厅和主题区域观看内容，也陈列自己的数字角色。',
    icon: Box,
    signal: '02 / 展陈',
    image: '/media/home/hero.webp',
    imageAlt: '皮影展陈空间中的人物影偶',
  },
  {
    title: '皮影游戏',
    eyebrow: '探索与收集',
    body: '在 2.5D 箱庭中推进故事，收集剧目角色并解锁演出。',
    icon: Gamepad2,
    signal: '03 / 游玩',
    image: '/media/home/character-haining.webp',
    imageAlt: '海宁皮影角色群像',
  },
  {
    title: '微信小程序',
    eyebrow: '轻量触达',
    body: '随手浏览、答题、收藏、扫码，并分享文化内容。',
    icon: ScanLine,
    signal: '04 / 分享',
    image: '/media/home/performer.webp',
    imageAlt: '年轻操演者展示皮影角色',
  },
  {
    title: '移动 App',
    eyebrow: 'AR 与移动表演',
    body: '把角色放进现实幕布，用触控完成短表演、录制与发布。',
    icon: Smartphone,
    signal: '05 / 操演',
    image: '/media/home/behind-scenes.webp',
    imageAlt: '幕后双手持杆操纵人物皮影',
  },
]

export const storyBeats = [
  { time: '00:00', label: '场景', caption: '幕布亮起，故事从留白开始。' },
  { time: '00:04', label: '角色', caption: '角色进入画面，动作沿时间线展开。' },
  { time: '00:09', label: '对白', caption: '字幕与声音在同一份作品结构中对齐。' },
  { time: '00:14', label: '成片', caption: '预览确认后，再交给视频渲染流程。' },
] as const

export const imageCredits = [
  {
    label: '首屏影偶陈列',
    author: '악준동',
    license: 'CC BY-SA 4.0',
    href: 'https://commons.wikimedia.org/wiki/File:Chinese_shadow_puppetry.jpg',
  },
  {
    label: '中国皮影演出',
    author: 'Pauloleong2002',
    license: 'CC BY-SA 4.0',
    href: 'https://commons.wikimedia.org/wiki/File:Shadow_play_in_China.jpg',
  },
  {
    label: '海宁皮影角色',
    author: '猫猫的日记本',
    license: 'CC BY-SA 4.0',
    href: 'https://commons.wikimedia.org/wiki/File:Characters_of_Haining_Shadow_play_02_2014-08.JPG',
  },
  {
    label: '《鹤与龟》演出',
    author: 'shizhao',
    license: 'CC BY-SA 2.0',
    href: 'https://commons.wikimedia.org/wiki/File:%E7%9A%AE%E5%BD%B1%E6%88%8F%EF%BC%9A%E9%B9%A4%E4%B8%8E%E9%BE%9F_(4708697569).jpg',
  },
  {
    label: '皮影操演者',
    author: 'Jimmie',
    license: 'CC BY 2.0',
    href: 'https://commons.wikimedia.org/wiki/File:Shadow_puppet_performer_(4046540494).jpg',
  },
  {
    label: '幕后操演',
    author: 'Jimmie',
    license: 'CC BY 2.0',
    href: 'https://commons.wikimedia.org/wiki/File:Shadow_puppet_behind_the_scenes_(4046564458).jpg',
  },
  {
    label: '帝王、武将与官员影偶',
    author: 'The Metropolitan Museum of Art',
    license: 'Public Domain / Open Access',
    href: 'https://www.metmuseum.org/art/collection/search?q=shadow%20puppet',
  },
] as const
