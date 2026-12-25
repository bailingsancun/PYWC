const STATUS_CONFIG = {
  ready: {
    key: 'ready',
    portalLabel: 'FIELD READY',
    signLabel: '可进入展厅',
    hudClosed: '按 E 点亮入口，门内会显影展厅预览',
    hudOpen: '门已开启，向前靠近预览光幕并按 E 进入；远离会自动收束',
    hudPortal: '对准门内预览光幕，按 E 进入展厅',
    glowScale: 1.18,
    portalIntensity: 1,
    doorOpacity: 1
  },
  developing: {
    key: 'developing',
    portalLabel: 'CALIBRATING',
    signLabel: '原型校准中',
    hudClosed: '按 E 点亮原型入口，查看门内预览光幕',
    hudOpen: '原型入口已展开，靠近预览光幕并按 E 查看展厅',
    hudPortal: '按 E 进入原型展厅',
    glowScale: 0.82,
    portalIntensity: 0.74,
    doorOpacity: 0.82
  },
  planned: {
    key: 'planned',
    portalLabel: 'HALL STANDBY',
    signLabel: '规划光幕',
    hudClosed: '按 E 点亮规划入口，查看待机预览',
    hudOpen: '规划入口已展开，按 E 查看待机光幕',
    hudPortal: '按 E 查看规划光幕',
    glowScale: 0.56,
    portalIntensity: 0.56,
    doorOpacity: 0.68
  }
}

export function getExhibitStatus(section = {}) {
  const rawStatus = String(section.contentStatus || section.status || '').toLowerCase()
  if (section.id === 'regions' || ['ready', 'available', 'online', 'complete', 'completed'].includes(rawStatus)) {
    return STATUS_CONFIG.ready
  }
  if (['developing', 'prototype', 'calibrating', 'building'].includes(rawStatus)) {
    return STATUS_CONFIG.developing
  }
  return STATUS_CONFIG.planned
}
