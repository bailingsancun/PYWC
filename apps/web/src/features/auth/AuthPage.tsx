import { zodResolver } from '@hookform/resolvers/zod'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import Checkbox from '@mui/material/Checkbox'
import FormControlLabel from '@mui/material/FormControlLabel'
import IconButton from '@mui/material/IconButton'
import TextField from '@mui/material/TextField'
import ToggleButton from '@mui/material/ToggleButton'
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup'
import Tooltip from '@mui/material/Tooltip'
import { Eye, EyeOff, LogIn, UserPlus } from 'lucide-react'
import { type CSSProperties, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { z } from 'zod'
import { problemMessage } from '../../api/request'
import { useAuth } from '../../auth/AuthContext'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { AuthWordmarkMotion } from './AuthWordmarkMotion'

const loginSchema = z.object({
  email: z.email('请输入有效邮箱'),
  password: z.string().min(1, '请输入密码').max(128),
  remember: z.boolean(),
})

const registerSchema = z.object({
  displayName: z.string().trim().min(2, '昵称至少 2 个字符').max(128),
  email: z.email('请输入有效邮箱'),
  password: z.string().min(10, '密码至少 10 个字符').max(128),
  confirmPassword: z.string(),
  accepted: z.boolean().refine(Boolean, '请先阅读并同意 Internal 条款与隐私说明'),
}).refine((value) => value.password === value.confirmPassword, { path: ['confirmPassword'], message: '两次输入的密码不一致' })

type LoginValues = z.infer<typeof loginSchema>
type RegisterValues = z.infer<typeof registerSchema>
type AuthMode = 'login' | 'register'
type FormTransitionPhase = 'idle' | 'leaving' | 'entering'

const FORM_EXIT_DURATION = 120
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'

export function AuthPage() {
  useDocumentTitle('账号入口')
  const [searchParams, setSearchParams] = useSearchParams()
  const [registeredEmail, setRegisteredEmail] = useState<string | null>(null)
  const mode: AuthMode = searchParams.get('mode') === 'register' ? 'register' : 'login'
  const [displayMode, setDisplayMode] = useState<AuthMode>(mode)
  const [transitionPhase, setTransitionPhase] = useState<FormTransitionPhase>('idle')
  const [formHeight, setFormHeight] = useState<number | null>(null)
  const formContentRef = useRef<HTMLDivElement>(null)
  const formRegionRef = useRef<HTMLElement>(null)
  const shouldRestoreFormFocusRef = useRef(false)
  const redirect = safeRedirect(searchParams.get('redirect'))

  useEffect(() => {
    if (mode === displayMode) return
    const reducedMotion = window.matchMedia(REDUCED_MOTION_QUERY).matches
    setTransitionPhase('leaving')
    const timeout = window.setTimeout(() => {
      setDisplayMode(mode)
      setTransitionPhase('entering')
      requestAnimationFrame(() => requestAnimationFrame(() => setTransitionPhase('idle')))
    }, reducedMotion ? 0 : FORM_EXIT_DURATION)
    return () => window.clearTimeout(timeout)
  }, [displayMode, mode])

  useLayoutEffect(() => {
    const content = formContentRef.current
    if (!content) return
    const updateHeight = () => setFormHeight(Math.ceil(content.getBoundingClientRect().height))
    updateHeight()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(updateHeight)
    observer.observe(content)
    return () => observer.disconnect()
  }, [displayMode])

  useEffect(() => {
    if (transitionPhase !== 'idle' || !shouldRestoreFormFocusRef.current) return
    const timeout = window.setTimeout(() => {
      formContentRef.current?.querySelector<HTMLInputElement>('input:not([type="hidden"])')?.focus()
      shouldRestoreFormFocusRef.current = false
    }, 0)
    return () => window.clearTimeout(timeout)
  }, [displayMode, transitionPhase])

  const switchMode = (value: AuthMode | null) => {
    if (!value || value === mode || transitionPhase !== 'idle') return
    shouldRestoreFormFocusRef.current = Boolean(formRegionRef.current?.querySelector('form')?.contains(document.activeElement))
    setRegisteredEmail(null)
    setSearchParams((current) => {
      const next = new URLSearchParams(current)
      next.set('mode', value)
      return next
    })
  }

  const formViewportStyle = formHeight === null
    ? undefined
    : { '--auth-form-height': `${formHeight}px` } as CSSProperties

  return (
    <div className="auth-page">
      <aside className="auth-context">
        <AuthWordmarkMotion className="auth-context__motion" />
        <div className="auth-context__copy">
          <p className="page-eyebrow">YOUR SHADOW STAGE</p>
          <h1>从一方幕布，<br />走进你的创作空间。</h1>
          <p>保存文化收藏、角色草稿与故事工程，让每一次灵感都能继续生长。</p>
          <dl><div><dt>文化收藏</dt><dd>整理你关注的影偶、剧目与地域流派</dd></div><div><dt>角色工程</dt><dd>承接后续角色拆分、动作与版本记录</dd></div><div><dt>故事创作</dt><dd>保存时间线、舞台与视频导出任务</dd></div></dl>
        </div>
      </aside>
      <section ref={formRegionRef} className="auth-form-region" aria-labelledby="auth-title" data-mode={displayMode}>
        <ToggleButtonGroup value={mode} exclusive fullWidth disabled={transitionPhase !== 'idle'} onChange={(_, value: AuthMode | null) => switchMode(value)} aria-label="选择登录或注册">
          <ToggleButton value="login">登录</ToggleButton><ToggleButton value="register">注册</ToggleButton>
        </ToggleButtonGroup>
        <div className="auth-form-viewport" style={formViewportStyle} aria-live="polite">
          <div ref={formContentRef} className="auth-form-transition" data-phase={transitionPhase}>
            {displayMode === 'login'
              ? <LoginForm redirect={redirect} registeredEmail={registeredEmail} />
              : <RegisterForm onRegistered={(email) => { setRegisteredEmail(email); setSearchParams((current) => { const next = new URLSearchParams(current); next.set('mode', 'login'); return next }, { replace: true }) }} />}
          </div>
        </div>
      </section>
    </div>
  )
}

function LoginForm({ redirect, registeredEmail }: { redirect: string; registeredEmail: string | null }) {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [submitError, setSubmitError] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const { register, handleSubmit, control, formState: { errors, isSubmitting } } = useForm<LoginValues>({ resolver: zodResolver(loginSchema), defaultValues: { email: registeredEmail ?? '', password: '', remember: false } })
  return (
    <form onSubmit={handleSubmit(async (values) => { setSubmitError(''); try { await login(values); navigate(redirect, { replace: true }) } catch (error) { setSubmitError(problemMessage(error, '无法登录，请检查邮箱和密码')) } })} noValidate>
      <div className="auth-form__heading"><p className="page-eyebrow">WELCOME BACK</p><h2 id="auth-title">登录云上皮影</h2><p>继续你的收藏、角色与故事工程。</p></div>
      {registeredEmail && <Alert severity="success">账号已创建，验证邮件已发送至 {registeredEmail}。你现在可以登录。</Alert>}
      {submitError && <Alert severity="error">{submitError}</Alert>}
      <TextField label="邮箱" type="email" autoComplete="email" fullWidth error={Boolean(errors.email)} helperText={errors.email?.message} {...register('email')} />
      <TextField label="密码" type={showPassword ? 'text' : 'password'} autoComplete="current-password" fullWidth error={Boolean(errors.password)} helperText={errors.password?.message} {...register('password')} slotProps={{ input: { endAdornment: <Tooltip title={showPassword ? '隐藏密码' : '显示密码'}><IconButton onClick={() => setShowPassword((value) => !value)} edge="end" aria-label={showPassword ? '隐藏密码' : '显示密码'}>{showPassword ? <EyeOff /> : <Eye />}</IconButton></Tooltip> } }} />
      <Controller name="remember" control={control} render={({ field }) => <FormControlLabel control={<Checkbox checked={field.value} onChange={field.onChange} />} label="在这台设备保持登录（30 天）" />} />
      <Button type="submit" variant="contained" size="large" fullWidth disabled={isSubmitting} startIcon={<LogIn size={19} />}>{isSubmitting ? '正在登录' : '登录'}</Button>
    </form>
  )
}

function RegisterForm({ onRegistered }: { onRegistered: (email: string) => void }) {
  const { register: registerUser } = useAuth()
  const [submitError, setSubmitError] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const { register, handleSubmit, control, formState: { errors, isSubmitting } } = useForm<RegisterValues>({ resolver: zodResolver(registerSchema), defaultValues: { displayName: '', email: '', password: '', confirmPassword: '', accepted: false } })
  return (
    <form onSubmit={handleSubmit(async (values) => { setSubmitError(''); try { await registerUser({ email: values.email, password: values.password, displayName: values.displayName, termsAccepted: true, privacyAccepted: true }); onRegistered(values.email.trim().toLowerCase()) } catch (error) { setSubmitError(problemMessage(error, '暂时无法完成注册')) } })} noValidate>
      <div className="auth-form__heading"><p className="page-eyebrow">CREATE ACCOUNT</p><h2 id="auth-title">创建云上皮影账号</h2><p>建立属于你的文化收藏与数字创作空间。</p></div>
      {submitError && <Alert severity="error">{submitError}</Alert>}
      <TextField label="昵称" autoComplete="nickname" fullWidth error={Boolean(errors.displayName)} helperText={errors.displayName?.message} {...register('displayName')} />
      <TextField label="邮箱" type="email" autoComplete="email" fullWidth error={Boolean(errors.email)} helperText={errors.email?.message} {...register('email')} />
      <TextField label="密码" type={showPassword ? 'text' : 'password'} autoComplete="new-password" fullWidth error={Boolean(errors.password)} helperText={errors.password?.message ?? '10–128 个字符'} {...register('password')} slotProps={{ input: { endAdornment: <Tooltip title={showPassword ? '隐藏密码' : '显示密码'}><IconButton onClick={() => setShowPassword((value) => !value)} edge="end" aria-label={showPassword ? '隐藏密码' : '显示密码'}>{showPassword ? <EyeOff /> : <Eye />}</IconButton></Tooltip> } }} />
      <TextField label="确认密码" type={showPassword ? 'text' : 'password'} autoComplete="new-password" fullWidth error={Boolean(errors.confirmPassword)} helperText={errors.confirmPassword?.message} {...register('confirmPassword')} />
      <Controller name="accepted" control={control} render={({ field }) => <FormControlLabel control={<Checkbox checked={field.value} onChange={field.onChange} />} label={<span>我已阅读并同意 <Link to="/terms">使用条款</Link> 与 <Link to="/privacy">隐私说明</Link></span>} />} />
      {errors.accepted && <span className="field-error">{errors.accepted.message}</span>}
      <Button type="submit" variant="contained" size="large" fullWidth disabled={isSubmitting} startIcon={<UserPlus size={19} />}>{isSubmitting ? '正在创建' : '创建账号'}</Button>
    </form>
  )
}

export function safeRedirect(value: string | null) {
  if (!value || !value.startsWith('/') || value.startsWith('//')) return '/account'
  return value
}
