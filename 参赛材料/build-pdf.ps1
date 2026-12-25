# Build ONE PDF from the markdown documents in this folder.
#
# Pipeline: markdown -> single HTML (built-in simple renderer) -> Microsoft Edge headless print-to-pdf.
# No extra tools required (no pandoc, no npm packages).
#
# Usage (from project root, PowerShell 5.1+):
#   powershell -ExecutionPolicy Bypass -File 参赛材料\build-pdf.ps1
#   powershell -ExecutionPolicy Bypass -File 参赛材料\build-pdf.ps1 -Out "皮影云幕-参赛文档.pdf"
#
# Fallback if Edge headless fails: open %TEMP%\piying-docs.html in Edge, Ctrl+P -> Save as PDF.

param(
    [string]$Out = 'PiyingYunmu-submission.pdf'
)

$ErrorActionPreference = 'Stop'
$dir = $PSScriptRoot
$files = Get-ChildItem -LiteralPath $dir -Filter '*.md' | Sort-Object Name
if (-not $files) { throw "no .md files found in $dir" }

function HtmlEnc([string]$s) {
    if ($null -eq $s) { return '' }
    $s = $s -replace '&', '&amp;'
    $s = $s -replace '<', '&lt;'
    $s = $s -replace '>', '&gt;'
    $s = $s -replace '"', '&quot;'
    return $s
}

function Inline([string]$s) {
    $s = HtmlEnc $s
    $s = $s -replace '\*\*(.+?)\*\*', '<strong>$1</strong>'
    $s = $s -replace '`([^`]+)`', '<code>$1</code>'
    $s = $s -replace '!\[([^\]]*)\]\(([^)]+)\)', '<img src="$2" alt="$1" style="max-width:100%;border:1px solid #ddd;border-radius:4px;margin:8px 0;" />'
    $s = $s -replace '\[([^\]]+)\]\(([^)]+)\)', '<a href="$2">$1</a>'
    return $s
}

function Convert-Md([string]$md) {
    # hashtable keeps mutable state across nested helper calls (plain variables would be scoped)
    $state = @{
        out      = New-Object System.Text.StringBuilder
        para     = New-Object System.Collections.Generic.List[string]
        items    = New-Object System.Collections.Generic.List[string]
        listType = ''
        table    = New-Object System.Collections.Generic.List[string]
        inCode   = $false
        code     = New-Object System.Text.StringBuilder
    }

    $flushPara = {
        if ($state.para.Count -gt 0) {
            [void]$state.out.AppendLine('<p>' + (Inline ($state.para -join ' ')) + '</p>')
            $state.para.Clear()
        }
    }
    $flushList = {
        if ($state.items.Count -gt 0) {
            $tag = if ($state.listType -eq 'ol') { 'ol' } else { 'ul' }
            [void]$state.out.AppendLine("<$tag>")
            foreach ($item in $state.items) { [void]$state.out.AppendLine('<li>' + (Inline $item) + '</li>') }
            [void]$state.out.AppendLine("</$tag>")
            $state.items.Clear()
        }
        $state.listType = ''
    }
    $flushTable = {
        if ($state.table.Count -eq 0) { return }
        $rows = @($state.table | Where-Object { $_.Trim() -ne '' })
        $state.table.Clear()
        if ($rows.Count -lt 2) { return }
        $header = $rows[0].Trim().Trim('|').Split('|')
        $start = 1
        if ($rows[1] -match '^\s*\|?[\s:\-|]+\|?\s*$') { $start = 2 }
        [void]$state.out.AppendLine('<table><thead><tr>')
        foreach ($h in $header) { [void]$state.out.AppendLine('<th>' + (Inline $h.Trim()) + '</th>') }
        [void]$state.out.AppendLine('</tr></thead><tbody>')
        for ($i = $start; $i -lt $rows.Count; $i++) {
            $cells = $rows[$i].Trim().Trim('|').Split('|')
            [void]$state.out.AppendLine('<tr>')
            foreach ($c in $cells) { [void]$state.out.AppendLine('<td>' + (Inline $c.Trim()) + '</td>') }
            [void]$state.out.AppendLine('</tr>')
        }
        [void]$state.out.AppendLine('</tbody></table>')
    }

    $lines = $md -split "`r?`n"
    foreach ($line in $lines) {
        $t = $line.TrimEnd()

        if ($t -match '^\s*```') {
            & $flushPara; & $flushList; & $flushTable
            if ($state.inCode) {
                $body = $state.code.ToString().TrimEnd("`r", "`n")
                [void]$state.out.AppendLine('<pre><code>' + (HtmlEnc $body) + '</code></pre>')
                $state.code.Clear()
                $state.inCode = $false
            } else {
                $state.inCode = $true
            }
            continue
        }
        if ($state.inCode) { [void]$state.code.AppendLine($line); continue }

        if ($t -match '^\s*$') { & $flushPara; & $flushList; & $flushTable; continue }

        if ($t -match '^(#{1,6})\s+(.*)$') {
            & $flushPara; & $flushList; & $flushTable
            $level = $matches[1].Length
            [void]$state.out.AppendLine("<h$level>" + (Inline $matches[2]) + "</h$level>")
            continue
        }

        if ($t -match '^\s*\|') {
            & $flushPara; & $flushList
            [void]$state.table.Add($t)
            continue
        }

        if ($t -match '^\s*[-*]\s+(.*)$') {
            & $flushPara; & $flushTable
            if ($state.listType -ne 'ul') { & $flushList; $state.listType = 'ul' }
            [void]$state.items.Add($matches[1])
            continue
        }
        if ($t -match '^\s*\d+\.\s+(.*)$') {
            & $flushPara; & $flushTable
            if ($state.listType -ne 'ol') { & $flushList; $state.listType = 'ol' }
            [void]$state.items.Add($matches[1])
            continue
        }

        if ($t -match '^\s*>\s?(.*)$') {
            & $flushPara; & $flushList; & $flushTable
            [void]$state.out.AppendLine('<blockquote>' + (Inline $matches[1]) + '</blockquote>')
            continue
        }
        if ($t -match '^\s*(---|\*\*\*|___)\s*$') {
            & $flushPara; & $flushList; & $flushTable
            [void]$state.out.AppendLine('<hr/>')
            continue
        }

        & $flushList; & $flushTable
        [void]$state.para.Add($t)
    }
    & $flushPara; & $flushList; & $flushTable

    return $state.out.ToString()
}

$css = @'
@page { size: A4; margin: 18mm 16mm; }
body { font-family: "Microsoft YaHei", "Segoe UI", sans-serif; font-size: 11pt; line-height: 1.75; color: #222; margin: 0; }
section.doc { padding: 0 4mm; page-break-before: always; }
section.doc:first-of-type { page-break-before: auto; }
h1 { font-size: 21pt; color: #3e2723; border-bottom: 3px solid #b8860b; padding-bottom: 8px; margin: 10px 0 18px; }
h2 { font-size: 15pt; color: #5d4037; margin-top: 24px; margin-bottom: 10px; }
h3 { font-size: 13pt; color: #5d4037; margin-top: 18px; }
h4 { font-size: 11.5pt; color: #5d4037; }
p { margin: 7px 0; }
table { border-collapse: collapse; width: 100%; margin: 10px 0 16px; font-size: 9.5pt; }
th, td { border: 1px solid #bbb; padding: 5px 7px; vertical-align: top; text-align: left; }
th { background: #f5efe6; font-weight: 600; }
tr { page-break-inside: avoid; }
code { background: #f2f2f2; padding: 1px 4px; border-radius: 3px; font-family: Consolas, "Courier New", monospace; font-size: 9.5pt; }
pre { background: #2b1a16; color: #f5e6d3; padding: 12px 14px; border-radius: 6px; white-space: pre-wrap; overflow-wrap: break-word; font-size: 9pt; page-break-inside: avoid; }
pre code { background: transparent; color: inherit; padding: 0; }
blockquote { border-left: 3px solid #b8860b; margin: 10px 0; padding: 4px 12px; color: #555; background: #faf7f2; }
ul, ol { margin: 6px 0; padding-left: 24px; }
li { margin: 3px 0; }
hr { border: 0; border-top: 1px solid #ddd; margin: 20px 0; }
a { color: #8d6e63; text-decoration: none; }
.cover { page-break-after: always; text-align: center; padding-top: 30mm; }
.cover .title { font-size: 34pt; color: #3e2723; font-weight: 700; letter-spacing: 6px; }
.cover .sub { font-size: 14pt; color: #7a5b4a; margin-top: 14px; }
.cover .meta { margin-top: 60mm; font-size: 11pt; color: #7a5b4a; line-height: 2; }
'@

$sb = New-Object System.Text.StringBuilder
$baseHref = 'file:///' + (($dir -replace '\\', '/').TrimEnd('/')) + '/'
[void]$sb.AppendLine('<!doctype html><html><head><meta charset="utf-8"><base href="' + $baseHref + '"><title>Piying Yunmu - Submission Docs</title>')
[void]$sb.AppendLine('<style>' + $css + '</style></head><body>')
[void]$sb.AppendLine('<div class="cover"><div class="title">皮影云幕</div><div class="sub">非遗皮影 AI 微信小程序 · 参赛文档</div>')
[void]$sb.AppendLine('<div class="meta">第九届传智杯 · AI 小程序赛道<br/>2026-11-18 · 线上体验 https://www.cloudshadow.online</div></div>')

foreach ($f in $files) {
    Write-Host "[pdf] parsing $($f.Name)"
    $md = Get-Content -Raw -Encoding UTF8 -LiteralPath $f.FullName
    [void]$sb.AppendLine('<section class="doc">')
    [void]$sb.AppendLine((Convert-Md $md))
    [void]$sb.AppendLine('</section>')
}
[void]$sb.AppendLine('</body></html>')

$htmlPath = Join-Path $env:TEMP 'piying-docs.html'
[IO.File]::WriteAllText($htmlPath, $sb.ToString(), (New-Object System.Text.UTF8Encoding($false)))
Write-Host "[pdf] html: $htmlPath"

$candidates = @()
if ($env:ProgramFiles) { $candidates += (Join-Path $env:ProgramFiles 'Microsoft\Edge\Application\msedge.exe') }
if (${env:ProgramFiles(x86)}) { $candidates += (Join-Path ${env:ProgramFiles(x86)} 'Microsoft\Edge\Application\msedge.exe') }
$edge = $candidates | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $edge) {
    Write-Warning 'Edge not found. Open the HTML manually and print to PDF:'
    Write-Warning "  $htmlPath"
    return
}

$outPath = Join-Path $dir $Out
$url = 'file:///' + ($htmlPath -replace '\\', '/')
$profileDir = Join-Path $env:TEMP 'piying-edge-profile'
if (Test-Path $outPath) { Remove-Item $outPath -Force }

# Edge versions differ in accepted headless flags; try common combinations.
# --no-sandbox + --disable-features=msEdgeVBS are required on this machine (VBS enclave load fails otherwise).
$attempts = @(
    @('--headless=new', '--no-sandbox', '--disable-gpu', '--disable-features=msEdgeVBS', '--no-pdf-header-footer'),
    @('--headless=new', '--no-sandbox', '--disable-gpu', '--no-pdf-header-footer'),
    @('--headless', '--no-sandbox', '--disable-gpu', '--no-pdf-header-footer')
)
$created = $false
$oldEap = $ErrorActionPreference
$ErrorActionPreference = 'Continue'
foreach ($flags in $attempts) {
    Write-Host "[pdf] trying Edge: $($flags -join ' ')"
    $edgeArgs = @() + $flags + @("--user-data-dir=$profileDir", "--print-to-pdf=$outPath", $url)
    try { & $edge @edgeArgs 2>$null | Out-Null } catch { }
    Start-Sleep -Milliseconds 1200
    if (Test-Path $outPath) { $created = $true; break }
}
$ErrorActionPreference = $oldEap

if ($created) {
    $mb = [math]::Round((Get-Item $outPath).Length / 1MB, 2)
    Write-Host "[pdf] done: $outPath ($mb MB)"
} else {
    Write-Warning 'PDF was not created automatically. Manual fallback:'
    Write-Warning "  1) Win+R -> $htmlPath"
    Write-Warning '  2) open with Edge, Ctrl+P -> Save as PDF (A4, no header/footer)'
    Write-Warning "  3) save as: $outPath"
}
