import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import Chip from '@mui/material/Chip'
import CircularProgress from '@mui/material/CircularProgress'
import FormControlLabel from '@mui/material/FormControlLabel'
import Switch from '@mui/material/Switch'
import TextField from '@mui/material/TextField'
import ToggleButton from '@mui/material/ToggleButton'
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup'
import { CheckCircle2, Laptop, LogOut, MailCheck, Monitor, Moon, MousePointer2, Palette, ShieldCheck, Smartphone, Sun, Trash2 } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { useNavigate } from 'react-router-dom'
import { z } from 'zod'
import { api, problemMessage } from '../../api/request'
import { useAppearance } from '../../appearance/AppearanceContext'
import { useAuth } from '../../auth/AuthContext'
import { useGlobalSnackbar } from '../../components/GlobalSnackbar'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'

const profileSchema = z.object({ displayName: z.string().trim().min(2, '昵称至少 2 个字符').max(128) })
type ProfileValues = z.infer<typeof profileSchema>

export function AccountPage() {
  useDocumentTitle('账号与设备')
  const { user, updateProfile, requestVerification, logout } = useAuth()
  const { appearance, syncStatus, setThemeMode, setMagneticCursorEnabled } = useAppearance()
  const { showMessage } = useGlobalSnackbar()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const sessions = useQuery({
    queryKey: ['current-user-sessions'],
    queryFn: async () => { const { data, error } = await api.GET('/users/me/sessions'); if (!data) throw new Error(problemMessage(error, '无法读取设备会话')); return data.items },
  })
  const revoke = useMutation({
    mutationFn: async ({ id, current }: { id: string; current: boolean }) => {
      if (current) { await logout(); return }
      const { response, error } = await api.DELETE('/sessions/{sessionId}', { params: { path: { sessionId: id } } })
      if (!response.ok) throw error
    },
    onSuccess: (_, variables) => { if (variables.current) navigate('/auth?mode=login', { replace: true }); else void queryClient.invalidateQueries({ queryKey: ['current-user-sessions'] }); showMessage('设备会话已撤销', 'success') },
    onError: (error) => showMessage(problemMessage(error, '无法撤销会话'), 'error'),
  })
  const removeSessionRecord = useMutation({
    mutationFn: async (id: string) => {
      const { response, error } = await api.DELETE('/users/me/sessions/{sessionId}', { params: { path: { sessionId: id } } })
      if (!response.ok) throw error
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['current-user-sessions'] })
      showMessage('会话记录已删除', 'success')
    },
    onError: (error) => showMessage(problemMessage(error, '无法删除会话记录'), 'error'),
  })
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<ProfileValues>({ resolver: zodResolver(profileSchema), values: { displayName: user?.displayName ?? '' } })
  if (!user) return null

  return (
    <div className="account-page">
      <header className="account-heading"><div><p className="page-eyebrow">ACCOUNT / INTERNAL</p><h1>账号与设备会话</h1><p>资料真相来自 Identity 模块；Access Token 不会写入 localStorage。</p></div><Button variant="outlined" color="inherit" onClick={() => void logout().then(() => navigate('/auth?mode=login'))} startIcon={<LogOut size={18} />}>退出登录</Button></header>

      <section className="account-section" aria-labelledby="profile-title">
        <div className="account-section__title"><ShieldCheck aria-hidden="true" /><div><h2 id="profile-title">个人资料</h2><p>{user.email}</p></div></div>
        <div className="account-identity-state">
          <Chip icon={user.emailVerified ? <CheckCircle2 /> : <MailCheck />} color={user.emailVerified ? 'success' : 'warning'} label={user.emailVerified ? '邮箱已验证' : '邮箱未验证'} />
          <span>角色：{user.roles.join('、') || 'user'}</span>
        </div>
        {!user.emailVerified && <Alert severity="info" action={<Button color="inherit" onClick={() => void requestVerification().then(() => showMessage('验证邮件已重新发送', 'success')).catch((error: unknown) => showMessage(problemMessage(error, '发送失败'), 'error'))}>重新发送</Button>}>Internal 阶段允许未验证邮箱登录；后续上传与发布会要求验证。</Alert>}
        <form className="profile-form" onSubmit={handleSubmit(async ({ displayName }) => { try { await updateProfile(displayName); showMessage('资料已更新', 'success') } catch (error) { showMessage(problemMessage(error, '无法更新资料'), 'error') } })}>
          <TextField label="展示昵称" fullWidth error={Boolean(errors.displayName)} helperText={errors.displayName?.message} {...register('displayName')} />
          <Button type="submit" variant="contained" disabled={isSubmitting}>保存资料</Button>
        </form>
      </section>

      <section className="account-section" aria-labelledby="appearance-title" data-magnetic-ignore>
        <div className="account-section__title"><Palette aria-hidden="true" /><div><h2 id="appearance-title">外观与交互</h2><p>主题跟随账号同步；触屏和减少动态效果会自动停用磁吸光标。</p></div></div>
        <div className="appearance-settings">
          <div className="appearance-setting">
            <div><strong>界面主题</strong><span>选择常规页面的明暗模式</span></div>
            <ToggleButtonGroup
              exclusive
              value={appearance.themeMode}
              onChange={(event, mode) => { if (mode) setThemeMode(mode, event.currentTarget) }}
              aria-label="界面主题"
              size="small"
            >
              <ToggleButton value="light"><Sun size={17} aria-hidden="true" />浅色</ToggleButton>
              <ToggleButton value="dark"><Moon size={17} aria-hidden="true" />深色</ToggleButton>
              <ToggleButton value="system"><Monitor size={17} aria-hidden="true" />系统</ToggleButton>
            </ToggleButtonGroup>
          </div>
          <div className="appearance-setting">
            <div><strong><MousePointer2 size={18} aria-hidden="true" />磁吸光标</strong><span>在精确指针设备上响应主要导航与作品</span></div>
            <FormControlLabel
              control={<Switch checked={appearance.magneticCursorEnabled} onChange={(event) => setMagneticCursorEnabled(event.target.checked)} />}
              label={appearance.magneticCursorEnabled ? '开启' : '关闭'}
            />
          </div>
        </div>
        <p className={`appearance-sync appearance-sync--${syncStatus}`} aria-live="polite">
          {(syncStatus === 'loading' || syncStatus === 'saving') && <CircularProgress size={15} />}
          {syncStatus === 'loading' && '正在读取账号设置'}
          {syncStatus === 'saving' && '正在同步设置'}
          {syncStatus === 'saved' && '外观设置已同步'}
          {syncStatus === 'error' && '暂时无法同步，当前设备上的选择仍然有效'}
        </p>
      </section>

      <section className="account-section" aria-labelledby="sessions-title">
        <div className="account-section__title"><Laptop aria-hidden="true" /><div><h2 id="sessions-title">设备会话</h2><p>有效设备可以撤销访问；已撤销的历史记录可以从列表中删除。</p></div></div>
        {sessions.isLoading && <p>正在读取设备会话…</p>}
        {sessions.error && <Alert severity="error">{sessions.error.message}</Alert>}
        <div className="session-list">
          {sessions.data?.map((session) => (
            <article key={session.id}>
              <div className="session-list__icon">{session.deviceLabel.includes('手机') ? <Smartphone /> : <Laptop />}</div>
              <div><h3>{session.deviceLabel} {session.current && <Chip label="当前" size="small" />}</h3><p>创建：{formatDate(session.createdAt)} · 到期：{formatDate(session.expiresAt)}</p><small>{session.revoked ? '已撤销' : '有效'}</small></div>
              {!session.revoked ? (
                <Button color={session.current ? 'primary' : 'error'} onClick={() => revoke.mutate({ id: session.id, current: session.current })} disabled={revoke.isPending || removeSessionRecord.isPending} startIcon={<LogOut size={17} />}>{session.current ? '退出' : '撤销'}</Button>
              ) : (
                <Button color="error" variant="text" onClick={() => removeSessionRecord.mutate(session.id)} disabled={revoke.isPending || removeSessionRecord.isPending} startIcon={<Trash2 size={17} />}>删除记录</Button>
              )}
            </article>
          ))}
        </div>
      </section>
    </div>
  )
}

function formatDate(value: string) { return new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)) }
