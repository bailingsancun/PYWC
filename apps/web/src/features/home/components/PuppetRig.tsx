type PuppetRigProps = {
  className?: string
  mode?: 'whole' | 'articulated'
  alt?: string
  decorative?: boolean
  showRods?: boolean
}

const source = '/media/home/core-puppet.png'

export function PuppetRig({
  className = '',
  mode = 'whole',
  alt = '大都会艺术博物馆收藏的十九世纪中国武将影偶',
  decorative = false,
  showRods = true,
}: PuppetRigProps) {
  const accessibility = decorative
    ? { 'aria-hidden': true as const }
    : { role: 'img', 'aria-label': alt }

  return (
    <div
      className={`puppet-rig puppet-rig--${mode} ${className}`.trim()}
      data-puppet-rig
      {...accessibility}
    >
      {mode === 'whole' ? (
        <img className="puppet-rig__whole" src={source} alt="" draggable="false" />
      ) : (
        <div className="puppet-rig__parts" aria-hidden="true">
          <img className="puppet-rig__part puppet-rig__part--body" data-puppet-part="body" src={source} alt="" draggable="false" />
          <img className="puppet-rig__part puppet-rig__part--head" data-puppet-part="head" src={source} alt="" draggable="false" />
          <img className="puppet-rig__part puppet-rig__part--left-arm" data-puppet-part="left-arm" src={source} alt="" draggable="false" />
          <img className="puppet-rig__part puppet-rig__part--right-arm" data-puppet-part="right-arm" src={source} alt="" draggable="false" />
        </div>
      )}

      {showRods && (
        <div className="puppet-rig__rods" aria-hidden="true">
          <i data-puppet-rod="left" />
          <i data-puppet-rod="right" />
        </div>
      )}

      {mode === 'articulated' && (
        <div className="puppet-rig__joints" aria-hidden="true">
          <i data-rig-node="neck" />
          <i data-rig-node="left-shoulder" />
          <i data-rig-node="right-shoulder" />
          <i data-rig-node="hip" />
        </div>
      )}
    </div>
  )
}
