$ErrorActionPreference = 'Stop'

$TaskName = 'PoE2MarketFilterHourlySync'
$ProjectRoot = Split-Path -Parent $PSScriptRoot
$VbsPath = Join-Path $ProjectRoot 'scripts\hourly-sync.vbs'

if (-not (Test-Path -LiteralPath $VbsPath)) {
  throw "Launcher script not found: $VbsPath"
}

$wscriptPath = Join-Path $env:SystemRoot 'System32\wscript.exe'
$actionArgs = "//B //NoLogo `"$VbsPath`""

$action = New-ScheduledTaskAction -Execute $wscriptPath -Argument $actionArgs -WorkingDirectory $ProjectRoot
$startAt = (Get-Date).AddMinutes(1)
$trigger = New-ScheduledTaskTrigger -Once -At $startAt -RepetitionInterval (New-TimeSpan -Hours 1)
$settings = New-ScheduledTaskSettingsSet `
  -StartWhenAvailable `
  -AllowStartIfOnBatteries `
  -DontStopIfGoingOnBatteries `
  -RunOnlyIfNetworkAvailable `
  -MultipleInstances IgnoreNew `
  -ExecutionTimeLimit (New-TimeSpan -Minutes 10)

Register-ScheduledTask `
  -TaskName $TaskName `
  -Action $action `
  -Trigger $trigger `
  -Settings $settings `
  -Description 'Updates PoE 2 market prices and rebuilds PoE2MarketSync.filter every hour.' `
  -Force | Out-Null

$info = Get-ScheduledTaskInfo -TaskName $TaskName
Write-Host "Task '$TaskName' registered successfully."
Write-Host "Interval: every 1 hour (indefinite)"
Write-Host "Next run: $($info.NextRunTime)"
Write-Host "Log file: $(Join-Path $ProjectRoot 'data\auto-sync.log')"
