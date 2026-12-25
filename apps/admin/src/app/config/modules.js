import {
  Collection,
  DataBoard,
  Files,
  Film,
  Grid,
  Histogram,
  Location,
  Notebook,
  Picture,
  Reading,
  Tickets
} from '@element-plus/icons-vue'

const status01 = [
  { label: '启用', value: 1 },
  { label: '禁用', value: 0 }
]

const publishStatus = [
  { label: '草稿', value: 'draft' },
  { label: '已发布', value: 'published' },
  { label: '已归档', value: 'archived' }
]

const regionTypes = [
  { label: '国家', value: 'country' },
  { label: '省', value: 'province' },
  { label: '直辖市', value: 'municipality' },
  { label: '自治区', value: 'autonomous_region' },
  { label: '特别行政区', value: 'special_admin_region' },
  { label: '城市', value: 'city' },
  { label: '县区', value: 'county' },
  { label: '其他', value: 'other' }
]

const contentTypes = [
  { label: '皮影类别', value: 'puppet_category' },
  { label: '文章', value: 'article' },
  { label: '资讯', value: 'news' },
  { label: '页面', value: 'page' },
  { label: '每日一赏', value: 'daily' },
  { label: '展览笔记', value: 'exhibition_note' },
  { label: '其他', value: 'other' }
]

const mediaTypes = [
  { label: '图片', value: 'image' },
  { label: '视频', value: 'video' },
  { label: '音频', value: 'audio' },
  { label: '文档', value: 'document' },
  { label: '界面资源', value: 'ui_asset' },
  { label: '其他', value: 'other' }
]

export const navGroups = [
  {
    title: '概览',
    items: [
      { path: '/dashboard', label: '仪表盘', icon: Histogram }
    ]
  },
  {
    title: '资源',
    items: [
      { path: '/media', label: '媒体库', icon: Picture }
    ]
  },
  {
    title: '核心内容',
    items: [
      { path: '/gallery-curation', label: '展馆策展', icon: DataBoard },
      { path: '/quiz', label: '题库管理', icon: Tickets },
      { path: '/daily', label: '每日一赏', icon: Collection },
      { path: '/interaction', label: '互动素材', icon: Grid },
      { path: '/history', label: '历史时间轴', icon: Reading },
      { path: '/craft', label: '制作工艺', icon: Film }
    ]
  },
  {
    title: '档案',
    items: [
      { path: '/schools', label: '影系管理', icon: Notebook },
      { path: '/regions', label: '地域管理', icon: Location },
      { path: '/region-profiles', label: '地域档案', icon: Files },
      { path: '/content-items', label: '内容条目', icon: Collection }
    ]
  },
  {
    title: '审计',
    items: [
      { path: '/operation-logs', label: '操作日志', icon: Files }
    ]
  }
]

const imageColumn = key => ({ prop: key, label: '图片', type: 'image', width: 84 })
const statusColumn = (prop = 'isActive') => ({ prop, label: '状态', type: 'status', width: 90 })

export const moduleConfigs = {
  quiz: {
    title: '题库管理',
    endpoint: '/admin/quiz/questions',
    rowKey: 'id',
    columns: [
      { prop: 'id', label: 'ID', width: 80 },
      { prop: 'questionText', label: '题目', minWidth: 260 },
      { prop: 'category', label: '分类', width: 120 },
      { prop: 'difficulty', label: '难度', width: 90 },
      statusColumn()
    ],
    filters: [
      { key: 'category', label: '分类', placeholder: '全部分类' },
      { key: 'status', label: '状态', type: 'select', options: status01 }
    ],
    fields: [
      { key: 'questionText', label: '题目', type: 'textarea', required: true, span: 2 },
      { key: 'optionA', label: '选项 A', required: true },
      { key: 'optionB', label: '选项 B', required: true },
      { key: 'optionC', label: '选项 C', required: true },
      { key: 'optionD', label: '选项 D', required: true },
      { key: 'correctAnswer', label: '正确选项', type: 'select', options: ['A', 'B', 'C', 'D'].map(value => ({ label: value, value })), required: true },
      { key: 'difficulty', label: '难度', type: 'number' },
      { key: 'category', label: '分类' },
      { key: 'isActive', label: '状态', type: 'select', options: status01 },
      { key: 'explanation', label: '解析', type: 'textarea', span: 2 }
    ],
    defaults: { difficulty: 1, category: 'general', isActive: 1, correctAnswer: 'A' }
  },
  daily: {
    title: '每日一赏',
    endpoint: '/admin/daily-appreciations',
    columns: [
      { prop: 'id', label: 'ID', width: 80 },
      imageColumn('imageFullUrl'),
      { prop: 'title', label: '标题', minWidth: 180 },
      { prop: 'region', label: '地区', width: 120 },
      { prop: 'category', label: '分类', width: 140 },
      { prop: 'sortOrder', label: '排序', width: 90 },
      statusColumn()
    ],
    filters: [
      { key: 'category', label: '分类' },
      { key: 'status', label: '状态', type: 'select', options: status01 }
    ],
    fields: [
      { key: 'title', label: '标题', required: true },
      { key: 'region', label: '地区' },
      { key: 'tag', label: '标签' },
      { key: 'category', label: '分类' },
      { key: 'mediaId', label: '图片资源', type: 'media', mediaType: 'image', urlKey: 'imageUrl', previewUrlKey: 'imageFullUrl', span: 2 },
      { key: 'imageUrl', label: '备用图片地址', span: 2 },
      { key: 'sortOrder', label: '排序', type: 'number' },
      { key: 'isActive', label: '状态', type: 'select', options: status01 },
      { key: 'description', label: '赏析描述', type: 'textarea', required: true, span: 2 }
    ],
    defaults: { category: 'region_shadow', tag: '地域皮影', isActive: 1, sortOrder: 0 }
  },
  interaction: {
    title: '互动素材',
    endpoint: '/admin/interactive-materials',
    columns: [
      { prop: 'id', label: 'ID', width: 80 },
      imageColumn('imageFullUrl'),
      { prop: 'name', label: '名称', minWidth: 160 },
      { prop: 'category', label: '分类', width: 120 },
      { prop: 'sortOrder', label: '排序', width: 90 },
      statusColumn()
    ],
    filters: [
      { key: 'category', label: '分类' },
      { key: 'status', label: '状态', type: 'select', options: status01 }
    ],
    fields: [
      { key: 'name', label: '名称', required: true },
      { key: 'category', label: '分类' },
      { key: 'mediaId', label: '图片资源', type: 'media', mediaType: 'image', urlKey: 'imageUrl', previewUrlKey: 'imageFullUrl', span: 2 },
      { key: 'imageUrl', label: '备用图片地址', span: 2 },
      { key: 'sortOrder', label: '排序', type: 'number' },
      { key: 'isActive', label: '状态', type: 'select', options: status01 },
      { key: 'description', label: '描述', type: 'textarea', span: 2 }
    ],
    defaults: { category: 'character', isActive: 1, sortOrder: 0 }
  },
  history: {
    title: '历史时间轴',
    endpoint: '/admin/history/timeline',
    columns: [
      { prop: 'id', label: 'ID', width: 80 },
      imageColumn('imageFullUrl'),
      { prop: 'eraName', label: '时期', width: 130 },
      { prop: 'eraTitle', label: '标题', minWidth: 180 },
      { prop: 'timeRange', label: '时间范围', width: 140 },
      { prop: 'sortOrder', label: '排序', width: 90 },
      statusColumn()
    ],
    filters: [{ key: 'status', label: '状态', type: 'select', options: status01 }],
    fields: [
      { key: 'eraName', label: '时期名称', required: true },
      { key: 'eraTitle', label: '时期标题', required: true },
      { key: 'timeRange', label: '时间范围' },
      { key: 'mediaId', label: '图片资源', type: 'media', mediaType: 'image', urlKey: 'imageUrl', previewUrlKey: 'imageFullUrl', span: 2 },
      { key: 'imageUrl', label: '备用图片地址', span: 2 },
      { key: 'sortOrder', label: '排序', type: 'number' },
      { key: 'isActive', label: '状态', type: 'select', options: status01 },
      { key: 'detailContent', label: '历史内容', type: 'textarea', required: true, span: 2 }
    ],
    defaults: { isActive: 1, sortOrder: 0 }
  },
  craft: {
    title: '制作工艺',
    endpoint: '/admin/craft-process/steps',
    columns: [
      { prop: 'id', label: 'ID', width: 80 },
      imageColumn('imageFullUrl'),
      { prop: 'stepSort', label: '步骤', width: 90 },
      { prop: 'title', label: '标题', minWidth: 160 },
      { prop: 'subtitle', label: '副标题', minWidth: 160 },
      statusColumn()
    ],
    filters: [{ key: 'status', label: '状态', type: 'select', options: status01 }],
    fields: [
      { key: 'stepSort', label: '步骤序号', type: 'number' },
      { key: 'title', label: '标题', required: true },
      { key: 'subtitle', label: '副标题' },
      { key: 'mediaId', label: '图片资源', type: 'media', mediaType: 'image', urlKey: 'imageUrl', previewUrlKey: 'imageFullUrl', span: 2 },
      { key: 'imageUrl', label: '备用图片地址', span: 2 },
      { key: 'isActive', label: '状态', type: 'select', options: status01 },
      { key: 'summary', label: '摘要', type: 'textarea', required: true, span: 2 },
      { key: 'detailsContent', label: '详情', type: 'textarea', span: 2 }
    ],
    defaults: { isActive: 1, stepSort: 0 }
  },
  schools: {
    title: '影系管理',
    endpoint: '/admin/schools',
    columns: [
      { prop: 'id', label: 'ID', width: 80 },
      { prop: 'code', label: '编码', width: 140 },
      { prop: 'name', label: '名称', minWidth: 160 },
      { prop: 'summary', label: '摘要', minWidth: 240 },
      { prop: 'sortOrder', label: '排序', width: 90 },
      statusColumn('status')
    ],
    filters: [{ key: 'status', label: '状态', type: 'select', options: status01 }],
    fields: [
      { key: 'code', label: '编码', required: true },
      { key: 'name', label: '名称', required: true },
      { key: 'coverMediaId', label: '封面媒体', type: 'media', mediaType: 'image', previewUrlKey: 'coverFullUrl', span: 2 },
      { key: 'sortOrder', label: '排序', type: 'number' },
      { key: 'status', label: '状态', type: 'select', options: status01 },
      { key: 'summary', label: '摘要', type: 'textarea', span: 2 },
      { key: 'description', label: '描述', type: 'textarea', span: 2 }
    ],
    defaults: { status: 1, sortOrder: 0 }
  },
  regions: {
    title: '地域管理',
    endpoint: '/admin/regions',
    columns: [
      { prop: 'id', label: 'ID', width: 80 },
      { prop: 'code', label: '编码', width: 140 },
      { prop: 'name', label: '名称', minWidth: 140 },
      { prop: 'shortName', label: '简称', width: 110 },
      { prop: 'regionType', label: '类型', width: 160 },
      { prop: 'sortOrder', label: '排序', width: 90 },
      statusColumn('status')
    ],
    filters: [
      { key: 'regionType', label: '地域类型' },
      { key: 'status', label: '状态', type: 'select', options: status01 }
    ],
    fields: [
      { key: 'code', label: '编码', required: true },
      { key: 'name', label: '名称', required: true },
      { key: 'shortName', label: '简称' },
      { key: 'regionType', label: '类型', type: 'select', options: regionTypes },
      { key: 'parentId', label: '父级地域', type: 'reference', endpoint: '/admin/regions', labelField: 'name', secondaryField: 'code', valueField: 'id' },
      { key: 'levelDepth', label: '层级', type: 'number' },
      { key: 'sortOrder', label: '排序', type: 'number' },
      { key: 'status', label: '状态', type: 'select', options: status01 }
    ],
    defaults: { regionType: 'province', levelDepth: 1, status: 1, sortOrder: 0 }
  },
  regionProfiles: {
    title: '地域档案',
    endpoint: '/admin/region-profiles',
    columns: [
      { prop: 'id', label: 'ID', width: 80 },
      { prop: 'regionName', label: '地域', width: 130 },
      { prop: 'schoolName', label: '影系', width: 150 },
      { prop: 'title', label: '标题', minWidth: 180 },
      { prop: 'heritageLevel', label: '非遗级别', width: 130 },
      { prop: 'status', label: '状态', type: 'enumStatus', width: 100 }
    ],
    filters: [{ key: 'status', label: '状态', type: 'select', options: publishStatus }],
    fields: [
      { key: 'schoolId', label: '影系', type: 'reference', endpoint: '/admin/schools', labelField: 'name', secondaryField: 'code', valueField: 'id', required: true },
      { key: 'regionId', label: '地域', type: 'reference', endpoint: '/admin/regions', labelField: 'name', secondaryField: 'code', valueField: 'id', required: true },
      { key: 'title', label: '标题' },
      { key: 'heritageLevel', label: '非遗级别' },
      { key: 'popularAreas', label: '流行地区', span: 2 },
      { key: 'summary', label: '摘要', type: 'textarea', span: 2 },
      { key: 'featureStyling', label: '造型特色', type: 'textarea', span: 2 },
      { key: 'featureColoring', label: '色彩特色', type: 'textarea', span: 2 },
      { key: 'featureSinging', label: '唱腔特色', type: 'textarea', span: 2 },
      { key: 'representativePlays', label: '代表剧目', type: 'textarea', span: 2 },
      { key: 'detailContent', label: '详情内容', type: 'textarea', span: 2 },
      { key: 'sourceNote', label: '来源说明', span: 2 },
      { key: 'status', label: '状态', type: 'select', options: publishStatus },
      { key: 'sortOrder', label: '排序', type: 'number' }
    ],
    mediaRelation: true,
    defaults: { status: 'published', sortOrder: 0 }
  },
  contentItems: {
    title: '内容条目',
    endpoint: '/admin/content/items',
    columns: [
      { prop: 'id', label: 'ID', width: 80 },
      { prop: 'contentType', label: '类型', width: 140 },
      { prop: 'title', label: '标题', minWidth: 180 },
      { prop: 'summary', label: '摘要', minWidth: 240 },
      { prop: 'status', label: '状态', type: 'enumStatus', width: 100 },
      { prop: 'sortOrder', label: '排序', width: 90 }
    ],
    filters: [
      { key: 'contentType', label: '内容类型' },
      { key: 'status', label: '状态', type: 'select', options: publishStatus }
    ],
    fields: [
      { key: 'code', label: '编码' },
      { key: 'contentType', label: '类型', type: 'select', options: contentTypes },
      { key: 'title', label: '标题', required: true },
      { key: 'subtitle', label: '副标题' },
      { key: 'coverMediaId', label: '封面媒体', type: 'media', mediaType: 'image', previewUrlKey: 'coverFullUrl', span: 2 },
      { key: 'status', label: '状态', type: 'select', options: publishStatus },
      { key: 'publishTime', label: '发布时间' },
      { key: 'sortOrder', label: '排序', type: 'number' },
      { key: 'summary', label: '摘要', type: 'textarea', span: 2 },
      { key: 'body', label: '正文', type: 'textarea', span: 2 }
    ],
    mediaRelation: true,
    defaults: { contentType: 'puppet_category', status: 'published', sortOrder: 0 }
  }
}

export const moduleRoutes = [
  { path: '/quiz', key: 'quiz' },
  { path: '/daily', key: 'daily' },
  { path: '/interaction', key: 'interaction' },
  { path: '/history', key: 'history' },
  { path: '/craft', key: 'craft' },
  { path: '/schools', key: 'schools' },
  { path: '/regions', key: 'regions' },
  { path: '/region-profiles', key: 'regionProfiles' },
  { path: '/content-items', key: 'contentItems' }
]

export const mediaTypesOptions = mediaTypes
