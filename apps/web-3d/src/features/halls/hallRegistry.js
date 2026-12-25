import { defineAsyncComponent, markRaw } from 'vue'
import HallPlaceholder from './HallPlaceholder.vue'
import { sectionMap } from '../../config/experienceSections'

const RegionsHall = defineAsyncComponent(() => import('./regions/RegionsHall.vue'))
const CraftHall = defineAsyncComponent(() => import('./craft/CraftHall.vue'))
const CharactersHall = defineAsyncComponent(() => import('./characters/CharactersHall.vue'))
const OriginHall = defineAsyncComponent(() => import('./origin/OriginHall.vue'))
const HeritageHall = defineAsyncComponent(() => import('./heritage/HeritageHall.vue'))
const AiLabHall = defineAsyncComponent(() => import('./ai-lab/AiLabHall.vue'))

const createHall = ({ id, apiModule, description, component = HallPlaceholder }) => {
  const section = sectionMap[id]
  return {
    id,
    title: section?.title || id,
    route: `/halls/${id}`,
    status: section?.contentStatus || 'planned',
    apiModule,
    entrySectionId: id,
    component: markRaw(component),
    description: description || section?.summary || ''
  }
}

export const hallRegistry = [
  createHall({
    id: 'origin',
    apiModule: 'history',
    component: OriginHall,
    description: '起源、发展脉络与戏台形态的独立展厅。'
  }),
  createHall({
    id: 'regions',
    apiModule: 'region',
    component: RegionsHall,
    description: '地域流派、地方唱腔与省份资料的独立展厅。'
  }),
  createHall({
    id: 'craft',
    apiModule: 'craft',
    component: CraftHall,
    description: '制皮、雕刻、敷彩、装订和操演流程的独立展厅。'
  }),
  createHall({
    id: 'characters',
    apiModule: 'catalog',
    component: CharactersHall,
    description: '角色、道具、动物和布景图鉴的独立展厅。'
  }),
  createHall({
    id: 'heritage',
    apiModule: 'school',
    component: HeritageHall,
    description: '传承人物、非遗保护和当代传播案例的独立展厅。'
  }),
  createHall({
    id: 'ai-lab',
    apiModule: 'ai',
    component: AiLabHall,
    description: 'AI 对话、生图和共创结果展示的独立展厅。'
  })
]

export const hallMap = Object.fromEntries(hallRegistry.map((hall) => [hall.id, hall]))

export function getHallById(hallId) {
  return hallMap[String(hallId || '')] || null
}

export function isKnownHall(hallId) {
  return Boolean(getHallById(hallId))
}
