import { useDocumentTitle } from '../../hooks/useDocumentTitle'

const content = {
  privacy: { title: 'Internal 隐私说明', eyebrow: 'PRIVACY / INTERNAL', intro: '本说明只覆盖当前 Internal 里程碑，不代表 Public 版本最终文本。', sections: [['我们处理什么', '邮箱、密码摘要、昵称、同意记录、设备会话与必要的安全日志。密码使用 Argon2id 保存，Refresh Token 仅保存 SHA-256 摘要。'], ['令牌与 Cookie', 'Access Token 只保存在页面内存；Refresh Session 使用 HttpOnly、SameSite=Lax Cookie。local 环境不强制 Secure，Preview 与 Public 环境强制 Secure。'], ['本地验证邮件', 'local 开发适配器把一次性验证消息写入 services/backend/.local/mailbox。令牌不会写入普通运行日志。'], ['内容权限', '匿名只能读取 Public 投影。Internal 内容需要环境允许预览，同时账号具备 content.read.internal 权限。']] },
  terms: { title: 'Internal 使用条款', eyebrow: 'TERMS / INTERNAL', intro: '当前版本用于团队开发、内容核验与比赛里程碑演示，不构成公开服务承诺。', sections: [['账号使用', '不得共享 editor 或 reviewer 会话，不得尝试提升自身角色或绕过 Internal 权限。'], ['文化内容', 'Internal 条目可能仍处于草稿、待考或权利核验阶段，不得脱离来源与许可状态对外发布。'], ['素材使用', '素材交付受可见范围与权利状态约束。下载或访问能力不等于获得再发布授权。'], ['版本范围', '微信登录、找回密码、社区、角色创作与视频创作尚未包含在本里程碑。']] },
} as const

export function LegalPage({ type }: { type: keyof typeof content }) {
  const page = content[type]
  useDocumentTitle(page.title)
  return <article className="legal-page"><header><p className="page-eyebrow">{page.eyebrow}</p><h1>{page.title}</h1><p>{page.intro}</p><small>版本：2026-07-31</small></header>{page.sections.map(([title, body]) => <section key={title}><h2>{title}</h2><p>{body}</p></section>)}</article>
}
