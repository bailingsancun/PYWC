import Tooltip from '@mui/material/Tooltip'
import { ArrowLeft, ExternalLink, Layers3 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import type { CulturalEntity } from '../../api/request'
import { AuthenticatedImage } from '../../components/AuthenticatedImage'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'

type Props = {
  entity: CulturalEntity
}

export function CraftDetailView({ entity }: Props) {
  const steps = entity.details.craft?.steps ?? []
  const [activeStepIndex, setActiveStepIndex] = useState(0)
  const activeStep = steps[activeStepIndex]
  const activeMediaIndex = entity.media.length
    ? Math.min(activeStepIndex, entity.media.length - 1)
    : -1
  const activeMedia = activeMediaIndex >= 0 ? entity.media[activeMediaIndex] : undefined
  const processSummary = steps.length
    ? `按现有本地资料整理，当前从${steps[0]?.name}到${steps[steps.length - 1]?.name}登记为 ${steps.length} 道连续工序。`
    : entity.summary ?? '该工艺流程暂无已核验摘要。'

  useDocumentTitle(`${entity.name} · 制作工艺`)
  useEffect(() => setActiveStepIndex(0), [entity.id])

  return (
    <div className="craft-detail">
      <Link className="archive-back" to="/explore/craft"><ArrowLeft size={18} /> 返回制作工艺</Link>

      <header className="craft-detail__hero">
        <div>
          <p className="page-eyebrow">CRAFT DOSSIER / ORDERED PROCESS</p>
          <h1>{entity.name}</h1>
          <p>{processSummary}</p>
        </div>
        <div className="craft-detail__hero-meta">
          <Layers3 size={20} aria-hidden="true" />
          <strong>{steps.length}</strong>
          <span>道已登记工序</span>
        </div>
      </header>

      {steps.length ? (
        <section className="craft-detail__workspace" aria-label="工序讲解">
          <aside className="craft-detail__rail">
            <p className="page-eyebrow">PROCESS INDEX</p>
            <h2>依次看懂每道工序</h2>
            <p>选择工序只更新右侧讲解，不改变当前阅读位置。</p>
            <nav aria-label="选择工序">
              {steps.map((step, index) => (
                <button
                  key={`${step.order}-${step.name}`}
                  type="button"
                  aria-current={activeStepIndex === index ? 'step' : undefined}
                  onClick={() => setActiveStepIndex(index)}
                >
                  <span>{String(step.order).padStart(2, '0')}</span>
                  <strong>{step.name}</strong>
                </button>
              ))}
            </nav>
          </aside>

          <div className="craft-detail__observation">
            <div className="craft-detail__media">
              <div className="craft-detail__media-stage">
                {entity.media.length ? entity.media.map((media, index) => {
                  const active = index === activeMediaIndex
                  return (
                    <div
                      className="craft-detail__media-layer"
                      data-active={active || undefined}
                      aria-hidden={!active}
                      key={`${media.assetId}-${media.profileCode}`}
                    >
                      <AuthenticatedImage
                        assetId={media.assetId}
                        profileCode={media.profileCode}
                        alt={media.altText}
                      />
                    </div>
                  )
                }) : (
                  <div className="entity-media--missing">当前工序暂无影像资料</div>
                )}
              </div>
              <div className="craft-detail__media-meta">
                <span>STEP {String(activeStep?.order ?? activeStepIndex + 1).padStart(2, '0')}</span>
                <p>{activeMedia?.caption ?? activeMedia?.altText ?? '工序影像说明待补充'}</p>
              </div>
            </div>

            <article className="craft-detail__copy">
              <p className="page-eyebrow">ACTIVE PROCESS</p>
              <span className="craft-detail__step-number" aria-hidden="true">{String(activeStep?.order ?? activeStepIndex + 1).padStart(2, '0')}</span>
              <h2>{activeStep?.name}</h2>
              <p>{activeStep?.description ?? '该工序说明尚未核验。'}</p>
              <div className="craft-detail__progress">
                <span>{activeStepIndex + 1} / {steps.length}</span>
                <progress value={activeStepIndex + 1} max={steps.length} aria-label="工序阅读进度" />
              </div>
              <div className="craft-detail__controls">
                <button type="button" disabled={activeStepIndex === 0} onClick={() => setActiveStepIndex((index) => Math.max(0, index - 1))}>上一工序</button>
                <button type="button" disabled={activeStepIndex === steps.length - 1} onClick={() => setActiveStepIndex((index) => Math.min(steps.length - 1, index + 1))}>下一工序</button>
              </div>
            </article>
          </div>
        </section>
      ) : (
        <p className="missing-copy">当前档案尚未登记可切换的工序。</p>
      )}

      <section className="craft-detail__sources" aria-labelledby="craft-detail-sources-title">
        <div className="section-heading">
          <p className="page-eyebrow">SOURCES / RECORDS</p>
          <h2 id="craft-detail-sources-title">流程依据与来源</h2>
        </div>
        {entity.sources.length ? (
          <div className="source-list">
            {entity.sources.map((source, index) => (
              <article key={source.id}>
                <span>{String(index + 1).padStart(2, '0')}</span>
                <div>
                  <h3>{source.title}</h3>
                  <p>{[source.publisher, source.type, source.locator].filter(Boolean).join(' · ')}</p>
                  <small>{source.licenseText ?? '许可说明缺失'} · {source.verificationStatus}</small>
                </div>
                {source.url && (
                  <Tooltip title="打开来源">
                    <a href={source.url} target="_blank" rel="noreferrer" aria-label={`打开来源：${source.title}`}><ExternalLink size={19} /></a>
                  </Tooltip>
                )}
              </article>
            ))}
          </div>
        ) : <p className="missing-copy">当前流程尚无来源记录。</p>}
      </section>
    </div>
  )
}
