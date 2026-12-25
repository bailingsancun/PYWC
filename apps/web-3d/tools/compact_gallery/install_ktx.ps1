[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$Version = '4.4.2'
$ExpectedSha256 = '1f323b0fec19794f5e6c0425a61d4b1da396872a10be862d105f4f4b2d2957fe'
$ExpectedBytes = 6417024
$Uri = "https://github.com/KhronosGroup/KTX-Software/releases/download/v$Version/KTX-Software-$Version-Windows-x64.exe"

$ProjectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$ToolRoot = Join-Path $ProjectRoot '.local-tools\ktx'
$InstallDir = Join-Path $ToolRoot 'install'
$Toktx = Join-Path $InstallDir 'bin\toktx.exe'
$Installer = Join-Path $ToolRoot "KTX-Software-$Version-Windows-x64.exe"

if (Test-Path -LiteralPath $Toktx) {
    Write-Output "TOKTX=$Toktx"
    exit 0
}

New-Item -ItemType Directory -Force -Path $ToolRoot | Out-Null
Invoke-WebRequest -Uri $Uri -OutFile $Installer

$File = Get-Item -LiteralPath $Installer
if ($File.Length -ne $ExpectedBytes) {
    throw "Unexpected KTX installer size: $($File.Length), expected $ExpectedBytes."
}
$ActualSha256 = (Get-FileHash -LiteralPath $Installer -Algorithm SHA256).Hash.ToLowerInvariant()
if ($ActualSha256 -ne $ExpectedSha256) {
    throw "KTX installer checksum mismatch: $ActualSha256"
}

$Process = Start-Process -FilePath $Installer `
    -ArgumentList @('/S', "/D=$InstallDir") `
    -WindowStyle Hidden `
    -Wait `
    -PassThru
if ($Process.ExitCode -ne 0) {
    throw "KTX installer exited with code $($Process.ExitCode)."
}
if (-not (Test-Path -LiteralPath $Toktx)) {
    throw "KTX installation completed without producing $Toktx."
}

Write-Output "TOKTX=$Toktx"

