export const motionChapters = [
  {
    id: 'loading',
    label: 'Loading',
    scrollRange: [0, 0],
    purpose: '黑场数字粒子和量化加载，只负责第一眼记忆点。',
    owns: ['LoadingLayer']
  },
  {
    id: 'intro',
    label: 'Intro Transition',
    scrollRange: [0, 0.12],
    purpose: '加载结束后的圆环辐射开场，让空间渐入而不是突然出现。',
    owns: ['IntroTransition', 'WorldIntro']
  },
  {
    id: 'descent',
    label: 'Vertical Descent',
    scrollRange: [0.12, 0.42],
    purpose: '纵向下潜，只建立深度、光柱、粒子和背景层，不展示入口卡片。',
    owns: ['ScrollWorld']
  },
  {
    id: 'archive-cylinder',
    label: 'Archive Cylinder',
    scrollRange: [0.42, 0.76],
    purpose: '内容入口卡片从柱后出现，逆时针绕柱进入视角中心。',
    owns: ['CardCylinder', 'EntryMenu']
  },
  {
    id: 'interactive-field',
    label: 'Interactive Field',
    scrollRange: [0.76, 1],
    purpose: '下探到交互实验区，承接后续更复杂交互。',
    owns: ['InteractiveField']
  }
]

export function getChapterByProgress(progress) {
  return motionChapters.find(({ scrollRange }) => {
    const [start, end] = scrollRange
    return progress >= start && progress <= end
  })
}
