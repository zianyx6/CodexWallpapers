$ErrorActionPreference = 'Stop'

function Test-DragonDeskListener {
    try {
        $health = Invoke-RestMethod 'http://127.0.0.1:47831/health' -TimeoutSec 1
        return $health.app -eq 'dragon-desk' -and $health.protocol -eq 2
    } catch { return $false }
}

if (Test-DragonDeskListener) { return }
$nodeCommand = Get-Command node.exe -ErrorAction SilentlyContinue
$nodePath = if ($nodeCommand) { $nodeCommand.Source }
if (-not $nodePath) {
    $runtime = Get-AppxPackage -Name 'OpenAI.CodexPrimaryRuntime*' |
        Sort-Object Version -Descending | Select-Object -First 1
    if ($runtime) {
        $candidate = Join-Path $runtime.InstallLocation 'dependencies\node\bin\node.exe'
        if (Test-Path -LiteralPath $candidate) { $nodePath = $candidate }
    }
}
if (-not $nodePath) { throw 'Dragon Desk requires Node.js 22 or later, or the bundled Codex desktop runtime.' }
if (-not $env:CODEX_WALLPAPERS_CLI -and (Get-Command Get-AppxPackage -ErrorAction SilentlyContinue)) {
    foreach ($package in @(Get-AppxPackage -Name 'OpenAI.Codex' -ErrorAction SilentlyContinue | Sort-Object { [version]$_.Version } -Descending)) {
        $candidate = Join-Path $package.InstallLocation 'app\resources\codex.exe'
        if (Test-Path -LiteralPath $candidate -PathType Leaf) {
            $env:CODEX_WALLPAPERS_CLI = $candidate
            break
        }
    }
}
$serviceFile = Join-Path $PSScriptRoot 'server.mjs'
Start-Process -FilePath $nodePath -ArgumentList ('"' + $serviceFile + '"') -WorkingDirectory $PSScriptRoot -WindowStyle Hidden
for ($attempt = 0; $attempt -lt 12; $attempt++) {
    Start-Sleep -Milliseconds 250
    if (Test-DragonDeskListener) { return }
}
throw 'The Dragon Desk listener could not start. Check port 47831 and your Node.js runtime.'
