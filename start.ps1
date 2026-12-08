# Start the character editor (port 3211). ASCII only - PS 5.1 reads this as GBK.
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $here

$node = $env:COTTAGE_NODE
if (-not $node) { $node = 'C:\Users\Phenex\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe' }
if (-not (Test-Path $node)) {
  Write-Host "[ERR] node not found: $node"
  exit 1
}

$busy = (Test-NetConnection 127.0.0.1 -Port 3211 -WarningAction SilentlyContinue).TcpTestSucceeded
if ($busy) {
  Write-Host "[SKIP] port 3211 already listening"
  exit 0
}

Write-Host "[RUN] $node server.mjs"
& $node server.mjs *>> "$here\run.log"
