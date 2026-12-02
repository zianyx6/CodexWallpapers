$ErrorActionPreference = 'Stop'
$folder = Join-Path $env:LOCALAPPDATA 'GPT-Dragon-Desk\companion'
$startup = [Environment]::GetFolderPath([Environment+SpecialFolder]::Startup)
$linkPath = Join-Path $startup 'Dragon Desk Companion.lnk'
$launcher = Join-Path $folder 'Launch-Companion.ps1'
$shellPath = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$launchArguments = '-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File "' + $launcher + '"'
$wshell = New-Object -ComObject WScript.Shell
$link = $wshell.CreateShortcut($linkPath)
if ((Test-Path -LiteralPath $linkPath) -and ($link.TargetPath -ne $shellPath -or $link.Arguments -ne $launchArguments)) {
    throw 'Another startup shortcut already uses the name Dragon Desk Companion.'
}
$files = @('server.mjs', 'collector.mjs', 'live-quota.mjs', 'Launch-Companion.ps1', 'Uninstall-Companion.ps1')
foreach ($name in $files) {
    if (-not (Test-Path -LiteralPath (Join-Path $PSScriptRoot $name) -PathType Leaf)) { throw "Missing package file: $name" }
}
$installedServer = Join-Path $folder 'server.mjs'
$sourceServer = Join-Path $PSScriptRoot 'server.mjs'
$knownPaths = @($installedServer, $sourceServer)
$knownProcesses = Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object {
    $commandLine = $_.CommandLine
    if ($commandLine) {
        foreach ($entryPoint in $knownPaths) {
            # Match only node.exe with this exact script as its sole argument.
            $expected = '^\s*(?:"[^"]*node\.exe"|\S*node\.exe)\s+"?' + [regex]::Escape($entryPoint) + '"?\s*$'
            if ($commandLine -match $expected) { return $true }
        }
    }
    return $false
}
[IO.Directory]::CreateDirectory($folder) | Out-Null
foreach ($name in $files) {
    $source = Join-Path $PSScriptRoot $name
    $dest = Join-Path $folder $name
    if ($source -ne $dest) { Copy-Item -LiteralPath $source -Destination $dest -Force }
}
foreach ($knownProcess in $knownProcesses) {
    Stop-Process -Id $knownProcess.ProcessId -ErrorAction SilentlyContinue
}
& $launcher
$link.TargetPath = $shellPath
$link.Arguments = $launchArguments
$link.WorkingDirectory = $folder
$link.WindowStyle = 7
$link.Description = 'Supplies local usage when the Dragon Desk wallpaper requests it.'
$link.Save()
Write-Output "Dragon Desk is ready. The listener will start when you sign in. Installed at $folder"
