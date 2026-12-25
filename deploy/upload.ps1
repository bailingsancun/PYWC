# 上传项目到服务器（Windows PowerShell，在项目根目录执行）
# 用法（登录用户需要能 SSH；文件先上传到该用户家目录 ~/piying-upload，再用 sudo 移到 /opt）：
#   powershell -ExecutionPolicy Bypass -File deploy\upload.ps1 -Server deepseek@8.159.148.98
# 可选参数：
#   -RemoteDir '/home/deepseek/piying-upload'  服务器暂存目录（默认 ~/piying-upload）
#   -SkipAssets                                只传代码/SQL/部署脚本，不传约 736MB 素材
#   -Interactive                               允许 ssh/scp 交互输入密钥口令（未启用 ssh-agent 时用）
param(
  [Parameter(Mandatory = $true)][string]$Server,
  [string]$RemoteDir = '~/piying-upload',
  [switch]$SkipAssets,
  [switch]$Interactive
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

function Show-SshHelp {
  Write-Host ''
  Write-Host '[upload] SSH 登录失败。可能原因与处理：' -ForegroundColor Yellow
  Write-Host '  A) 本机私钥有口令（出现 Enter passphrase for key ...）：' -ForegroundColor Yellow
  Write-Host '     - 推荐用 ssh-agent 缓存口令（管理员 PowerShell 执行一次）：'
  Write-Host '         Set-Service ssh-agent -StartupType Automatic; Start-Service ssh-agent'
  Write-Host '       然后普通 PowerShell 执行：'
  Write-Host '         ssh-add "$env:USERPROFILE\.ssh\id_ed25519"   # 输入一次口令'
  Write-Host '     - 或直接加 -Interactive 参数运行本脚本，每次 ssh/scp 时手动输入口令'
  Write-Host '  B) 公钥还没加到服务器：在阿里云 Workbench/VNC 登录后执行：'
  Write-Host '         mkdir -p ~/.ssh && chmod 700 ~/.ssh'
  Write-Host "         echo 'ssh-ed25519 AAAA...' >> ~/.ssh/authorized_keys"
  Write-Host '         chmod 600 ~/.ssh/authorized_keys'
  Write-Host '     公钥内容来自本机：Get-Content "$env:USERPROFILE\.ssh\id_ed25519.pub"'
  Write-Host '  C) 本机没有密钥：ssh-keygen -t ed25519 -C "piying-deploy" 生成后再做 B'
  Write-Host '  详见 deploy\README.md 第 0 节。'
}

# 公共 ssh/scp 选项：默认禁止交互（配合 ssh-agent / 无口令密钥）；-Interactive 时允许输入口令
$netArgs = @('-o', 'ConnectTimeout=12', '-o', 'StrictHostKeyChecking=accept-new')
if (-not $Interactive) { $netArgs = @('-o', 'BatchMode=yes') + $netArgs }

# ---- 0. 先探测 SSH 是否可用 ----
Write-Host "[upload] checking SSH login to $Server ..."
if ($Interactive) {
  & ssh @netArgs $Server 'echo PIYING_SSH_OK'
  $probeCode = $LASTEXITCODE
  if ($probeCode -ne 0) {
    Show-SshHelp
    throw 'SSH 认证失败，已中止上传（未传输任何文件）'
  }
} else {
  $probe = @()
  $probeCode = 0
  $prevEap = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  try {
    $probe = & ssh @netArgs $Server 'echo PIYING_SSH_OK' 2>&1
  } catch {
    $probe = @($_.Exception.Message)
  }
  $probeCode = $LASTEXITCODE
  $ErrorActionPreference = $prevEap
  $probeText = ([string]($probe -join "`n")).Trim()
  if ($probeCode -ne 0 -or $probeText -notmatch 'PIYING_SSH_OK') {
    Write-Host "[upload] ssh 输出: $probeText" -ForegroundColor Yellow
    Show-SshHelp
    throw 'SSH 认证失败，已中止上传（未传输任何文件）'
  }
}

# ---- 1. 解析远端家目录（scp 的远程路径不做 ~ 展开）----
if ($RemoteDir.StartsWith('~')) {
  if ($Interactive) {
    # 交互模式下不捕获输出（避免吞掉口令提示）：按登录用户名推断家目录
    $user = ($Server -split '@')[0]
    if (-not $user -or $user -eq $Server) {
      throw '无法推断远端家目录，请用 -RemoteDir 指定绝对路径，例如 -RemoteDir /home/deepseek/piying-upload'
    }
    $homeDir = if ($user -eq 'root') { '/root' } else { "/home/$user" }
  } else {
    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    $homeText = & ssh @netArgs $Server 'echo $HOME' 2>$null
    $homeCode = $LASTEXITCODE
    $ErrorActionPreference = $prevEap
    $homeDir = ([string]($homeText -join '')).Trim()
    if ($homeCode -ne 0 -or -not $homeDir) { throw "无法获取远端家目录（ssh $Server 失败）" }
  }
  $RemoteDir = $RemoteDir -replace '^~', $homeDir
}
$remoteDirUnix = $RemoteDir.Replace('\', '/')

# ---- 2. 打包上传 ----
$tgz = Join-Path $env:TEMP 'piying-server.tgz'
if (Test-Path $tgz) { Remove-Item $tgz -Force }

Write-Host '[upload] packing server / database / deploy ...'
tar -czf $tgz --exclude=server/node_modules --exclude=server/*.log server database deploy
if ($LASTEXITCODE -ne 0) { throw 'tar 打包失败' }
Write-Host "[upload] package: $tgz ($([math]::Round((Get-Item $tgz).Length / 1KB)) KB)"

Write-Host "[upload] uploading package to ${Server}:${remoteDirUnix}/piying-server.tgz ..."
& ssh @netArgs $Server "mkdir -p '$remoteDirUnix'"
if ($LASTEXITCODE -ne 0) { throw 'ssh 创建远端目录失败' }
scp @netArgs $tgz "${Server}:${remoteDirUnix}/piying-server.tgz"
if ($LASTEXITCODE -ne 0) { throw 'scp 上传代码包失败' }

if (-not $SkipAssets) {
  $assets = Join-Path $root 'storage\assets\legacy-import'
  if (-not (Test-Path $assets)) { throw "assets not found: $assets" }
  Write-Host '[upload] uploading assets (~736MB, takes a while) ...'
  & ssh @netArgs $Server "mkdir -p '$remoteDirUnix/assets'"
  if ($LASTEXITCODE -ne 0) { throw 'ssh 创建素材目录失败' }
  scp @netArgs -r $assets "${Server}:${remoteDirUnix}/assets/"
  if ($LASTEXITCODE -ne 0) { throw 'scp 上传素材失败' }
}

Write-Host ''
Write-Host '[upload] done. Next, on the server:'
Write-Host '  sudo mkdir -p /opt/piying-yunmu'
Write-Host "  sudo tar -xzf $remoteDirUnix/piying-server.tgz -C /opt/piying-yunmu"
if (-not $SkipAssets) {
  Write-Host '  sudo mkdir -p /opt/piying-yunmu/storage/assets'
  Write-Host "  sudo cp -r $remoteDirUnix/assets/legacy-import /opt/piying-yunmu/storage/assets/"
}
Write-Host '  sudo cp /opt/piying-yunmu/deploy/.env.server.example /opt/piying-yunmu/.env.local'
Write-Host '  sudo vi /opt/piying-yunmu/.env.local'
Write-Host '  cd /opt/piying-yunmu/deploy && sudo bash install-server.sh'
