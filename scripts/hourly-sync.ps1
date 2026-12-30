$ErrorActionPreference = 'Continue'

$ProjectRoot = Split-Path -Parent $PSScriptRoot
$LogDir = Join-Path $ProjectRoot 'data'
$LogFile = Join-Path $LogDir 'auto-sync.log'
$CliPath = Join-Path $ProjectRoot 'dist\cli.js'

if (-not (Test-Path -LiteralPath $LogDir)) {
  New-Item -ItemType Directory -Path $LogDir -Force | Out-Null
}

function Write-SyncLog {
  param([string]$Message)
  $ts = (Get-Date).ToString('yyyy-MM-dd HH:mm:ss')
  $line = "[$ts] $Message"
  Add-Content -LiteralPath $LogFile -Value $line -Encoding UTF8
}

function Trim-SyncLog {
  param([int]$MaxLines = 500)
  if (Test-Path -LiteralPath $LogFile) {
    $lines = Get-Content -LiteralPath $LogFile -Encoding UTF8 -ErrorAction SilentlyContinue
    if ($lines -and $lines.Count -gt 700) {
      $lines | Select-Object -Last $MaxLines | Set-Content -LiteralPath $LogFile -Encoding UTF8
    }
  }
}

$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
$nodeExe = if ($nodeCmd) {
  $nodeCmd.Source
} elseif (Test-Path -LiteralPath 'C:\Program Files\nodejs\node.exe') {
  'C:\Program Files\nodejs\node.exe'
} else {
  $null
}

if (-not $nodeExe) {
  Write-SyncLog 'ERROR: node.exe not found in PATH or C:\Program Files\nodejs\node.exe'
  exit 1
}

if (-not (Test-Path -LiteralPath $CliPath)) {
  Write-SyncLog "ERROR: $CliPath not found. Run 'npm run build' first."
  exit 1
}

Write-SyncLog 'Starting hourly PoE 2 market filter sync...'
Set-Location -LiteralPath $ProjectRoot

$exitCode = 0
try {
  $output = & $nodeExe $CliPath 'sync' 2>&1
  $exitCode = $LASTEXITCODE
  foreach ($entry in $output) {
    $text = [string]$entry
    if ($text.Trim().Length -gt 0) {
      Write-SyncLog $text
    }
  }
  if ($exitCode -eq 0) {
    Write-SyncLog 'Hourly sync completed successfully.'
  } else {
    Write-SyncLog "ERROR: Hourly sync exited with code $exitCode."
  }
} catch {
  $exitCode = 1
  Write-SyncLog "ERROR: $($_.Exception.Message)"
} finally {
  Trim-SyncLog
}

exit $exitCode
