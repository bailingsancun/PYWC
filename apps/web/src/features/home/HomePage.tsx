import { SiteHeader } from '../../components/SiteHeader'
import '../../styles/home.css'
import { ClosingCta } from './components/ClosingCta'
import { CommunityConvergence } from './components/CommunityConvergence'
import { CreationScroll } from './components/CreationScroll'
import { CultureExploration } from './components/CultureExploration'
import { EcosystemReveal } from './components/EcosystemReveal'
import { ParallaxHero } from './components/ParallaxHero'
import { StoryTimeline } from './components/StoryTimeline'
import { StoryProgress } from './components/StoryProgress'
import { TraditionBridge } from './components/TraditionBridge'
import { imageCredits } from './homeContent'
import { Link } from 'react-router-dom'

export function HomePage() {
  return (
    <div className="site-shell">
      <a className="skip-link" href="#main-content">跳到主要内容</a>
      <SiteHeader />
      <StoryProgress />

      <main id="main-content">
        <ParallaxHero />
        <TraditionBridge />
        <CultureExploration />
        <CreationScroll />
        <StoryTimeline />
        <CommunityConvergence />
        <EcosystemReveal />
        <ClosingCta />
      </main>

      <footer className="site-footer">
        <div className="content-boundary site-footer__top">
          <div>
            <a className="brand brand--footer" href="#top">
              <img className="brand__mark" src="/media/home/brand-icon.png" alt="" aria-hidden="true" />
              <span className="brand__name">云上皮影</span>
            </a>
            <p>纸上观影，幕中入戏。</p>
          </div>
          <nav aria-label="页脚导航">
            <a href="#mission">平台理念</a>
            <Link to="/explore">文化探索</Link>
            <a href="#create">角色创作</a>
            <a href="#community">创作社区</a>
          </nav>
        </div>
        <div className="content-boundary site-footer__bottom">
          <p>内部开发预览。正式公开前将通过内容发布与权利完整性检查。</p>
          <details>
            <summary>本页图片来源与许可</summary>
            <ul>
              {imageCredits.map((credit) => (
                <li key={credit.label}>
                  <a href={credit.href} target="_blank" rel="noreferrer">{credit.label}</a>
                  <span>{credit.author} · {credit.license}</span>
                </li>
              ))}
            </ul>
          </details>
        </div>
      </footer>
    </div>
  )
}
