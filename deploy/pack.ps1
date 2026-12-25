# 打包项目供阿里云 Workbench（或任意方式）上传
# 用法（在项目根目录 powershell 执行）：
#   powershell -ExecutionPolicy Bypass -File deploy\pack.ps1
# 可选参数：
#   -OutDir 'D:\piying-package'   输出目录（默认 %TEMP%\piying-package）
#   -AssetPartMB 150              素材包分卷大小（MB；0=单个大文件；默认 150MB 分卷，Workbench 不支持断点续传更稳）
#   -SkipAssets                   不打包素材（只生成代码包）
#   -SkipCode                     不打包代码（只生成素材包）
param(
  [string]$OutDir = (Join-Path $env:TEMP 'piying-package'),
  [int]$AssetPartMB = 150,
  [switch]$SkipAssets,
  [switch]$SkipCode
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
Get-ChildItem $OutDir -File -Filter 'piying-server.tgz' -ErrorAction SilentlyContinue | Remove-Item -Force
Get-ChildItem $OutDir -File -Filter 'legacy-import.tar.gz*' -ErrorAction SilentlyContinue | Remove-Item -Force

function Split-FileByBytes {
  param([string]$Source, [string]$Prefix, [long]$PartBytes)
  $in = [IO.File]::OpenRead($Source)
  try {
    $buf = New-Object byte[] (4MB)
    $idx = 0
    while ($true) {
      $name = '{0}.part-{1:D2}' -f $Prefix, $idx
      $out = [IO.File]::Create($name)
      try {
        $left = $PartBytes
        while ($left -gt 0) {
          $want = [int][Math]::Min($buf.Length, $left)
          $read = $in.Read($buf, 0, $want)
          if ($read -le 0) { break }
          $out.Write($buf, 0, $read)
          $left -= $read
        }
      } finally {
        $out.Dispose()
      }
      $len = (Get-Item $name).Length
      if ($len -le 0) { Remove-Item $name -Force; break }
      $idx += 1
      if ($len -lt $PartBytes) { break }
    }
  } finally {
    $in.Dispose()
  }
}

$result = @()

if (-not $SkipCode) {
  $codeTgz = Join-Path $OutDir 'piying-server.tgz'
  Write-Host '[pack] packing server / database / deploy ...'
  tar -czf $codeTgz --exclude=server/node_modules --exclude=server/*.log server database deploy
  if ($LASTEXITCODE -ne 0) { throw 'tar 打包代码失败' }
  $result += [pscustomobject]@{ File = $codeTgz; KB = [math]::Round((Get-Item $codeTgz).Length / 1KB) }
}

if (-not $SkipAssets) {
  $assetTar = Join-Path $OutDir 'legacy-import.tar.gz'
  Write-Host '[pack] packing storage/assets/legacy-import (about 736MB) ...'
  tar -czf $assetTar -C 'storage/assets' 'legacy-import'
  if ($LASTEXITCODE -ne 0) { throw 'tar 打包素材失败' }
  if ($AssetPartMB -gt 0) {
    Write-Host "[pack] splitting into ${AssetPartMB}MB parts ..."
    $partBytes = [long]$AssetPartMB * 1MB
    Split-FileByBytes -Source $assetTar -Prefix $assetTar -PartBytes $partBytes
    Remove-Item $assetTar -Force
    Get-ChildItem $OutDir -File -Filter 'legacy-import.tar.gz.part-*' | Sort-Object Name | ForEach-Object {
      $result += [pscustomobject]@{ File = $_.FullName; KB = [math]::Round($_.Length / 1KB) }
    }
  } else {
    $result += [pscustomobject]@{ File = $assetTar; KB = [math]::Round((Get-Item $assetTar).Length / 1KB) }
  }
}

Write-Host ''
Write-Host '[pack] done, upload these files:'
$result | ForEach-Object { Write-Host ('  {0,8:N0} KB  {1}' -f $_.KB, $_.File) }
Write-Host ''
Write-Host '[pack] Workbench: create /tmp/piying-upload on the server, upload all files above into it, then run:'
Write-Host '  cd /tmp/piying-upload'
Write-Host '  # 仅当上传的是分卷 .part-XX 时需要合并：'
Write-Host '  cat legacy-import.tar.gz.part-* > legacy-import.tar.gz'
Write-Host '  sudo mkdir -p /opt/piying-yunmu'
Write-Host '  sudo tar -xzf /tmp/piying-upload/piying-server.tgz -C /opt/piying-yunmu'
Write-Host '  sudo mkdir -p /opt/piying-yunmu/storage/assets'
Write-Host '  sudo tar -xzf /tmp/piying-upload/legacy-import.tar.gz -C /opt/piying-yunmu/storage/assets'
Write-Host '  sudo cp /opt/piying-yunmu/deploy/.env.server.example /opt/piying-yunmu/.env.local'
Write-Host '  sudo vi /opt/piying-yunmu/.env.local'
Write-Host '  cd /opt/piying-yunmu/deploy && sudo bash install-server.sh'
