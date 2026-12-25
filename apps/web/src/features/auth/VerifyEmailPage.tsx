import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import { BadgeCheck, CircleAlert } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, problemMessage, renewSession } from '../../api/request'
import { useAuth } from '../../auth/AuthContext'
import { LoadingOrbit } from '../../components/LoadingOrbit'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'

type VerificationState =
  | { status: 'pending' }
  | { status: 'success' }
  | { status: 'error'; message: string }

export function VerifyEmailPage() {
  useDocumentTitle('验证邮箱')
  const { user } = useAuth()
  const [input] = useState(() => verificationInput(window.location.hash))
  const [state, setState] = useState<VerificationState>(() => input
    ? { status: 'pending' }
    : { status: 'error', message: '验证链接缺少必要信息，请重新获取验证邮件。' })
  const started = useRef(false)

  useEffect(() => {
    if (!input || started.current) return
    started.current = true
    window.history.replaceState(null, '', '/verify-email')
    void api.POST('/email-verifications', { body: input })
      .then(async ({ response, error }) => {
        if (!response.ok) throw error
        if (user) await renewSession()
        setState({ status: 'success' })
      })
      .catch((error: unknown) => setState({ status: 'error', message: problemMessage(error, '暂时无法完成邮箱验证') }))
  }, [input, user])

  return (
    <section className="verify-email-page" aria-live="polite">
      {state.status === 'pending' && <LoadingOrbit className="verify-email-page__loader" size="large" decorative={false} label="正在验证邮箱" />}
      {state.status === 'success' ? <BadgeCheck aria-hidden="true" /> : state.status === 'error' ? <CircleAlert aria-hidden="true" /> : null}
      <p className="page-eyebrow">EMAIL VERIFICATION</p>
      <h1>{state.status === 'pending' ? '正在确认你的邮箱' : state.status === 'success' ? '邮箱验证完成' : '验证链接不可用'}</h1>
      {state.status === 'pending' && <p>请稍候，验证通常只需要几秒钟。</p>}
      {state.status === 'success' && <Alert severity="success">邮箱已经与当前账号确认，可以继续使用云上皮影。</Alert>}
      {state.status === 'error' && <Alert severity="error">{state.message}</Alert>}
      {state.status !== 'pending' && <div className="verify-email-page__actions">
        <Button component={Link} to={user ? '/account' : '/auth?mode=login'} variant="contained">{user ? '返回账号' : '前往登录'}</Button>
        <Button component={Link} to="/explore" variant="text">浏览文化档案</Button>
      </div>}
    </section>
  )
}

export function verificationInput(search: string) {
  const parameters = new URLSearchParams(search.replace(/^[?#]/, ''))
  const challengeId = parameters.get('challenge')?.trim() ?? ''
  const token = parameters.get('token')?.trim() ?? ''
  if (!challengeId || token.length < 32) return null
  return { challengeId, token }
}
