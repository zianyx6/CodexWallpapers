[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$dataRoot = Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'QuotaCorner'
New-Item -ItemType Directory -Force -Path $dataRoot | Out-Null
trap {
  $message=$_.Exception.Message
  try { [IO.File]::WriteAllText((Join-Path $dataRoot 'launcher-error.log'),$message,[Text.Encoding]::Unicode) } catch {}
  [Console]::Error.WriteLine($message)
  exit 1
}
. (Join-Path $root 'runtime-utils.ps1')
$config = Get-Content -LiteralPath (Join-Path $root 'machine.json') -Raw | ConvertFrom-Json
if (-not (Test-Path -LiteralPath $config.node -PathType Leaf)) {
  $nodeCandidates=@((Get-Command node.exe -ErrorAction SilentlyContinue).Source,(Join-Path $env:USERPROFILE '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node.exe'))
  try { foreach($runtimePackage in @(Get-AppxPackage -Name 'OpenAI.CodexPrimaryRuntime*' | Sort-Object Version -Descending)) { $nodeCandidates+=Join-Path $runtimePackage.InstallLocation 'dependencies/node/bin/node.exe' } } catch {}
  $resolvedNode=$null
  foreach($candidate in $nodeCandidates){if($candidate -and (Test-Path -LiteralPath $candidate -PathType Leaf)){try{$major=& $candidate -p 'Number(process.versions.node.split(".")[0])';if($LASTEXITCODE -eq 0 -and [int]$major -ge 22){$resolvedNode=$candidate;break}}catch{}}}
  if(-not $resolvedNode){throw 'Node.js 22+ is unavailable. Run install.ps1 again.'}
  $config.node=$resolvedNode
}
$lockPath = Join-Path $dataRoot 'runtime.lock'
if (Test-Path -LiteralPath $lockPath) {
  try {
    $runtimeLock = Get-Content -LiteralPath $lockPath -Raw | ConvertFrom-Json
    $live = Get-CimInstance Win32_Process -Filter "ProcessId=$([int]$runtimeLock.pid)"
    if ($live -and $live.CommandLine -like "*$(Join-Path $root 'main.mjs')*") { return }
  } catch {}
  Remove-Item -LiteralPath $lockPath -Force
}
$port = $null
foreach ($candidate in 9335..9345) {
  try {
    $targets = Invoke-RestMethod "http://127.0.0.1:$candidate/json/list" -TimeoutSec 1
    if (@($targets | Where-Object { $_.type -eq 'page' -and $_.url -like 'app://-/index.html*' }).Count) { $port = $candidate; break }
  } catch {}
}
if (-not $port) {
  if (Get-Process -Name ChatGPT -ErrorAction SilentlyContinue) { throw 'Please exit ChatGPT normally, then use the QuotaCorner shortcut. The running client has no local debugging endpoint.' }
  $desktopPath = Resolve-QuotaCornerDesktop -ConfiguredPath $config.desktop
  foreach ($candidate in 9335..9345) {
    $listener = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback,$candidate)
    try { $listener.Start(); $port=$candidate; break } catch {} finally { $listener.Stop() }
  }
  if (-not $port) { throw 'No available local port.' }
  Start-Process -FilePath $desktopPath -ArgumentList @("--remote-debugging-port=$port",'--remote-debugging-address=127.0.0.1',"--remote-allow-origins=http://127.0.0.1:$port") | Out-Null
  $ready=$false
  for ($attempt=0;$attempt -lt 90;$attempt++) {
    try { $null=Invoke-RestMethod "http://127.0.0.1:$port/json/list" -TimeoutSec 1; $ready=$true; break } catch { Start-Sleep -Seconds 1 }
  }
  if (-not $ready) { throw 'ChatGPT local debugging endpoint did not become ready.' }
}
$desktopPath = Resolve-QuotaCornerDesktop -ConfiguredPath $config.desktop
$cliPath = Resolve-QuotaCornerRuntimeCli -ConfiguredCli $config.cli -DesktopPath $desktopPath -DataRoot $dataRoot
$arguments = @('"' + (Join-Path $root 'main.mjs') + '"','--port',"$port",'--cli','"'+$cliPath+'"','--data','"'+$dataRoot+'"')
$backend=Start-Process -FilePath $config.node -ArgumentList $arguments -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $dataRoot 'runtime.log') -RedirectStandardError (Join-Path $dataRoot 'error.log')
Start-Sleep -Milliseconds 800
if($backend.HasExited){throw "QuotaCorner backend exited. See $(Join-Path $dataRoot 'error.log')"}
Remove-Item -LiteralPath (Join-Path $dataRoot 'launcher-error.log') -Force -ErrorAction SilentlyContinue

