# Cloud Shadow server self-check (PowerShell version, ASCII only)
# Usage:
#   powershell -ExecutionPolicy Bypass -File server\verify-server.ps1
# Or in PowerShell:
#   .\server\verify-server.ps1

$base = 'http://127.0.0.1:8788'

function Show-Item {
    param([string]$Label, [string]$Url)
    Write-Host ''
    Write-Host "[$Label] $Url" -ForegroundColor Cyan
    try {
        $output = & curl.exe -s --max-time 5 $Url 2>&1
        Write-Host ($output -join "`n")
    } catch {
        Write-Host ("FAILED: " + $_.Exception.Message) -ForegroundColor Red
    }
}

Write-Host '============================================'
Write-Host ' Cloud Shadow server self-check'
Write-Host ' Start server first: server\start-ai.cmd'
Write-Host '============================================'

Show-Item '1/5 health' "$base/healthz"
Show-Item '2/5 app/config' "$base/api/app/config"
Show-Item '3/5 ai/health' "$base/api/ai/health"
Show-Item '4/5 daily appreciation' "$base/api/v1/daily-appreciations/random"
Show-Item '5/5 region profile' "$base/api/v1/regions/by-name?name=%E9%99%95%E8%A5%BF"

Write-Host ''
Write-Host '--------------------------------------------'
Write-Host ' health : status=ok'
Write-Host ' app    : mock=true means AppID not configured (normal)'
Write-Host ' ai     : configured=true and model=qwen-plus means key works'
Write-Host ' data   : title/description means DB and v1 work'
Write-Host ' region : provinceName means region lookup works'
Write-Host '--------------------------------------------'
