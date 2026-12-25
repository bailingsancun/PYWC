[CmdletBinding()]
param()

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$backendRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$webRoot = (Resolve-Path (Join-Path $backendRoot '..\..\apps\web')).Path
$trackedOutputs = @(
    'internal\gen\identityapi\api.gen.go',
    'internal\gen\knowledgeapi\api.gen.go',
    'internal\gen\assetsapi\api.gen.go',
    'internal\identity\infrastructure\identitydb\db.go',
    'internal\identity\infrastructure\identitydb\models.go',
    'internal\identity\infrastructure\identitydb\queries.sql.go',
    'internal\knowledge\infrastructure\knowledgedb\db.go',
    'internal\knowledge\infrastructure\knowledgedb\models.go',
    'internal\knowledge\infrastructure\knowledgedb\queries.sql.go',
    'internal\assets\infrastructure\assetsdb\db.go',
    'internal\assets\infrastructure\assetsdb\models.go',
    'internal\assets\infrastructure\assetsdb\queries.sql.go'
)

function Get-OutputHashes {
    $hashes = [ordered]@{}
    foreach ($relativePath in $trackedOutputs) {
        $path = Join-Path $backendRoot $relativePath
        $hashes[$relativePath] = (Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash
    }
    $webSchema = Join-Path $webRoot 'src\api\schema.d.ts'
    $hashes['web-schema'] = (Get-FileHash -LiteralPath $webSchema -Algorithm SHA256).Hash
    return $hashes
}

$before = Get-OutputHashes
Push-Location $backendRoot
try {
    go run github.com/oapi-codegen/oapi-codegen/v2/cmd/oapi-codegen@v2.8.0 --config oapi-codegen.identity.yaml openapi/v2.yaml
    go run github.com/oapi-codegen/oapi-codegen/v2/cmd/oapi-codegen@v2.8.0 --config oapi-codegen.knowledge.yaml openapi/v2.yaml
    go run github.com/oapi-codegen/oapi-codegen/v2/cmd/oapi-codegen@v2.8.0 --config oapi-codegen.assets.yaml openapi/v2.yaml
    go run github.com/sqlc-dev/sqlc/cmd/sqlc@v1.29.0 generate
}
finally {
    Pop-Location
}

Push-Location $webRoot
try { npm run generate:api }
finally { Pop-Location }

$after = Get-OutputHashes
$changed = @($before.Keys | Where-Object { $before[$_] -ne $after[$_] })
if ($changed.Count -gt 0) {
    throw "Generated files were stale: $($changed -join ', ')"
}
Write-Host 'Generated OpenAPI and SQLC files are current.'
