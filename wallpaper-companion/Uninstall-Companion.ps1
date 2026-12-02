$ErrorActionPreference = 'Stop'
$folder = Join-Path $env:LOCALAPPDATA 'GPT-Dragon-Desk\companion'
$startup = [Environment]::GetFolderPath([Environment+SpecialFolder]::Startup)
$linkPath = Join-Path $startup 'Dragon Desk Companion.lnk'
$launcher = Join-Path $folder 'Launch-Companion.ps1'
if (Test-Path -LiteralPath $linkPath) {
    $wshell = New-Object -ComObject WScript.Shell
    $link = $wshell.CreateShortcut($linkPath)
    $expectedArgs = '-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File "' + $launcher + '"'
    if ($link.Arguments -eq $expectedArgs) { Remove-Item -LiteralPath $linkPath }
}
$entryPoint = Join-Path $folder 'server.mjs'
$expected = '^\s*(?:"[^"]*node\.exe"|\S*node\.exe)\s+"?' + [regex]::Escape($entryPoint) + '"?\s*$'
Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -match $expected } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -ErrorAction SilentlyContinue }
foreach ($name in @('server.mjs', 'collector.mjs', 'live-quota.mjs', 'Launch-Companion.ps1', 'Uninstall-Companion.ps1')) {
    $file = Join-Path $folder $name
    if (Test-Path -LiteralPath $file -PathType Leaf) { Remove-Item -LiteralPath $file }
}
if ((Test-Path -LiteralPath $folder) -and @(Get-ChildItem -Force -LiteralPath $folder).Count -eq 0) {
    [IO.Directory]::Delete($folder, $false)
}
Write-Output 'Dragon Desk Companion removed.'
