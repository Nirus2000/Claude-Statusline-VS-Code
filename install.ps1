# Installiert die Claude-Code-Statusline fuer den aktuellen Benutzer
$ErrorActionPreference = 'Stop'
$claude = Join-Path $env:USERPROFILE '.claude'
New-Item -ItemType Directory -Force $claude | Out-Null
Copy-Item (Join-Path $PSScriptRoot 'statusline.js') $claude -Force

$settingsFile = Join-Path $claude 'settings.json'
if (Test-Path $settingsFile) {
    Copy-Item $settingsFile "$settingsFile.bak" -Force
    $settings = Get-Content $settingsFile -Raw -Encoding UTF8 | ConvertFrom-Json
} else {
    $settings = New-Object PSObject
}

$scriptPath = (Join-Path $claude 'statusline.js') -replace '\\', '/'
$statusLine = [PSCustomObject]@{
    type            = 'command'
    command         = "node $scriptPath"
    refreshInterval = 30
}
$settings | Add-Member -NotePropertyName statusLine -NotePropertyValue $statusLine -Force

$json = $settings | ConvertTo-Json -Depth 20
[IO.File]::WriteAllText($settingsFile, $json, (New-Object Text.UTF8Encoding($false)))

Write-Host "Statusline installiert: $scriptPath"
Write-Host "Claude Code neu starten, damit sie angezeigt wird."
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Warning 'Node.js wurde nicht gefunden - bitte installieren (https://nodejs.org).'
}
