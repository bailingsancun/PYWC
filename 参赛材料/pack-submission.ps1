# Build the contest submission ZIP for Piying Yunmu.
#
# Default package (docs and video are submitted separately):
#   source/apps-uniapp      miniprogram source (node_modules / dist / _legacy-v1 excluded)
#   source/server           Node service source
#   source/database/release init SQL
#   source/deploy           systemd / nginx / install scripts
#   体验说明.md             experience guide
#   皮影云幕体验版（1月3日前有效）.png  experience QR code
#
# Options:
#   -WithDocs   also include 参赛材料/*.md (00-08 documents)
#   -WithVideo  also include 演示视频.mp4 from project root
#
# Usage (from project root):
#   powershell -ExecutionPolicy Bypass -File 参赛材料\pack-submission.ps1
#   powershell -ExecutionPolicy Bypass -File 参赛材料\pack-submission.ps1 -WithDocs -WithVideo

param(
    [switch]$WithDocs,
    [switch]$WithVideo
)

$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$stage = Join-Path $env:TEMP ("piying-submission-" + [guid]::NewGuid().ToString('N'))
$zip = Join-Path $root '第九届传智杯-AI小程序赛道-皮影云幕.zip'
$qrName = '皮影云幕体验版（1月3日前有效）.png'

if (Test-Path $zip) { Remove-Item $zip -Force }
New-Item -ItemType Directory -Force -Path $stage | Out-Null

# uni_modules 必须保留：uni-ui 组件是构建依赖，删掉后 npm install 也无法复现
$skipDirs = @('node_modules', 'dist', '_legacy-v1', '.git', 'storage', '_archive')
$skipFiles = @('.env.local', '.env', 'PACKAGE-SHA256.txt')

function Copy-Tree {
    param([string]$Source, [string]$Target)
    if (-not (Test-Path $Source)) { return }
    New-Item -ItemType Directory -Force -Path $Target | Out-Null
    Get-ChildItem -LiteralPath $Source -Force | ForEach-Object {
        $name = $_.Name
        if ($_.PSIsContainer) {
            if ($skipDirs -contains $name) { return }
            Copy-Tree -Source $_.FullName -Target (Join-Path $Target $name)
        } else {
            if ($skipFiles -contains $name) { return }
            if ($name -like '*.log' -or $name -like '*.zip') { return }
            Copy-Item -LiteralPath $_.FullName -Destination (Join-Path $Target $name) -Force
        }
    }
}

Write-Host '[pack] copying miniprogram source ...'
Copy-Tree -Source (Join-Path $root 'apps\uniapp') -Target (Join-Path $stage 'source\apps-uniapp')

Write-Host '[pack] copying server source ...'
Copy-Tree -Source (Join-Path $root 'server') -Target (Join-Path $stage 'source\server')

Write-Host '[pack] copying database and deploy ...'
Copy-Tree -Source (Join-Path $root 'database\release') -Target (Join-Path $stage 'source\database\release')
Copy-Tree -Source (Join-Path $root 'deploy') -Target (Join-Path $stage 'source\deploy')

Write-Host '[pack] copying experience guide and QR code ...'
Copy-Item -LiteralPath (Join-Path $PSScriptRoot '体验说明.md') -Destination $stage
$qr = Join-Path $root $qrName
if (Test-Path $qr) {
    Copy-Item -LiteralPath $qr -Destination $stage
} else {
    Write-Warning "missing QR code: $qr"
}

if ($WithDocs) {
    Write-Host '[pack] copying docs ...'
    Copy-Tree -Source $PSScriptRoot -Target (Join-Path $stage 'docs')
}

if ($WithVideo) {
    $video = Join-Path $root '演示视频.mp4'
    if (Test-Path $video) {
        Write-Host '[pack] copying demo video ...'
        Copy-Item -LiteralPath $video -Destination $stage
    } else {
        Write-Warning "missing video: $video"
    }
}

$shots = Join-Path $root 'screenshots'
if (Test-Path $shots) {
    Write-Host '[pack] copying screenshots ...'
    Copy-Item -LiteralPath $shots -Destination $stage -Recurse -Force
}

Write-Host '[pack] compressing ...'
Compress-Archive -Path (Join-Path $stage '*') -DestinationPath $zip -CompressionLevel Optimal

$sizeMb = [math]::Round((Get-Item $zip).Length / 1MB, 1)
Remove-Item $stage -Recurse -Force

Write-Host "[pack] done: $zip ($sizeMb MB)"
if ($sizeMb -gt 300) {
    Write-Warning 'ZIP exceeds 300MB. Remove the demo video or trim screenshots.'
}
